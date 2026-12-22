/** Termometro do preco local: compara a base (preco no estado - B3) com os ultimos 12 meses do proprio estado. */
export type WeeklyPrice = {
  product_id: number;
  uf: string;
  week_start: string;
  week_end: string;
  price_kg: number;
  sale_unit_kg: number;
};
export type FutureClose = { asset: string; trade_date: string; close: number | null };
export type Level = "acima" | "normal" | "abaixo" | "sem-leitura";

export const LOCAL_PRICE_COMMODITIES = [
  { id: "milho", name: "Milho", unit: "saca de 60 kg", productId: 4742, asset: "MILHO_BRASIL" },
  { id: "boi", name: "Boi gordo", unit: "arroba", productId: 4193, asset: "BOI_GORDO_BRASIL" },
] as const;

const WINDOW_DAYS = 365;
const MIN_WEEKS = 40;
const MIN_CLOSES = 2;
const MAX_LAG_DAYS = 14;

const round2 = (value: number) => Math.round(value * 100) / 100;
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** % das outras semanas com valor menor que o atual; empates contam meio. */
export function percentBelow(current: number, others: number[]) {
  const score = others.reduce((sum, value) => sum + (value < current ? 1 : value === current ? 0.5 : 0), 0);
  return Math.round((score / others.length) * 100);
}

export function computeLocalPrice(prices: WeeklyPrice[], closes: FutureClose[]) {
  return LOCAL_PRICE_COMMODITIES.map(({ id, name, unit, productId, asset }) => {
    const futures = closes.filter((row) => row.asset === asset && row.close != null && Number(row.close) > 0);
    const futureByWeek = new Map<string, number | null>();
    const weekFuture = (start: string, end: string) => {
      if (!futureByWeek.has(end)) {
        const week = futures.filter((row) => row.trade_date >= start && row.trade_date <= end).map((row) => Number(row.close));
        futureByWeek.set(end, week.length >= MIN_CLOSES ? mean(week) : null);
      }
      return futureByWeek.get(end)!;
    };

    const byState = new Map<string, Array<{ week: string; local: number; future: number; base: number }>>();
    for (const row of prices) {
      if (row.product_id !== productId) continue;
      const future = weekFuture(row.week_start, row.week_end);
      if (future == null) continue;
      const local = Number(row.price_kg) * Number(row.sale_unit_kg);
      const points = byState.get(row.uf) || [];
      points.push({ week: row.week_end, local: round2(local), future: round2(future), base: round2(local - future) });
      byState.set(row.uf, points);
    }

    const latestWeek = [...byState.values()].flat().reduce((latest, point) => (point.week > latest ? point.week : latest), "");
    const states = [...byState].map(([uf, points]) => {
      points.sort((a, b) => (a.week < b.week ? -1 : 1));
      const current = points[points.length - 1];
      const history = points.filter((point) => daysBetween(point.week, current.week) <= WINDOW_DAYS);
      const others = history.slice(0, -1);
      const readable = history.length >= MIN_WEEKS && daysBetween(current.week, latestWeek) <= MAX_LAG_DAYS;
      const percent = readable ? percentBelow(current.base, others.map((point) => point.base)) : null;
      const level: Level = percent == null ? "sem-leitura" : percent >= 75 ? "acima" : percent <= 25 ? "abaixo" : "normal";
      return {
        uf,
        ...current,
        level,
        percent,
        typicalBase: readable ? round2(median(others.map((point) => point.base))) : null,
        priceVsYear: readable ? Math.round((current.local / mean(others.map((point) => point.local)) - 1) * 1000) / 10 : null,
        comparedWeeks: others.length,
        history: history.map(({ week, base }) => ({ week, base })),
      };
    });
    return { id, name, unit, latestWeek, states: states.sort((a, b) => (a.uf < b.uf ? -1 : 1)) };
  });
}
