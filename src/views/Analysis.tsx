import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Sprout, Database, ArrowUpRight, ArrowDownRight, Activity, Shield, Zap, RefreshCw } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import MacroGroupSelector from '../components/MacroGroupSelector';
import { useSharedMacroGroup } from '../hooks/useSharedMacroGroup';
import ReferenceDate from '../components/ReferenceDate';
import { authFetch } from '../auth';
import { formatIsoDate } from '../dates';

interface AnalysisMetrics {
  mom_3m: number;
  vol_30d_anualizada: number;
  zscore_252d: number;
  trend_ema_50_200: number;
  current_price: number;
  available_dates?: string[];
  signal?: 'compra' | 'venda' | 'neutro';
  signals?: Record<string, 'compra' | 'venda' | 'neutro'>;
}

interface MacroAnalysisCard {
  asset: string;
  asset_name: string;
  macro_group: string;
  family: string;
  variant: string;
  trade_date: string;
  close: number;
  recommendation: 'compra' | 'venda' | 'neutro';
  analyses: Array<{
    code: string;
    label: string;
    recommendation: 'compra' | 'venda' | 'neutro';
    status: 'ready' | 'planned';
  }>;
}

interface MacroAnalysis {
  macro_group: string;
  selected_date: string | null;
  available_dates: string[];
  summary: {
    total_assets: number;
    compra: number;
    venda: number;
    neutro: number;
  };
  cards: MacroAnalysisCard[];
}

interface MarketAssetInfo {
  name: string;
  ticker: string;
  asset: string;
  market: string;
  trade_date?: string;
  price: number;
  change: number;
  changePercent: number;
}

interface HistoricalPoint {
  date: string;
  open?: number | null;
  high?: number | null;
  low?: number | null;
  close?: number | null;
  volume?: number | null;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#1a1c1a] border border-[#434843] p-3 rounded-lg shadow-2xl">
        <p className="text-[10px] font-bold text-[#c3c8c1] mb-1 uppercase tracking-widest">{formatIsoDate(label)}</p>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-[#a1d494]"></div>
        <p className="text-sm font-bold text-[#e2e3df]">
            Preço: <span className="tabular-nums">{payload[0].value.toFixed(2)}</span>
          </p>
        </div>
        <div className="flex items-center gap-2 mt-1">
          <div className="w-2 h-2 rounded-full bg-[#a1d494]"></div>
          <p className="text-[10px] text-[#c3c8c1]">
            Volume: <span className="tabular-nums">{payload[0].payload.volume?.toLocaleString('pt-BR') ?? '-'}</span>
          </p>
        </div>
      </div>
    );
  }
  return null;
};

export default function Analysis() {
  const [historyDays, setHistoryDays] = useState(180);
  const [accessError, setAccessError] = useState('');
  const [metrics, setMetrics] = useState<AnalysisMetrics | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState('SOJA_EUA');
  const [selectedMacroGroup, setSelectedMacroGroup] = useSharedMacroGroup('SOJA');
  const [selectedMetricDate, setSelectedMetricDate] = useState('');
  const [macroAnalysis, setMacroAnalysis] = useState<MacroAnalysis | null>(null);
  const [loadingMacroAnalysis, setLoadingMacroAnalysis] = useState(false);
  const [assetOptions, setAssetOptions] = useState<string[]>([]);
  const [marketAssets, setMarketAssets] = useState<MarketAssetInfo[]>([]);
  const [assetHistory, setAssetHistory] = useState<HistoricalPoint[]>([]);

  useEffect(() => {
    const fetchAssets = async () => {
      try {
        const response = await fetch('/api/market-data');
        const data = await response.json();
        if (Array.isArray(data)) {
          setMarketAssets(data);
          const assets = Array.from(new Set(data.map((item: any) => item.asset).filter(Boolean))).sort();
          setAssetOptions(assets);
          if (assets.length > 0 && !assets.includes(selectedAsset)) setSelectedAsset(assets[0]);
        }
      } catch (error) {
        console.error("Error fetching assets:", error);
      }
    };
    fetchAssets();
  }, []);

  useEffect(() => {
    const fetchMacroAnalysis = async () => {
      setLoadingMacroAnalysis(true);
      try {
        const q = new URLSearchParams({
          macro_group: selectedMacroGroup,
          ...(selectedMetricDate ? { date: selectedMetricDate } : {}),
        });
        const response = await authFetch(`/api/analysis?${q.toString()}`);
        const data = await response.json();
        setAccessError(response.status === 403 ? data?.error || 'Acesso negado.' : '');
        if (data && !data.error) {
          setMacroAnalysis(data);
          if (!selectedMetricDate && data.available_dates?.[0]) {
            setSelectedMetricDate(data.available_dates[0]);
          }
        } else {
          setMacroAnalysis(null);
        }
      } catch (error) {
        console.error("Error fetching macro analysis:", error);
        setMacroAnalysis(null);
      } finally {
        setLoadingMacroAnalysis(false);
      }
    };
    fetchMacroAnalysis();
  }, [selectedMacroGroup, selectedMetricDate]);

  useEffect(() => {
    const fetchMetrics = async () => {
      setLoadingMetrics(true);
      try {
        const query = selectedMetricDate ? `?date=${selectedMetricDate}` : '';
        const response = await authFetch(`/api/analysis/${encodeURIComponent(selectedAsset)}${query}`);
        const data = await response.json();
        if (data && !data.error) {
          setMetrics(data);
          if (!selectedMetricDate && data.available_dates?.[0]) {
            setSelectedMetricDate(data.available_dates[0]);
          }
        } else {
          console.error("API returned error or invalid data:", data);
          setMetrics(null);
        }
      } catch (error) {
        console.error("Error fetching analysis metrics:", error);
        setMetrics(null);
      } finally {
        setLoadingMetrics(false);
      }
    };
    if (!selectedAsset) return;
    fetchMetrics();
  }, [selectedAsset, selectedMetricDate]);
  useEffect(() => {
    const fetchAssetHistory = async () => {
      if (!selectedAsset) return;
      try {
        const end = new Date();
        const start = new Date();
        start.setDate(end.getDate() - historyDays);
        const response = await fetch(`/api/historical/${encodeURIComponent(selectedAsset)}?startDate=${start.toISOString().slice(0, 10)}&endDate=${end.toISOString().slice(0, 10)}`);
        const data = await response.json();
        if (Array.isArray(data)) {
          setAssetHistory(data);
        } else {
          setAssetHistory([]);
        }
      } catch (error) {
        console.error("Error fetching analysis history:", error);
        setAssetHistory([]);
      }
    };
    fetchAssetHistory();
  }, [selectedAsset, historyDays]);

  const chartData = assetHistory.filter((point) => point.close != null);
  const selectedMarketAsset = marketAssets.find((item) => item.asset === selectedAsset) || marketAssets[0];
  const latestHistoryPoint = assetHistory.length > 0 ? assetHistory[assetHistory.length - 1] : null;
  const iconByAsset: Record<string, any> = {
    SOJA_EUA: Sprout,
    MILHO_EUA: Database,
    TRIGO_SRW: Shield,
    CAFE_EUA: Zap,
    ALGODAO: Activity,
  };
  const CommodityIcon = iconByAsset[selectedAsset] || Sprout;
  const max24h = latestHistoryPoint?.high ?? null;
  const min24h = latestHistoryPoint?.low ?? null;
  const volume24h = latestHistoryPoint?.volume ?? null;
  const signalColor = (signal: 'compra' | 'venda' | 'neutro') =>
    signal === 'compra' ? 'text-[#a1d494]' : signal === 'venda' ? 'text-[#ffb4ab]' : 'text-[#c3c8c1]';

  if (accessError) {
    return (
      <section className="bg-[#1e201e] rounded-2xl border border-[#434843]/10 p-8">
        <h1 className="text-2xl font-headline font-extrabold text-[#e2e3df] mb-2">Analise de Ativos bloqueada</h1>
        <p className="text-sm text-[#c3c8c1]">{accessError}</p>
      </section>
    );
  }

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-8"
    >
      {/* Secao de Cabecalho: Titulo do Ativo e Estatisticas Chave */}
      <section className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 bg-[#1e201e] rounded-xl flex items-center justify-center border-b-2 border-[#a1d494]">
            <CommodityIcon size={40} className="text-[#a1d494] fill-current" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-3xl font-extrabold font-headline tracking-tighter text-[#e2e3df]">
                {(selectedMarketAsset?.name || selectedAsset).toUpperCase()}
              </h1>
              <span className="bg-[#292a28] px-2 py-0.5 rounded text-[10px] font-bold text-[#a1d494] tracking-widest">
                {selectedMarketAsset?.ticker || '-'}
              </span>
            </div>
            <div className="mb-2">
              <select
                value={selectedAsset}
                onChange={(e) => {
                  setSelectedAsset(e.target.value);
                  setSelectedMetricDate('');
                }}
                className="bg-[#0d0f0d] border border-[#434843]/20 rounded-lg py-1.5 px-3 text-xs text-[#e2e3df]"
              >
                {assetOptions.map((asset) => (
                  <option key={asset} value={asset}>{asset}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-4 text-sm">
              <span className={`${(selectedMarketAsset?.change || 0) >= 0 ? 'text-[#a1d494]' : 'text-[#ffb4ab]'} font-black tabular-nums text-xl`}>
                {(selectedMarketAsset?.price ?? 0).toLocaleString('pt-BR')}
              </span>
              <span className={`${(selectedMarketAsset?.change || 0) >= 0 ? 'text-[#a1d494]' : 'text-[#ffb4ab]'} flex items-center gap-1 font-semibold`}>
                {(selectedMarketAsset?.change || 0) >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                {(selectedMarketAsset?.change || 0) >= 0 ? '+' : ''}{(selectedMarketAsset?.change ?? 0).toFixed(2)} ({(selectedMarketAsset?.changePercent || 0) >= 0 ? '+' : ''}{(selectedMarketAsset?.changePercent ?? 0).toFixed(2)}%)
              </span>
              <span className="text-[#c3c8c1] opacity-50 font-medium tracking-tight uppercase text-xs">
                Mercado {selectedMarketAsset?.market || 'N/A'}
              </span>
              <ReferenceDate date={selectedMarketAsset?.trade_date} />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 w-full md:w-auto">
          {[
            { label: 'Máxima do dia', val: max24h != null ? max24h.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-', color: 'text-[#a1d494]' },
            { label: 'Mínima do dia', val: min24h != null ? min24h.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-', color: 'text-[#e2e3df]' },
            { label: 'Volume', val: volume24h != null ? volume24h.toLocaleString('pt-BR') : '-', color: 'text-[#e2e3df]' },
            { label: 'Variação', val: `${(selectedMarketAsset?.change || 0) >= 0 ? '+' : ''}${(selectedMarketAsset?.change ?? 0).toFixed(2)} (${(selectedMarketAsset?.changePercent || 0) >= 0 ? '+' : ''}${(selectedMarketAsset?.changePercent ?? 0).toFixed(2)}%)`, color: (selectedMarketAsset?.change || 0) >= 0 ? 'text-[#a1d494]' : 'text-[#ffb4ab]', border: `border-b-2 ${(selectedMarketAsset?.change || 0) >= 0 ? 'border-[#a1d494]' : 'border-[#ffb4ab]'}` }
          ].map((stat) => (
            <div key={stat.label} className={`bg-[#1e201e] p-3 rounded-lg ${stat.border || ''}`}>
              <p className="text-[10px] uppercase text-[#c3c8c1] mb-1 font-bold">{stat.label}</p>
              <p className={`text-sm font-bold tabular-nums ${stat.color}`}>{stat.val}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Layout Principal do Workspace */}
      <div className="grid grid-cols-12 gap-6">
        {/* Esquerda: Gráfico Técnico e Tabela */}
        <div className="col-span-12 flex flex-col gap-6">
          <div className="bg-[#1a1c1a] rounded-xl overflow-hidden flex flex-col h-[500px] border border-[#434843]/10">
            <div className="flex justify-between items-center px-6 py-4 bg-[#1e201e] border-b border-[#434843]/10">
              <h3 className="text-sm font-bold text-[#e2e3df]">Preço de fechamento</h3>
              <div className="flex bg-[#0d0f0d] rounded-lg p-1">
                {[{ label: '3M', days: 90 }, { label: '6M', days: 180 }, { label: '1A', days: 365 }].map((range) => (
                  <button
                    key={range.days}
                    onClick={() => setHistoryDays(range.days)}
                    className={`px-3 py-1 rounded text-[10px] font-bold transition-all ${historyDays === range.days ? 'bg-[#a1d494] text-[#0a3909]' : 'text-[#c3c8c1] hover:text-[#e2e3df]'}`}
                  >
                    {range.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 relative bg-[#0d0f0d] p-6">
              {chartData.length === 0 && (
                <p className="absolute inset-0 flex items-center justify-center text-sm text-[#c3c8c1]">Sem histórico no período.</p>
              )}
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#a1d494" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#a1d494" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e201e" vertical={false} />
                  <XAxis 
                    dataKey="date"
                    minTickGap={32}
                    tickFormatter={(value) => formatIsoDate(String(value)).slice(0, 5)}
                    stroke="#434843" 
                    fontSize={10} 
                    tickLine={false} 
                    axisLine={false}
                  />
                  <YAxis 
                    domain={['auto', 'auto']} 
                    stroke="#434843" 
                    fontSize={10} 
                    tickLine={false} 
                    axisLine={false}
                    orientation="right"
                    tickFormatter={(val) => val.toFixed(2)}
                  />
                  <Tooltip 
                    content={<CustomTooltip />}
                    cursor={{ stroke: '#a1d494', strokeWidth: 1 }}
                  />
                  <Area 
                    type="monotone" 
                    dataKey="close"
                    stroke="#a1d494" 
                    strokeWidth={2}
                    fillOpacity={1} 
                    fill="url(#colorPrice)" 
                    animationDuration={300}
                  />
                </AreaChart>
              </ResponsiveContainer>
              
            </div>
          </div>

          <p className="rounded-lg border border-[#e9c349]/30 bg-[#1e201e] px-4 py-3 text-xs text-[#c3c8c1]">
            Indicadores experimentais, ainda sem validação estatística. As classificações abaixo comparam cada métrica com sua
            média histórica e não são recomendação de compra ou venda.
          </p>

          <div className="bg-[#1e201e] p-6 rounded-xl border border-[#434843]/10">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
              <h3 className="text-lg font-bold font-headline flex items-center gap-2 text-[#e2e3df]">
                <Activity size={20} className="text-[#a1d494]" />
                Análises por Macro Grupo
              </h3>
              <div className="flex flex-wrap gap-3">
                <div>
                  <MacroGroupSelector
                    value={selectedMacroGroup}
                    onChange={(value) => {
                      setSelectedMacroGroup(value);
                      setSelectedMetricDate('');
                    }}
                    includeAll={false}
                    label="Macro grupo"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase text-[#c3c8c1] mb-1 font-bold">Data</label>
                  <select
                    value={selectedMetricDate}
                    onChange={(e) => setSelectedMetricDate(e.target.value)}
                    className="bg-[#0d0f0d] border border-[#434843]/20 rounded-lg py-2 px-3 text-xs text-[#e2e3df]"
                  >
                    {(macroAnalysis?.available_dates || metrics?.available_dates || []).map((date) => (
                      <option key={date} value={date}>{formatIsoDate(date)}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {loadingMacroAnalysis ? (
              <div className="flex items-center justify-center py-8 text-[#c3c8c1]">
                <RefreshCw className="animate-spin mr-2" size={18} /> Carregando macro grupo...
              </div>
            ) : macroAnalysis ? (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
                  {[
                    { label: 'Ativos', value: macroAnalysis.summary.total_assets, tone: 'text-[#e2e3df]' },
                    { label: 'Compra', value: macroAnalysis.summary.compra, tone: 'text-[#a1d494]' },
                    { label: 'Venda', value: macroAnalysis.summary.venda, tone: 'text-[#ffb4ab]' },
                    { label: 'Neutro', value: macroAnalysis.summary.neutro, tone: 'text-[#c3c8c1]' },
                  ].map((item) => (
                    <div key={item.label} className="bg-[#0d0f0d] rounded-lg border border-[#434843]/10 p-3">
                      <p className="text-[10px] uppercase font-bold text-[#c3c8c1] mb-1">{item.label}</p>
                      <p className={`text-xl font-black tabular-nums ${item.tone}`}>{item.value}</p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {macroAnalysis.cards.length === 0 ? (
                  <p className="text-sm text-[#c3c8c1]">Nenhuma análise encontrada para este macro grupo.</p>
                  ) : (
                    macroAnalysis.cards.map((card) => (
                      <button
                        key={card.asset}
                        onClick={() => {
                          setSelectedAsset(card.asset);
                          setSelectedMetricDate(card.trade_date);
                        }}
                        className={`text-left bg-[#0d0f0d] border rounded-lg p-4 transition-colors ${
                          selectedAsset === card.asset ? 'border-[#a1d494]/60' : 'border-[#434843]/10 hover:border-[#434843]/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold text-[#e2e3df]">{card.asset_name || card.asset}</p>
                            <p className="text-[10px] uppercase text-[#c3c8c1]">{card.family} / {card.variant}</p>
                          </div>
                          <span className={`text-[10px] uppercase font-black ${signalColor(card.recommendation)}`}>
                            {card.recommendation}
                          </span>
                        </div>
                        <div className="mt-3 flex items-center justify-between text-xs">
                          <span className="text-[#c3c8c1]">{formatIsoDate(card.trade_date)}</span>
                          <span className="text-[#e2e3df] font-bold tabular-nums">
                            {card.close.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {card.analyses.map((analysis) => (
                            <span
                              key={analysis.code}
                              className={`text-[10px] uppercase font-bold px-2 py-1 rounded bg-[#1e201e] ${
                                analysis.status === 'ready' ? signalColor(analysis.recommendation) : 'text-[#c3c8c1]'
                              }`}
                            >
                              {analysis.status === 'planned' ? `Planejado: ${analysis.label}` : analysis.label}
                            </span>
                          ))}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </>
            ) : (
              <p className="text-center py-8 text-[#c3c8c1]">Erro ao carregar analises por macro grupo.</p>
            )}
          </div>

          {/* Métricas diretas da tabela agro_metrics_analysis */}
          <div className="bg-[#1e201e] p-6 rounded-xl border border-[#434843]/10">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
              <h3 className="text-lg font-bold font-headline flex items-center gap-2 text-[#e2e3df]">
                <Activity size={20} className="text-[#a1d494]" />
                Métricas Quantitativas (Supabase)
              </h3>
              <div className="flex flex-wrap gap-3">
                <div>
                  <label className="block text-[10px] uppercase text-[#c3c8c1] mb-1 font-bold">Ativo</label>
                  <select
                    value={selectedAsset}
                    onChange={(e) => {
                      setSelectedAsset(e.target.value);
                      setSelectedMetricDate('');
                    }}
                    className="bg-[#0d0f0d] border border-[#434843]/20 rounded-lg py-2 px-3 text-xs text-[#e2e3df]"
                  >
                    {assetOptions.map((asset) => (
                      <option key={asset} value={asset}>{asset}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase text-[#c3c8c1] mb-1 font-bold">Data</label>
                  <select
                    value={selectedMetricDate}
                    onChange={(e) => setSelectedMetricDate(e.target.value)}
                    className="bg-[#0d0f0d] border border-[#434843]/20 rounded-lg py-2 px-3 text-xs text-[#e2e3df]"
                  >
                    {(metrics?.available_dates || []).map((date) => (
                      <option key={date} value={date}>{formatIsoDate(date)}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            {loadingMetrics ? (
              <div className="flex items-center justify-center py-8 text-[#c3c8c1]">
                <RefreshCw className="animate-spin mr-2" size={18} /> Carregando...
              </div>
            ) : metrics ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-[#0d0f0d] p-4 rounded-lg border border-[#434843]/10">
                  <p className="text-[10px] text-[#c3c8c1] uppercase font-bold mb-1">mom_3m</p>
                  <p className="text-xl font-bold text-[#e2e3df]">{metrics.mom_3m?.toFixed(4) ?? '-'}</p>
                  <p className="text-[11px] uppercase mt-2 font-bold text-[#a1d494]">{metrics.signals?.mom_3m || 'neutro'}</p>
                </div>
                <div className="bg-[#0d0f0d] p-4 rounded-lg border border-[#434843]/10">
                  <p className="text-[10px] text-[#c3c8c1] uppercase font-bold mb-1">vol_30d_anualizada</p>
                  <p className="text-xl font-bold text-[#e2e3df]">{metrics.vol_30d_anualizada?.toFixed(4) ?? '-'}</p>
                  <p className="text-[11px] uppercase mt-2 font-bold text-[#a1d494]">{metrics.signals?.vol_30d_anualizada || 'neutro'}</p>
                </div>
                <div className="bg-[#0d0f0d] p-4 rounded-lg border border-[#434843]/10">
                  <p className="text-[10px] text-[#c3c8c1] uppercase font-bold mb-1">zscore_252d</p>
                  <p className="text-xl font-bold text-[#e2e3df]">{metrics.zscore_252d?.toFixed(4) ?? '-'}</p>
                  <p className="text-[11px] uppercase mt-2 font-bold text-[#a1d494]">{metrics.signals?.zscore_252d || 'neutro'}</p>
                </div>
                <div className="bg-[#0d0f0d] p-4 rounded-lg border border-[#434843]/10">
                  <p className="text-[10px] text-[#c3c8c1] uppercase font-bold mb-1">trend_ema_50_200</p>
                  <p className="text-xl font-bold text-[#e2e3df]">{metrics.trend_ema_50_200?.toFixed(4) ?? '-'}</p>
                  <p className="text-[11px] uppercase mt-2 font-bold text-[#a1d494]">{metrics.signals?.trend_ema_50_200 || 'neutro'}</p>
                </div>
              </div>
            ) : (
              <p className="text-center py-8 text-[#c3c8c1]">Erro ao carregar metricas.</p>
            )}
          </div>

        </div>
      </div>
    </motion.div>
  );
}

