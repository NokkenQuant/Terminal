import { computeLocalPrice, LOCAL_PRICE_COMMODITIES, type FutureClose, type WeeklyPrice } from "./local-price.js";

type PriceRow = {
  trade_date: string;
  asset: string;
  ticker?: string | null;
  exchange?: string | null;
  description?: string | null;
  open?: number | null;
  high?: number | null;
  low?: number | null;
  close?: number | null;
  volume?: number | null;
};

type LatestPriceRow = {
  trade_date: string;
  asset: string;
  ticker?: string | null;
  exchange?: string | null;
  description?: string | null;
  close?: number | null;
  volume?: number | null;
};

type MetricRow = {
  trade_date: string;
  asset: string;
  close?: number | null;
  mom_3m?: number | null;
  vol_30d_anualizada?: number | null;
  zscore_252d?: number | null;
  trend_ema_50_200?: number | null;
  mean_hist_mom_3m?: number | null;
  mean_hist_vol_30d_anualizada?: number | null;
  mean_hist_zscore_252d?: number | null;
  mean_hist_trend_ema_50_200?: number | null;
  signal_mom_3m?: "compra" | "venda" | "neutro" | null;
  signal_vol_30d_anualizada?: "compra" | "venda" | "neutro" | null;
  signal_zscore_252d?: "compra" | "venda" | "neutro" | null;
  signal_trend_ema_50_200?: "compra" | "venda" | "neutro" | null;
  recommendation?: "compra" | "venda" | "neutro" | null;
};

type DimAssetRow = {
  asset_id?: number | null;
  asset_code?: string | null;
  asset_name?: string | null;
  macro_group?: string | null;
  family?: string | null;
  variant?: string | null;
  region?: string | null;
  source_slug?: string | null;
  source_series_id?: string | null;
};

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

type PhysicalPoint = Pick<PhysicalPrice, "week_end" | "price_kg">;

const SYMBOL_TO_ASSET: Record<string, string> = {
  "ZS=F": "SOJA_EUA",
  "ZC=F": "MILHO_EUA",
  "ZW=F": "TRIGO_SRW",
  "KC=F": "CAFE_EUA",
  "CT=F": "ALGODAO",
};

const MACRO_GROUP_KEYWORDS: Record<string, string[]> = {
  BOI: ["BOI", "BEZERRO"],
  MILHO: ["MILHO", "CORN"],
  ACUCAR: ["ACUCAR", "AÇUCAR", "SUGAR"],
  SOJA: ["SOJA", "SOY"],
  CAFE: ["CAFE", "CAFÉ", "COFFEE"],
  TRIGO: ["TRIGO", "WHEAT"],
  ALGODAO: ["ALGODAO", "ALGODÃO", "COTTON"],
  ARROZ: ["ARROZ", "RICE"],
  ETANOL: ["ETANOL"],
  FEIJAO: ["FEIJAO", "FEIJÃO"],
  FRANGO: ["FRANGO"],
  MANDIOCA: ["MANDIOCA"],
  OVOS: ["OVOS"],
  SUINO: ["SUINO", "SUÍNO"],
  TILAPIA: ["TILAPIA", "TILÁPIA"],
  LEITE: ["LEITE"],
};

function env() {
  return {
    supabaseUrl: process.env.SUPABASE_URL || "",
    supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
    pricesTable: process.env.SUPABASE_PRICES_TABLE || "agro_prices",
    metricsTable: process.env.SUPABASE_METRICS_TABLE || "agro_metrics_analysis",
  };
}

function headers() {
  const { supabaseKey } = env();
  return {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
    "Content-Type": "application/json",
  };
}

const PHYSICAL_CACHE_TTL_MS = 5 * 60 * 1000;
const PHYSICAL_MAX_AGE_DAYS = 90;
let physicalCache = { at: 0, data: [] as PhysicalPrice[] };

function ensureEnv() {
  const { supabaseUrl, supabaseKey } = env();
  if (!supabaseUrl || !supabaseKey) {
    throw new Error("SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY sao obrigatorios.");
  }
}

function toNum(value: unknown): number {
  if (typeof value === "string") {
    const raw = value.trim();
    if (!raw) return 0;
    const hasComma = raw.includes(",");
    const hasDot = raw.includes(".");
    const normalized =
      hasComma && hasDot
        ? raw.replace(/\./g, "").replace(",", ".")
        : hasComma
          ? raw.replace(",", ".")
          : raw;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function round(value: number, decimals = 2): number {
  const base = 10 ** decimals;
  return Math.round(value * base) / base;
}

function resolveAsset(symbolOrAsset: string): string {
  const value = decodeURIComponent(symbolOrAsset || "").toUpperCase();
  return SYMBOL_TO_ASSET[value] || value;
}

async function fetchPaged<T>(table: string, params: URLSearchParams, pageSize = 1000): Promise<T[]> {
  ensureEnv();
  const { supabaseUrl } = env();
  const allRows: T[] = [];
  let offset = 0;

  while (true) {
    const pageParams = new URLSearchParams(params);
    pageParams.set("limit", String(pageSize));
    pageParams.set("offset", String(offset));

    const url = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/${table}?${pageParams.toString()}`;
    const response = await fetch(url, { headers: headers() });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Supabase error (${response.status}) ${body}`);
    }
    const data = (await response.json()) as T[];
    if (!Array.isArray(data) || data.length === 0) break;

    allRows.push(...data);
    if (data.length < pageSize) break;
    offset += pageSize;
  }

  return allRows;
}

function computeVolatility(closes: number[], period: number): number {
  if (closes.length < period + 1) return 0;
  const slice = closes.slice(-(period + 1));
  const returns: number[] = [];
  for (let i = 1; i < slice.length; i += 1) {
    const prev = slice[i - 1];
    const curr = slice[i];
    if (prev > 0 && curr > 0) returns.push(Math.log(curr / prev));
  }
  if (returns.length < 2) return 0;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / (returns.length - 1);
  return round(Math.sqrt(variance) * Math.sqrt(252) * 100, 2);
}

function computeSma(closes: number[], period: number): number {
  if (closes.length < period) return 0;
  const slice = closes.slice(-period);
  return round(slice.reduce((a, b) => a + b, 0) / period, 2);
}

function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function signalByMean(current: number, mean: number): "compra" | "venda" | "neutro" {
  const tolerance = Math.max(Math.abs(mean) * 0.01, 0.0001);
  if (current > mean + tolerance) return "compra";
  if (current < mean - tolerance) return "venda";
  return "neutro";
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
}

function inferMacroGroupFromAsset(asset: string): string {
  const normalized = normalizeText(asset);
  for (const [macroGroup, keywords] of Object.entries(MACRO_GROUP_KEYWORDS)) {
    if (keywords.some((keyword) => normalized.includes(normalizeText(keyword)))) {
      return macroGroup;
    }
  }
  return "OUTROS";
}

function dimMatchForAsset(asset: string, dimRows: DimAssetRow[]): DimAssetRow | null {
  const normalized = normalizeText(asset);
  return (
    dimRows.find((row) =>
      [row.asset_code, row.asset_name, row.source_slug]
        .filter((value): value is string => Boolean(value))
        .some((value) => normalizeText(value) === normalized),
    ) || null
  );
}

function metricSignal(row: MetricRow, key: keyof MetricRow, meanKey: keyof MetricRow, signalKey: keyof MetricRow) {
  const explicit = row[signalKey];
  if (explicit === "compra" || explicit === "venda" || explicit === "neutro") return explicit;
  return signalByMean(toNum(row[key]), toNum(row[meanKey]));
}

function latestMetricValue(rows: MetricRow[], key: keyof MetricRow): number {
  for (const row of rows) {
    const value = row[key];
    if (value != null && Number.isFinite(Number(value))) return Number(value);
  }
  return 0;
}

export async function getMarketData() {
  const { pricesTable } = env();
  const latestTable = process.env.SUPABASE_LATEST_PRICES_VIEW || "agro_latest_prices";
  const latestParams = new URLSearchParams({
    select: "trade_date,asset,ticker,exchange,description,close",
    order: "asset.asc",
  });
  const latestRows = await fetchPaged<LatestPriceRow>(latestTable, latestParams, 1000);

  const assets = latestRows
    .map((row) => row.asset)
    .filter((asset): asset is string => Boolean(asset));
  const recentStartDate = new Date(Date.now() - 1000 * 60 * 60 * 24 * 14).toISOString().slice(0, 10);
  const priceParams = new URLSearchParams({
    select: "asset,trade_date,close",
    order: "trade_date.desc",
    trade_date: `gte.${recentStartDate}`,
  });
  if (assets.length > 0) {
    priceParams.set("asset", `in.(${assets.join(",")})`);
  }
  const priceRows = await fetchPaged<PriceRow>(pricesTable, priceParams, 1000);
  const lastTwoByAsset = new Map<string, number[]>();

  for (const row of priceRows) {
    if (!row.asset || row.close == null) continue;
    const values = lastTwoByAsset.get(row.asset) || [];
    if (values.length < 2) {
      values.push(toNum(row.close));
      lastTwoByAsset.set(row.asset, values);
    }
  }

  return latestRows
    .filter((row) => row.asset && row.close != null)
    .map((row) => {
      const asset = row.asset;
      const price = toNum(row.close);
      const history = lastTwoByAsset.get(asset) || [];
      const latestClose = history[0] ?? price;
      const previousClose = history[1];
      const change = previousClose == null ? 0 : round(latestClose - previousClose);
      const changePercent =
        previousClose == null || previousClose === 0
          ? 0
          : round(((latestClose - previousClose) / previousClose) * 100);

      return {
        name: row.description || asset,
        ticker: row.ticker || asset,
        asset,
        market: row.exchange || "N/A",
        trade_date: row.trade_date,
        price: round(price),
        change,
        changePercent,
      };
    });
}

export async function getHistorical(symbolOrAsset: string, startDate: string, endDate: string) {
  const { pricesTable } = env();
  const asset = resolveAsset(symbolOrAsset);
  const params = new URLSearchParams({
    select: "trade_date,open,high,low,close,volume",
    asset: `eq.${asset}`,
    trade_date: `gte.${startDate}`,
    order: "trade_date.asc",
  });
  params.append("trade_date", `lte.${endDate}`);

  const rows = await fetchPaged<PriceRow>(pricesTable, params, 1000);
  return rows.map((row) => ({
    date: row.trade_date,
    open: row.open == null ? null : toNum(row.open),
    high: row.high == null ? null : toNum(row.high),
    low: row.low == null ? null : toNum(row.low),
    close: row.close == null ? null : toNum(row.close),
    volume: row.volume == null ? null : toNum(row.volume),
  }));
}

export async function getAnalysis(symbolOrAsset: string, selectedDate?: string) {
  const { metricsTable } = env();
  const asset = resolveAsset(symbolOrAsset);
  const metricParams = new URLSearchParams({
    select: "trade_date,asset,close,mom_3m,vol_30d_anualizada,zscore_252d,trend_ema_50_200,signal_mom_3m,signal_vol_30d_anualizada,signal_zscore_252d,signal_trend_ema_50_200,recommendation",
    asset: `eq.${asset}`,
    order: "trade_date.desc",
    limit: "500",
  });
  const metricRows = await fetchPaged<MetricRow>(metricsTable, metricParams, 1000);
  const latestMetric = selectedDate
    ? metricRows.find((row) => row.trade_date === selectedDate) || metricRows[0]
    : metricRows[0];
  const availableDates = metricRows.map((row) => row.trade_date);

  const momCurrent = selectedDate ? toNum(latestMetric?.mom_3m) : latestMetricValue(metricRows, "mom_3m");
  const volCurrent = selectedDate ? toNum(latestMetric?.vol_30d_anualizada) : latestMetricValue(metricRows, "vol_30d_anualizada");
  const zscoreCurrent = selectedDate ? toNum(latestMetric?.zscore_252d) : latestMetricValue(metricRows, "zscore_252d");
  const trendCurrent = selectedDate ? toNum(latestMetric?.trend_ema_50_200) : latestMetricValue(metricRows, "trend_ema_50_200");

  const momSeries = metricRows.map((row) => row.mom_3m).filter((v): v is number => v != null && Number.isFinite(Number(v))).map(Number);
  const volSeries = metricRows.map((row) => row.vol_30d_anualizada).filter((v): v is number => v != null && Number.isFinite(Number(v))).map(Number);
  const zscoreSeries = metricRows.map((row) => row.zscore_252d).filter((v): v is number => v != null && Number.isFinite(Number(v))).map(Number);
  const trendSeries = metricRows.map((row) => row.trend_ema_50_200).filter((v): v is number => v != null && Number.isFinite(Number(v))).map(Number);

  const means = {
    mom_3m: avg(momSeries),
    vol_30d_anualizada: avg(volSeries),
    zscore_252d: avg(zscoreSeries),
    trend_ema_50_200: avg(trendSeries),
  };

  const signals = {
    mom_3m: signalByMean(momCurrent, means.mom_3m),
    vol_30d_anualizada: signalByMean(volCurrent, means.vol_30d_anualizada),
    zscore_252d: signalByMean(zscoreCurrent, means.zscore_252d),
    trend_ema_50_200: signalByMean(trendCurrent, means.trend_ema_50_200),
  };
  const recommendationScore =
    (signals.mom_3m === "compra" ? 1 : signals.mom_3m === "venda" ? -1 : 0) +
    (signals.vol_30d_anualizada === "compra" ? 1 : signals.vol_30d_anualizada === "venda" ? -1 : 0) +
    (signals.zscore_252d === "compra" ? 1 : signals.zscore_252d === "venda" ? -1 : 0) +
    (signals.trend_ema_50_200 === "compra" ? 1 : signals.trend_ema_50_200 === "venda" ? -1 : 0);
  const recommendation = recommendationScore > 0 ? "compra" : recommendationScore < 0 ? "venda" : "neutro";

  return {
    asset,
    trade_date: latestMetric?.trade_date || null,
    available_dates: availableDates,
    current_price: round(toNum(latestMetric?.close), 2),
    mom_3m: round(momCurrent, 4),
    vol_30d_anualizada: round(volCurrent, 4),
    zscore_252d: round(zscoreCurrent, 4),
    trend_ema_50_200: round(trendCurrent, 4),
    historical_means: {
      mom_3m: round(means.mom_3m, 4),
      vol_30d_anualizada: round(means.vol_30d_anualizada, 4),
      zscore_252d: round(means.zscore_252d, 4),
      trend_ema_50_200: round(means.trend_ema_50_200, 4),
    },
    signal: recommendation,
    signals,
  };
}

export async function getAnalysisByMacroGroup(macroGroup = "SOJA", selectedDate?: string) {
  const { metricsTable } = env();
  const requestedMacroGroup = normalizeText(macroGroup || "SOJA");
  const dimParams = new URLSearchParams({
    select: "asset_id,asset_code,asset_name,macro_group,family,variant,region,source_slug,source_series_id",
    macro_group: `eq.${requestedMacroGroup}`,
    order: "asset_name.asc",
    limit: "1000",
  });

  let dimRows: DimAssetRow[] = [];
  try {
    dimRows = await fetchPaged<DimAssetRow>("dim_assets", dimParams, 1000);
  } catch (error) {
    console.warn("dim_assets unavailable for analysis macro filter; using asset-name fallback.", error);
  }

  const metricParams = new URLSearchParams({
    select:
      "trade_date,asset,close,mom_3m,vol_30d_anualizada,zscore_252d,trend_ema_50_200,mean_hist_mom_3m,mean_hist_vol_30d_anualizada,mean_hist_zscore_252d,mean_hist_trend_ema_50_200,signal_mom_3m,signal_vol_30d_anualizada,signal_zscore_252d,signal_trend_ema_50_200,recommendation",
    order: "trade_date.desc,asset.asc",
    limit: "10000",
  });
  if (selectedDate) {
    metricParams.set("trade_date", `eq.${selectedDate}`);
  }

  const metricRows = await fetchPaged<MetricRow>(metricsTable, metricParams, 1000);
  const latestByAsset = new Map<string, MetricRow>();
  const availableDates = Array.from(new Set(metricRows.map((row) => row.trade_date))).sort((a, b) => (a < b ? 1 : -1));

  for (const row of metricRows) {
    if (!row.asset || latestByAsset.has(row.asset)) continue;
    const dimMatch = dimMatchForAsset(row.asset, dimRows);
    const inferredMacro = dimMatch?.macro_group || inferMacroGroupFromAsset(row.asset);
    if (normalizeText(inferredMacro) === requestedMacroGroup) {
      latestByAsset.set(row.asset, row);
    }
  }

  const cards = Array.from(latestByAsset.values()).map((row) => {
    const dimMatch = dimMatchForAsset(row.asset, dimRows);
    const signals = {
      mom_3m: metricSignal(row, "mom_3m", "mean_hist_mom_3m", "signal_mom_3m"),
      vol_30d_anualizada: metricSignal(
        row,
        "vol_30d_anualizada",
        "mean_hist_vol_30d_anualizada",
        "signal_vol_30d_anualizada",
      ),
      zscore_252d: metricSignal(row, "zscore_252d", "mean_hist_zscore_252d", "signal_zscore_252d"),
      trend_ema_50_200: metricSignal(
        row,
        "trend_ema_50_200",
        "mean_hist_trend_ema_50_200",
        "signal_trend_ema_50_200",
      ),
    };
    const recommendation =
      row.recommendation ||
      (() => {
        const score = Object.values(signals).reduce((acc, signal) => acc + (signal === "compra" ? 1 : signal === "venda" ? -1 : 0), 0);
        return score > 0 ? "compra" : score < 0 ? "venda" : "neutro";
      })();

    return {
      asset: row.asset,
      asset_id: dimMatch?.asset_id ?? null,
      asset_name: dimMatch?.asset_name || row.asset,
      asset_code: dimMatch?.asset_code || null,
      macro_group: dimMatch?.macro_group || inferMacroGroupFromAsset(row.asset),
      family: dimMatch?.family || dimMatch?.macro_group || inferMacroGroupFromAsset(row.asset),
      variant: dimMatch?.variant || "PADRAO",
      region: dimMatch?.region || null,
      trade_date: row.trade_date,
      close: round(toNum(row.close), 2),
      recommendation,
      signals,
      metrics: [
        {
          code: "mom_3m",
          label: "Momentum 3M",
          value: round(toNum(row.mom_3m), 4),
          historical_mean: round(toNum(row.mean_hist_mom_3m), 4),
          signal: signals.mom_3m,
          status: "ready",
        },
        {
          code: "vol_30d_anualizada",
          label: "Volatilidade 30D anualizada",
          value: round(toNum(row.vol_30d_anualizada), 4),
          historical_mean: round(toNum(row.mean_hist_vol_30d_anualizada), 4),
          signal: signals.vol_30d_anualizada,
          status: "ready",
        },
        {
          code: "zscore_252d",
          label: "Z-score 252D",
          value: round(toNum(row.zscore_252d), 4),
          historical_mean: round(toNum(row.mean_hist_zscore_252d), 4),
          signal: signals.zscore_252d,
          status: "ready",
        },
        {
          code: "trend_ema_50_200",
          label: "Tendencia EMA 50/200",
          value: round(toNum(row.trend_ema_50_200), 4),
          historical_mean: round(toNum(row.mean_hist_trend_ema_50_200), 4),
          signal: signals.trend_ema_50_200,
          status: "ready",
        },
      ],
      analyses: [
        {
          code: "quant_metrics",
          label: "Metricas quantitativas",
          recommendation,
          status: "ready",
        },
        {
          code: "fundamentals_conab",
          label: "Fundamentos CONAB",
          recommendation: "neutro",
          status: "planned",
        },
      ],
    };
  });

  const summary = cards.reduce(
    (acc, card) => {
      acc.total_assets += 1;
      acc[card.recommendation] += 1;
      return acc;
    },
    { total_assets: 0, compra: 0, venda: 0, neutro: 0 } as Record<"total_assets" | "compra" | "venda" | "neutro", number>,
  );

  return {
    macro_group: requestedMacroGroup,
    selected_date: selectedDate || cards[0]?.trade_date || null,
    available_dates: availableDates,
    summary,
    cards,
    schema_version: "analysis_macro_group.v1",
  };
}

/** Ultimo preco semanal ao produtor (CONAB) por produto e UF. Series paradas ha mais de 90 dias ficam fora. */
export async function getPhysicalMarketData() {
  if (physicalCache.data.length > 0 && Date.now() - physicalCache.at < PHYSICAL_CACHE_TTL_MS) return physicalCache.data;

  const cutoff = new Date(Date.now() - PHYSICAL_MAX_AGE_DAYS * 86_400_000).toISOString().slice(0, 10);
  const data = await fetchPaged<PhysicalPrice>("vw_conab_physical_latest", new URLSearchParams({
    select: "product_id,uf,week_start,week_end,product,macro_group,price_kg,sale_unit,sale_unit_kg",
    week_end: `gte.${cutoff}`,
    order: "product.asc,uf.asc",
  }));
  physicalCache = { at: Date.now(), data };
  return data;
}

export async function getPhysicalMarketHistory(productId: number, uf: string) {
  return fetchPaged<PhysicalPoint>("conab_physical_prices", new URLSearchParams({
    select: "week_end,price_kg",
    product_id: `eq.${productId}`,
    uf: `eq.${uf}`,
    order: "week_end.asc",
  }));
}

let localPriceCache: { at: number; data: ReturnType<typeof computeLocalPrice> } | null = null;

/** Base por estado (CONAB x B3) dos ultimos 12 meses. */
export async function getLocalPriceThermometer() {
  if (localPriceCache && Date.now() - localPriceCache.at < PHYSICAL_CACHE_TTL_MS) return localPriceCache.data;

  // 12 meses de janela mais a folga dos dados que chegam com atraso.
  const since = new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10);
  const [prices, closes] = await Promise.all([
    fetchPaged<WeeklyPrice>("conab_physical_prices", new URLSearchParams({
      select: "product_id,uf,week_start,week_end,price_kg,sale_unit_kg",
      product_id: `in.(${LOCAL_PRICE_COMMODITIES.map((item) => item.productId).join(",")})`,
      week_end: `gte.${since}`,
      order: "product_id.asc,uf.asc,week_end.asc",
    })),
    fetchPaged<FutureClose>(env().pricesTable, new URLSearchParams({
      select: "asset,trade_date,close",
      asset: `in.(${LOCAL_PRICE_COMMODITIES.map((item) => item.asset).join(",")})`,
      trade_date: `gte.${since}`,
      order: "asset.asc,trade_date.asc",
    })),
  ]);
  const data = computeLocalPrice(prices, closes);
  if (data.some((item) => item.states.length > 0)) localPriceCache = { at: Date.now(), data };
  return data;
}
