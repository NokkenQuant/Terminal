import React, { useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import MacroGroupSelector from "../components/MacroGroupSelector";
import ReferenceDate from "../components/ReferenceDate";
import { ALL_MACRO_GROUPS } from "../data/macroGroups";
import { formatIsoDate } from "../dates";
import { useSharedMacroGroup } from "../hooks/useSharedMacroGroup";

type PhysicalPrice = {
  product_id: number;
  uf: string;
  week_start: string;
  week_end: string;
  product: string;
  macro_group: string;
  price_kg: number;
  sale_unit: string;
  sale_unit_kg: number;
};

type PhysicalPoint = { week_end: string; price_kg: number };

const SOURCE_URL = "https://portaldeinformacoes.conab.gov.br/download-arquivos.html";
// Divulgacao semanal: o dado normal tem de 2 a 9 dias.
const MAX_AGE_DAYS = 14;

const formatBrl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

async function fetchList<T>(url: string): Promise<T[]> {
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error || "Falha ao carregar dados.");
  return data;
}

export default function PhysicalMarket() {
  const [rows, setRows] = useState<PhysicalPrice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [macroGroup, setMacroGroup] = useSharedMacroGroup();
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [selectedUf, setSelectedUf] = useState("");
  const [history, setHistory] = useState<PhysicalPoint[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState("");

  const loadRows = async () => {
    setLoading(true);
    setError("");
    try {
      setRows(await fetchList<PhysicalPrice>("/api/physical-market"));
    } catch (loadError) {
      setRows([]);
      setError(loadError instanceof Error ? loadError.message : "Falha ao carregar dados.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRows();
  }, []);

  const products = useMemo(() => {
    const visible = rows.filter((row) => macroGroup === ALL_MACRO_GROUPS || row.macro_group === macroGroup);
    return Array.from(new Map(visible.map((row) => [row.product_id, row])).values());
  }, [rows, macroGroup]);

  const product = products.find((item) => item.product_id === selectedProductId) || products[0];
  const productRows = product ? rows.filter((row) => row.product_id === product.product_id) : [];
  const selected = productRows.find((row) => row.uf === selectedUf) || productRows[0];
  const converted = product ? product.sale_unit_kg !== 1 : false;

  useEffect(() => {
    if (!selected) return;
    let active = true;
    setLoadingHistory(true);
    setHistoryError("");
    setHistory([]);
    fetchList<PhysicalPoint>(`/api/physical-market/history?productId=${selected.product_id}&uf=${selected.uf}`)
      .then((points) => active && setHistory(points))
      .catch(() => active && setHistoryError("Não foi possível carregar o histórico."))
      .finally(() => active && setLoadingHistory(false));
    return () => {
      active = false;
    };
  }, [selected?.product_id, selected?.uf]);

  const chartData = history.map((point) => ({
    date: point.week_end,
    price: point.price_kg * (selected?.sale_unit_kg ?? 1),
  }));

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-3xl font-headline font-extrabold text-[#e2e3df] tracking-tight mb-2">Mercado Físico</h1>
          <p className="text-[#c3c8c1] text-sm">
            Preço médio semanal recebido pelo produtor, por estado. Fonte:{" "}
            <a href={SOURCE_URL} target="_blank" rel="noreferrer" className="text-[#a1d494] underline">
              CONAB
            </a>
            .
          </p>
        </div>
        <button
          onClick={loadRows}
          className="bg-[#333533] hover:bg-[#383a37] text-[#e2e3df] px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Atualizar
        </button>
      </header>

      <MacroGroupSelector value={macroGroup} onChange={setMacroGroup} includeAll label="Grupo" />

      {loading ? (
        <p className="bg-[#1e201e] rounded-2xl p-8 text-center text-sm text-[#c3c8c1]">Carregando preços...</p>
      ) : error ? (
        <p role="alert" className="bg-[#1e201e] rounded-2xl p-8 text-center text-sm text-[#e9c349]">{error}</p>
      ) : !product || !selected ? (
        <p className="bg-[#1e201e] rounded-2xl p-8 text-center text-sm text-[#c3c8c1]">
          Sem preços recentes da CONAB para este grupo.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {products.map((item) => {
              const active = item.product_id === product.product_id;
              return (
                <button
                  key={item.product_id}
                  aria-pressed={active}
                  onClick={() => setSelectedProductId(item.product_id)}
                  className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors ${
                    active
                      ? "bg-[#a1d494]/20 border-[#a1d494] text-[#d7f2d0]"
                      : "bg-[#1a1c1a] border-[#434843]/25 text-[#c3c8c1] hover:bg-[#333533]"
                  }`}
                >
                  {item.product}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            <section className="bg-[#1e201e] rounded-2xl border border-[#434843]/10 overflow-hidden">
              <h2 className="px-4 py-3 text-base font-headline font-bold text-[#e2e3df]">
                {product.product}
                <span className="block text-xs font-normal text-[#c3c8c1]">R$ por {product.sale_unit}</span>
              </h2>
              <div className="max-h-[420px] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-[#1a1c1a] text-[10px] uppercase tracking-widest text-[#c3c8c1]">
                    <tr>
                      <th className="px-4 py-2 text-left">UF</th>
                      <th className="px-4 py-2 text-right">Preço</th>
                      {converted && <th className="px-4 py-2 text-right">R$/kg</th>}
                      <th className="px-4 py-2 text-right">Semana até</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productRows.map((row) => (
                      <tr key={row.uf} className={row.uf === selected.uf ? "bg-[#2b3529]" : "hover:bg-[#1a1c1a]"}>
                        <td className="px-4 py-2">
                          <button
                            onClick={() => setSelectedUf(row.uf)}
                            aria-pressed={row.uf === selected.uf}
                            className="font-bold text-[#a1d494] underline-offset-2 hover:underline"
                          >
                            {row.uf}
                          </button>
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums font-bold text-[#e2e3df]">
                          {formatBrl(row.price_kg * row.sale_unit_kg)}
                        </td>
                        {converted && (
                          <td className="px-4 py-2 text-right tabular-nums text-[#c3c8c1]">{formatBrl(row.price_kg)}</td>
                        )}
                        <td className="px-4 py-2 text-right">
                          <ReferenceDate date={row.week_end} maxAgeDays={MAX_AGE_DAYS} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-[#1e201e] rounded-2xl border border-[#434843]/10 p-4">
              <h2 className="text-base font-headline font-bold text-[#e2e3df] mb-3">
                Histórico em {selected.uf}
                <span className="block text-xs font-normal text-[#c3c8c1]">R$ por {selected.sale_unit}</span>
              </h2>
              <div className="h-[340px]">
                {chartData.length === 0 ? (
                  <p className="h-full flex items-center justify-center text-sm text-[#c3c8c1]">
                    {loadingHistory ? "Carregando histórico..." : historyError || "Sem histórico disponível."}
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke="#2a2d2a" vertical={false} />
                      <XAxis
                        dataKey="date"
                        tick={{ fill: "#9da39d", fontSize: 11 }}
                        tickLine={false}
                        axisLine={{ stroke: "#2a2d2a" }}
                        minTickGap={32}
                        tickFormatter={(value) => formatIsoDate(String(value)).slice(0, 5)}
                      />
                      <YAxis
                        tick={{ fill: "#9da39d", fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                        domain={["auto", "auto"]}
                        width={56}
                        tickFormatter={(value) => Number(value).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}
                      />
                      <Tooltip
                        contentStyle={{ background: "#121412", border: "1px solid #2a2d2a", borderRadius: 8, color: "#e2e3df" }}
                        labelFormatter={(value) => `Semana até ${formatIsoDate(String(value))}`}
                        formatter={(value) => [formatBrl(Number(value)), "Preço"]}
                      />
                      <Area type="linear" dataKey="price" stroke="#a1d494" strokeWidth={2} fill="#a1d494" fillOpacity={0.15} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>
          </div>

          <p className="text-xs text-[#9ea39d]">
            {converted
              ? "A CONAB publica o preço em R$/kg, com duas casas decimais; o valor por saca ou arroba é convertido e aproximado."
              : "Valor por quilo, como publicado pela CONAB."}
          </p>
        </>
      )}
    </div>
  );
}
