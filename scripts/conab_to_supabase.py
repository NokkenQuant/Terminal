"""Carrega no Supabase o preco semanal recebido pelo produtor publicado pela CONAB.

Usa apenas a biblioteca padrao do Python.
    python scripts/conab_to_supabase.py --dry-run
    python scripts/conab_to_supabase.py --env-file .env.local
"""
import argparse
import csv
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request
from collections import defaultdict
from datetime import date, datetime, timezone
from statistics import median

SOURCE_URL = "https://portaldeinformacoes.conab.gov.br/downloads/arquivos/PrecosSemanalUF.txt"
TABLE = "conab_physical_prices"
COLUMNS = {"id_produto", "uf", "data_inicial_final_semana", "dsc_nivel_comercializacao", "valor_produto_kg"}

# id CONAB: (nome, macro grupo, unidade de venda, kg por unidade)
PRODUCTS = {
    4744: ("Soja em grãos", "SOJA", "saca 60 kg", 60),
    4742: ("Milho em grãos", "MILHO", "saca 60 kg", 60),
    11153: ("Trigo pão PH 78 tipo 1", "TRIGO", "saca 60 kg", 60),
    11191: ("Trigo pão PH 75 tipo 2", "TRIGO", "saca 60 kg", 60),
    4745: ("Sorgo em grãos", "OUTROS", "saca 60 kg", 60),
    11182: ("Algodão em pluma", "ALGODAO", "arroba 15 kg", 15),
    4685: ("Arroz longo fino em casca", "ARROZ", "saca 50 kg", 50),
    8778: ("Feijão comum cores", "FEIJAO", "saca 60 kg", 60),
    8777: ("Feijão comum preto", "FEIJAO", "saca 60 kg", 60),
    8629: ("Feijão caupi", "FEIJAO", "saca 60 kg", 60),
    11195: ("Café arábica tipo 6", "CAFE", "saca 60 kg", 60),
    6935: ("Café conilon tipo 7", "CAFE", "saca 60 kg", 60),
    4193: ("Boi gordo", "BOI", "arroba 15 kg", 15),
    4184: ("Frango vivo", "FRANGO", "kg", 1),
    4206: ("Suíno vivo", "SUINO", "kg", 1),
    11545: ("Suíno vivo independente", "SUINO", "kg", 1),
    6542: ("Leite de vaca in natura", "LEITE", "kg", 1),
    4238: ("Cana-de-açúcar", "ACUCAR", "kg", 1),
    14214: ("Mandioca para indústria", "MANDIOCA", "kg", 1),
    11240: ("Mandioca para farinha", "MANDIOCA", "kg", 1),
    11953: ("Cacau cultivado", "OUTROS", "arroba 15 kg", 15),
}


def download(url, attempts=3, timeout=30, wait=10):
    request = urllib.request.Request(url, headers={"User-Agent": "duagro-conab-loader"})
    for attempt in range(1, attempts + 1):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.read()
        except OSError as error:  # inclui URLError e TimeoutError
            print(f"[CONAB] tentativa {attempt}/{attempts} falhou: {error}", flush=True)
            if attempt == attempts:
                raise RuntimeError(f"Nao foi possivel baixar o arquivo da CONAB: {error}. Nada foi enviado.")
            time.sleep(wait)


def parse_date(text):
    return datetime.strptime(text.strip(), "%d-%m-%Y").date()


def parse_prices(content):
    """Devolve (linhas, avisos). Precos em conflito ou absurdos sao descartados, nunca corrigidos."""
    reader = csv.DictReader(io.StringIO(content.decode("cp1252")), delimiter=";")
    reader.fieldnames = [name.strip() for name in reader.fieldnames or []]
    missing = COLUMNS - set(reader.fieldnames)
    if missing:
        raise RuntimeError(f"A CONAB mudou o formato do arquivo. Colunas ausentes: {sorted(missing)}")

    found = defaultdict(set)
    for raw in reader:
        product_id = int(raw["id_produto"])
        level = raw["dsc_nivel_comercializacao"].strip().upper()
        price = (raw["valor_produto_kg"] or "").strip()
        if product_id not in PRODUCTS or "RECEBIDO" not in level or not price:
            continue
        start, end = raw["data_inicial_final_semana"].split(" - ")
        found[product_id, raw["uf"].strip(), parse_date(start), parse_date(end)].add(float(price.replace(".", "").replace(",", ".")))

    by_product = defaultdict(list)
    for key, prices in found.items():
        by_product[key[0]] += prices
    typical = {product_id: median(prices) for product_id, prices in by_product.items()}

    rows, warnings = [], []
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    for (product_id, uf, start, end), prices in sorted(found.items()):
        product, macro_group, sale_unit, sale_unit_kg = PRODUCTS[product_id]
        where = f"{product}/{uf} {end.isoformat()}"
        if len(prices) > 1:
            warnings.append(f"{where}: valores conflitantes {sorted(prices)}")
            continue
        price = prices.pop()
        if not typical[product_id] / 3 <= price <= typical[product_id] * 3:
            warnings.append(f"{where}: R$ {price}/kg destoa da mediana R$ {typical[product_id]:.2f}/kg")
            continue
        rows.append({
            "product_id": product_id, "uf": uf, "week_start": start.isoformat(), "week_end": end.isoformat(),
            "product": product, "macro_group": macro_group, "price_kg": price,
            "sale_unit": sale_unit, "sale_unit_kg": sale_unit_kg, "updated_at": now,
        })
    return rows, warnings


def check_fresh(rows, max_age_days, today=None):
    if not rows:
        raise RuntimeError("Nenhum preco valido encontrado. Nada foi enviado.")
    latest = max(row["week_end"] for row in rows)
    age = ((today or date.today()) - date.fromisoformat(latest)).days
    if age > max_age_days:
        raise RuntimeError(f"Fonte desatualizada: ultima semana em {latest} ({age} dias). Nada foi enviado.")
    return latest


def upload(rows, url, key, chunk=1000):
    headers = {"apikey": key, "Content-Type": "application/json", "User-Agent": "duagro-conab-loader",
               "Prefer": "resolution=merge-duplicates,return=minimal"}
    if key.startswith("eyJ"):  # so as chaves legadas sao JWT
        headers["Authorization"] = f"Bearer {key}"
    endpoint = f"{url.rstrip('/')}/rest/v1/{TABLE}?on_conflict=product_id,uf,week_end"
    for start in range(0, len(rows), chunk):
        body = json.dumps(rows[start:start + chunk]).encode()
        try:
            urllib.request.urlopen(urllib.request.Request(endpoint, body, headers), timeout=60).close()
        except urllib.error.HTTPError as error:
            raise RuntimeError(f"Supabase HTTP {error.code} apos {start} linhas: {error.read()[:500].decode(errors='replace')}")


def load_env(path):
    with open(path, encoding="utf-8-sig") as file:
        for line in file:
            name, separator, value = line.strip().partition("=")
            if separator and not name.startswith("#"):
                os.environ.setdefault(name.strip(), value.strip().strip("\"'"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--file", help="usa um arquivo local em vez de baixar")
    parser.add_argument("--env-file", help="arquivo com SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY")
    parser.add_argument("--max-age-days", type=int, default=21)
    parser.add_argument("--dry-run", action="store_true", help="valida sem enviar")
    parser.add_argument("--log-file", help="grava a saida desta execucao no arquivo (uso no agendador)")
    args = parser.parse_args()

    if args.log_file:
        sys.stdout = sys.stderr = open(args.log_file, "w", encoding="utf-8", buffering=1)
        print(f"Inicio: {datetime.now():%d/%m/%Y %H:%M}")
    if args.file:
        with open(args.file, "rb") as file:
            content = file.read()
    else:
        content = download(SOURCE_URL)

    rows, warnings = parse_prices(content)
    for warning in warnings:
        print(f"[DESCARTADO] {warning}")
    latest = check_fresh(rows, args.max_age_days)
    print(f"{len(rows)} precos validos, {len(warnings)} descartados, ultima semana {latest}.")
    if args.dry_run:
        return
    if args.env_file:
        load_env(args.env_file)
    url, key = os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        raise RuntimeError("Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.")
    upload(rows, url, key)
    print("Carga concluida.")


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    try:
        main()
    except (RuntimeError, OSError) as error:
        sys.exit(f"ERRO: {error}")
