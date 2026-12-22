import pathlib
import sys
import unittest
from datetime import date

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "scripts"))
from conab_to_supabase import check_fresh, parse_prices  # noqa: E402

HEADER = "produto;classificao_produto;id_produto;uf;regiao;ano;mes;data_inicial_final_semana;semana;dsc_nivel_comercializacao;valor_produto_kg"


def line(product_id=4744, uf="MT", week="14-12-2026 - 18-12-2026", level="PREÇO RECEBIDO P/ PR", price="2,31"):
    return f"SOJA ;EM GRÃOS ;{product_id};{uf}  ;X ;2026;12;{week}  ;3;{level};{price}"


def parse(*lines):
    return parse_prices("\r\n".join([HEADER, *lines]).encode("cp1252"))


class ConabTest(unittest.TestCase):
    def test_reads_producer_price(self):
        rows, warnings = parse(line(), line(level="ATACADO", price="9,00"), line(product_id=1), line(uf="PR", price=""))
        self.assertEqual(warnings, [])
        self.assertEqual([(r["uf"], r["price_kg"], r["week_start"], r["week_end"]) for r in rows], [("MT", 2.31, "2026-12-14", "2026-12-18")])

    def test_discards_conflicts_and_outliers(self):
        rows, warnings = parse(line(), line(uf="PR"), line(uf="GO"), line(uf="GO", price="2,40"), line(uf="MS", price="73,33"))
        self.assertEqual([r["uf"] for r in rows], ["MT", "PR"])
        self.assertEqual(len(warnings), 2)

    def test_same_value_twice_is_not_a_conflict(self):
        rows, warnings = parse(line(), line())
        self.assertEqual((len(rows), warnings), (1, []))

    def test_rejects_changed_layout(self):
        with self.assertRaises(RuntimeError):
            parse_prices(b"a;b\r\n1;2")

    def test_rejects_stale_or_empty_source(self):
        rows, _ = parse(line())
        self.assertEqual(check_fresh(rows, 21, date(2026, 12, 22)), "2026-12-18")
        with self.assertRaises(RuntimeError):
            check_fresh(rows, 21, date(2027, 2, 1))
        with self.assertRaises(RuntimeError):
            check_fresh([], 21)


if __name__ == "__main__":
    unittest.main()
