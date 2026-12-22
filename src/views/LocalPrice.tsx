import React, { useEffect, useRef, useState } from "react";
import { MessageCircle, Share2 } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ReferenceDate from "../components/ReferenceDate";
import { BRAZIL_TILES } from "../data/brazilTiles";
import { formatIsoDate } from "../dates";
import { drawLocalPriceCard } from "../localPriceCard";

type Level = "acima" | "normal" | "abaixo" | "sem-leitura";
type StateReading = {
  uf: string;
  week: string;
  local: number;
  future: number;
  base: number;
  level: Level;
  percent: number | null;
  typicalBase: number | null;
  priceVsYear: number | null;
  comparedWeeks: number;
  history: Array<{ week: string; base: number }>;
};
type Commodity = { id: string; name: string; unit: string; latestWeek: string; states: StateReading[] };

const LEVELS: Record<Level, { label: string; symbol: string; color: string; tile: string }> = {
  acima: { label: "Acima do normal", symbol: "▲", color: "#a1d494", tile: "bg-[#a1d494] text-[#0a3909]" },
  normal: { label: "Dentro do normal", symbol: "●", color: "#d5d8d2", tile: "bg-[#4a514a] text-[#f1f2ee]" },
  abaixo: { label: "Abaixo do normal", symbol: "▼", color: "#ffb4ab", tile: "bg-[#ffb4ab] text-[#5b120c]" },
  "sem-leitura": { label: "Sem leitura", symbol: "–", color: "#c3c8c1", tile: "bg-transparent text-[#c3c8c1] border border-dashed border-[#6b716b]" },
};
const STORAGE_KEY = "duagro_local_price_uf";
const MAX_AGE_DAYS = 14;

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const signedBrl = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${brl(Math.abs(value))}`;

function readSavedUf() {
  try {
    return localStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

function comparison(reading: StateReading) {
  if (reading.percent == null) return "Não há dados suficientes ou recentes para comparar.";
  return reading.percent >= 50
    ? `Diferença para a bolsa melhor que em ${reading.percent}% das últimas ${reading.comparedWeeks} semanas.`
    : `Diferença para a bolsa pior que em ${100 - reading.percent}% das últimas ${reading.comparedWeeks} semanas.`;
}

function yearComparison(value: number) {
  if (value === 0) return "Preço igual à média de 12 meses.";
  return `Preço ${Math.abs(value).toLocaleString("pt-BR")}% ${value > 0 ? "acima" : "abaixo"} da média de 12 meses.`;
}

export default function LocalPrice() {
  const params = new URLSearchParams(window.location.search);
  const [commodities, setCommodities] = useState<Commodity[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [commodityId, setCommodityId] = useState(params.get("produto") || "milho");
  const [uf, setUf] = useState((params.get("uf") || readSavedUf()).toUpperCase());
  const [notice, setNotice] = useState("");
  const resultRef = useRef<HTMLElement>(null);

  useEffect(() => {
    fetch("/api/physical-market?view=local-price")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !Array.isArray(data)) throw new Error();
        setCommodities(data);
      })
      .catch(() => setError("Não foi possível carregar o termômetro. Tente novamente em alguns minutos."))
      .finally(() => setLoading(false));
  }, []);

  const commodity = commodities.find((item) => item.id === commodityId) || commodities[0];
  const reading = commodity?.states.find((state) => state.uf === uf);
  const level = LEVELS[reading?.level || "sem-leitura"];
  const place = BRAZIL_TILES[uf]?.place;

  const chooseUf = (next: string) => {
    setUf(next);
    setNotice("");
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Navegacao privada: a escolha vale so para esta visita.
    }
    // Em telas estreitas o resultado fica abaixo do mapa.
    if (window.matchMedia("(max-width: 1023px)").matches) {
      window.requestAnimationFrame(() => resultRef.current?.scrollIntoView({ block: "start" }));
    }
  };

  const link = `${window.location.origin}/?tela=preco-local&produto=${commodity?.id}&uf=${uf}`;
  const shareText = commodity && reading
    ? `${commodity.name} ${place}: ${brl(reading.local)} por ${commodity.unit} (semana até ${formatIsoDate(reading.week)}).\n${level.label} em relação à bolsa. ${comparison(reading)}`
    : "";

  const shareImage = async () => {
    if (!commodity || !reading) return;
    setNotice("");
    try {
      const blob = await drawLocalPriceCard({
        title: `${commodity.name} ${place}`,
        badge: `${level.symbol} ${level.label}`,
        badgeColor: level.color,
        price: brl(reading.local),
        unit: `por ${commodity.unit} · semana até ${formatIsoDate(reading.week)}`,
        lines: [
          `Diferença para a B3: ${signedBrl(reading.base)}`,
          ...(reading.typicalBase == null ? [] : [`Diferença normal no ano: ${signedBrl(reading.typicalBase)}`]),
          ...(reading.priceVsYear == null ? [] : [yearComparison(reading.priceVsYear)]),
        ],
        footer: `Fontes: CONAB e B3. Média estadual; não é recomendação. ${window.location.host}`,
      });
      const file = new File([blob], `duagro-${commodity.id}-${reading.uf}.png`.toLowerCase(), { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: `${shareText}\n${link}` });
        return;
      }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.name;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Imagem salva nos seus downloads.");
    } catch (shareError) {
      if (shareError instanceof DOMException && shareError.name === "AbortError") return;
      setNotice("Não foi possível gerar a imagem.");
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-headline font-extrabold text-[#e2e3df] tracking-tight mb-2">Termômetro do Preço Local</h1>
        <p className="text-sm text-[#c3c8c1] max-w-2xl">
          Veja se o preço no seu estado está melhor ou pior que o normal em relação à bolsa.
        </p>
      </header>

      {loading || error || !commodity ? (
        <p role="status" className="bg-[#1e201e] rounded-2xl p-10 text-center text-sm text-[#c3c8c1]">
          {loading ? "Carregando preços..." : error || "Sem dados no momento."}
        </p>
      ) : (
        <>
          <div className="flex gap-2" role="group" aria-label="Produto">
            {commodities.map((item) => (
              <button
                key={item.id}
                aria-pressed={item.id === commodity.id}
                onClick={() => { setCommodityId(item.id); setNotice(""); }}
                className={`px-5 py-2.5 rounded-lg text-sm font-bold border ${
                  item.id === commodity.id
                    ? "bg-[#a1d494]/20 border-[#a1d494] text-[#d7f2d0]"
                    : "bg-[#1a1c1a] border-[#434843]/25 text-[#c3c8c1] hover:bg-[#333533]"
                }`}
              >
                {item.name}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <section className="bg-[#1e201e] rounded-2xl p-4 md:p-6" aria-label="Mapa por estado">
              <h2 className="text-base font-headline font-bold text-[#e2e3df] mb-4">Toque no seu estado</h2>
              <div className="grid grid-cols-6 gap-1.5 max-w-md mx-auto">
                {Object.entries(BRAZIL_TILES).map(([code, tile]) => {
                  const state = commodity.states.find((item) => item.uf === code);
                  const style = LEVELS[state?.level || "sem-leitura"];
                  return (
                    <button
                      key={code}
                      onClick={() => chooseUf(code)}
                      aria-pressed={code === uf}
                      aria-label={`${tile.name}: ${style.label}`}
                      title={`${tile.name}: ${style.label}`}
                      style={{ gridRow: tile.row, gridColumn: tile.col }}
                      className={`aspect-square rounded-lg flex flex-col items-center justify-center text-sm font-bold leading-tight ${style.tile} ${
                        code === uf ? "outline outline-2 outline-offset-2 outline-[#e2e3df]" : "hover:brightness-110"
                      }`}
                    >
                      {code}
                      <span aria-hidden="true" className="text-[10px]">{style.symbol}</span>
                    </button>
                  );
                })}
              </div>
              <ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-[#c3c8c1]">
                {Object.values(LEVELS).map((item) => (
                  <li key={item.label} className="flex items-center gap-1.5">
                    <span aria-hidden="true" className={`w-5 h-5 rounded flex items-center justify-center text-[9px] ${item.tile}`}>{item.symbol}</span>
                    {item.label}
                  </li>
                ))}
              </ul>
            </section>

            <section ref={resultRef} className="scroll-mt-4 bg-[#1e201e] rounded-2xl p-4 md:p-6" aria-live="polite">
              {!place ? (
                <p className="py-16 text-center text-sm text-[#c3c8c1]">Escolha um estado no mapa para ver a leitura.</p>
              ) : !reading ? (
                <p className="py-16 text-center text-sm text-[#c3c8c1]">
                  A CONAB não publica preço de {commodity.name.toLowerCase()} {place}.
                </p>
              ) : (
                <>
                  <h2 className="text-lg font-headline font-bold text-[#e2e3df]">{commodity.name} {place}</h2>
                  <p className="mt-1 text-base font-bold" style={{ color: level.color }}>
                    <span aria-hidden="true">{level.symbol}</span> {level.label}
                  </p>
                  <p className="mt-4 text-4xl font-headline font-extrabold text-[#e2e3df] tabular-nums">{brl(reading.local)}</p>
                  <p className="text-xs text-[#c3c8c1]">
                    por {commodity.unit} · <ReferenceDate date={reading.week} maxAgeDays={MAX_AGE_DAYS} />
                  </p>
                  <p className="mt-4 text-sm text-[#e2e3df]">{comparison(reading)}</p>
                  {reading.priceVsYear != null && <p className="mt-1 text-sm text-[#e2e3df]">{yearComparison(reading.priceVsYear)}</p>}

                  <dl className="mt-4 text-sm tabular-nums">
                    {[
                      ["Bolsa (B3), média da semana", brl(reading.future)],
                      ["Diferença agora", signedBrl(reading.base)],
                      ["Diferença normal em 12 meses", reading.typicalBase == null ? "-" : signedBrl(reading.typicalBase)],
                    ].map(([label, value]) => (
                      <div key={label} className="flex justify-between gap-4 py-2 border-t border-[#434843]/30">
                        <dt className="text-[#c3c8c1]">{label}</dt>
                        <dd className="font-bold text-[#e2e3df] whitespace-nowrap">{value}</dd>
                      </div>
                    ))}
                  </dl>

                  {reading.percent != null && <div className="mt-4 flex flex-wrap gap-2">
                    <button onClick={shareImage} className="bg-[#a1d494] text-[#0a3909] px-4 py-2.5 rounded-lg text-xs font-bold flex items-center gap-2">
                      <Share2 size={14} /> Compartilhar imagem
                    </button>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${link}`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="bg-[#333533] hover:bg-[#383a37] text-[#e2e3df] px-4 py-2.5 rounded-lg text-xs font-bold flex items-center gap-2"
                    >
                      <MessageCircle size={14} /> Enviar no WhatsApp
                    </a>
                  </div>}
                  {notice && <p role="status" className="mt-2 text-xs text-[#c3c8c1]">{notice}</p>}
                </>
              )}
            </section>
          </div>

          {place && reading && reading.history.length > 1 && (
            <section className="bg-[#1e201e] rounded-2xl p-4 md:p-6">
              <h2 className="text-base font-headline font-bold text-[#e2e3df]">Diferença para a bolsa nos últimos 12 meses</h2>
              <p className="text-xs text-[#c3c8c1] mb-4">
                R$ por {commodity.unit}, {place}. Quanto mais alto, melhor o preço local frente à B3.
                {reading.typicalBase != null && " A linha tracejada é o normal do período."}
              </p>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={reading.history} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#2a2d2a" vertical={false} />
                    <XAxis dataKey="week" tick={{ fill: "#9da39d", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "#2a2d2a" }} minTickGap={32} tickFormatter={(value) => formatIsoDate(String(value)).slice(0, 5)} />
                    <YAxis tick={{ fill: "#9da39d", fontSize: 11 }} tickLine={false} axisLine={false} width={44} domain={["auto", "auto"]} tickFormatter={(value) => Number(value).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} />
                    <Tooltip
                      contentStyle={{ background: "#121412", border: "1px solid #2a2d2a", borderRadius: 8, color: "#e2e3df" }}
                      labelFormatter={(value) => `Semana até ${formatIsoDate(String(value))}`}
                      formatter={(value) => [signedBrl(Number(value)), "Diferença"]}
                    />
                    {reading.typicalBase != null && <ReferenceLine y={reading.typicalBase} stroke="#c3c8c1" strokeDasharray="5 4" />}
                    <Line type="linear" dataKey="base" stroke="#a1d494" strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          <details className="bg-[#1e201e] rounded-2xl p-4 md:p-6 text-sm text-[#c3c8c1]">
            <summary className="cursor-pointer font-bold text-[#e2e3df]">Como ler e quais são os limites</summary>
            <ul className="mt-3 space-y-2 list-disc pl-5 max-w-3xl">
              <li>A diferença é o preço médio pago ao produtor no estado (CONAB) menos a média da semana do contrato mais próximo na B3.</li>
              <li>"Acima do normal" quer dizer que a diferença está melhor que em pelo menos 75% das semanas do último ano; "abaixo", que está melhor que em no máximo 25%.</li>
              <li>A diferença também melhora quando a bolsa cai e o preço local demora a acompanhar. Por isso, veja junto o preço frente à média de 12 meses.</li>
              <li>É uma média do estado: o preço na sua cidade varia com frete, qualidade e prazo de pagamento.</li>
              <li>A comparação usa só um ano de dados e ainda não separa safra e entressafra.</li>
              <li>É uma informação de mercado, não uma recomendação de compra ou venda.</li>
            </ul>
          </details>
        </>
      )}
    </div>
  );
}
