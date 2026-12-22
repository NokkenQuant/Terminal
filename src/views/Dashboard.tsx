import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, ArrowDownRight, RefreshCw } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import ReferenceDate from '../components/ReferenceDate';
import { formatIsoDate } from '../dates';
import { AuthSession, getWatchlistAssetsAsync } from '../auth';

interface MarketDataItem {
  name: string;
  ticker: string;
  asset: string;
  market: string;
  trade_date?: string;
  price: number;
  change: number;
  changePercent: number;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#1a1c1a] border border-[#434843]/20 p-3 rounded-lg shadow-2xl backdrop-blur-md">
        <p className="text-[10px] uppercase font-bold text-[#c3c8c1] mb-1">{formatIsoDate(label)}</p>
        <p className="text-sm font-bold text-[#a1d494]">
          Preço: <span className="text-[#e2e3df] tabular-nums">{payload[0].value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
        </p>
      </div>
    );
  }
  return null;
};

type DashboardProps = {
  session: AuthSession | null;
};

export default function Dashboard({ session }: DashboardProps) {
  const [selectedSymbol, setSelectedSymbol] = useState('');
  const [marketData, setMarketData] = useState<MarketDataItem[]>([]);
  const [historicalData, setHistoricalData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [timeRange, setTimeRange] = useState('30d');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [watchlist, setWatchlist] = useState<string[]>([]);

  const fetchHistory = async (symbol: string, range: string) => {
    setLoading(true);
    try {
      const end = new Date();
      const start = new Date();
      if (range === '7d') start.setDate(end.getDate() - 7);
      else if (range === '30d') start.setDate(end.getDate() - 30);
      else if (range === '90d') start.setDate(end.getDate() - 90);
      else if (range === '1y') start.setFullYear(end.getFullYear() - 1);

      const response = await fetch(`/api/historical/${encodeURIComponent(symbol)}?startDate=${start.toISOString().split('T')[0]}&endDate=${end.toISOString().split('T')[0]}`);
      const data = await response.json();
      if (Array.isArray(data)) {
        setHistoricalData(data.map(d => ({
          date: d.date,
          price: d.close
        })));
      }
    } catch (error) {
      console.error("Error fetching dashboard history:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const fetchMarketData = async () => {
      try {
        const response = await fetch('/api/market-data');
        const data = await response.json();
        if (Array.isArray(data)) {
          setMarketData(data);
          setLastUpdated(new Date());
          if (data.length > 0) {
            setSelectedSymbol((current) => current || data[0].ticker);
          }
        }
      } catch (error) {
        console.error("Error fetching market data:", error);
      }
    };
    fetchMarketData();
  }, []);

  useEffect(() => {
    const load = async () => {
      if (!session) {
        setWatchlist([]);
        return;
      }
      try {
        setWatchlist(await getWatchlistAssetsAsync());
      } catch (error) {
        console.error(error);
        setWatchlist([]);
      }
    };
    load();
  }, [session]);

  const watchlistMarketData = useMemo(
    () => marketData.filter((item) => watchlist.includes(item.asset)),
    [marketData, watchlist]
  );

  useEffect(() => {
    if (watchlistMarketData.length === 0) {
      setSelectedSymbol('');
      return;
    }
    if (!watchlistMarketData.some((item) => item.ticker === selectedSymbol)) {
      setSelectedSymbol(watchlistMarketData[0].ticker);
    }
  }, [watchlistMarketData, selectedSymbol]);

  const selectedAssetInfo = useMemo(
    () => watchlistMarketData.find((c) => c.ticker === selectedSymbol) || watchlistMarketData[0],
    [watchlistMarketData, selectedSymbol]
  );

  // O historico e indexado pelo codigo do ativo, nao pelo ticker da bolsa.
  const selectedAssetCode = selectedAssetInfo?.asset;
  useEffect(() => {
    if (!selectedAssetCode) return;
    fetchHistory(selectedAssetCode, timeRange);
  }, [selectedAssetCode, timeRange]);

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {watchlistMarketData.length === 0 ? (
        <section className="bg-[#1e201e] rounded-2xl border border-[#434843]/10 p-10 text-center">
          <h1 className="text-2xl font-headline font-extrabold text-[#e2e3df] mb-2">Painel vazio</h1>
          <p className="text-sm text-[#c3c8c1]">
            Favorite ativos na aba Dados de Mercado para montar seu portfolio de acompanhamento.
          </p>
        </section>
      ) : (
      <>
      {/* Linha de Ticker */}
      <div className="flex items-center gap-4 overflow-x-auto pb-2 whitespace-nowrap scrollbar-hide">
        {watchlistMarketData.map((c) => (
          <div key={c.ticker} className="bg-[#1e201e] px-3 py-1.5 rounded flex items-center gap-3 border-l-2 border-[#a1d494]">
            <span className="text-[10px] font-bold text-[#c3c8c1]">{c.ticker}</span>
            <span className="tabular-nums font-semibold text-sm text-[#e2e3df]">{c.price.toLocaleString('pt-BR')}</span>
            <span className={`text-[10px] flex items-center ${c.change > 0 ? 'text-[#a1d494]' : 'text-[#ffb4ab]'}`}>
              {c.change > 0 ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}
              {Math.abs(c.changePercent)}%
            </span>
          </div>
        ))}
      </div>

      {/* Grade do Dashboard */}
      <div className="grid grid-cols-12 gap-6">
        {/* Coluna Central: Dados e Gráficos */}
        <div className="col-span-12 space-y-6">
          {/* Tabela de Commodities de Alta Densidade */}
          <section className="bg-[#1e201e] rounded-xl overflow-hidden border border-[#434843]/10">
            <div className="px-4 py-3 flex justify-between items-center bg-[#292a28]">
              <h3 className="font-headline font-bold text-sm tracking-wide text-[#e2e3df]">MONITOR DE GRÃOS E OLEAGINOSAS</h3>
              <div className="flex gap-2">
                <span className="bg-[#043405] text-[#a1d494] text-[10px] font-bold px-2 py-0.5 rounded">API</span>
                <span className="text-[10px] text-[#c3c8c1] opacity-60">
                  {lastUpdated ? `Consultado às ${lastUpdated.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'Aguardando dados'}
                </span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#1a1c1a] text-[10px] uppercase tracking-widest text-[#c3c8c1] font-bold">
                  <tr>
                    <th className="px-4 py-2">Instrumento</th>
                    <th className="px-4 py-2">Último Preço</th>
                    <th className="px-4 py-2">Variação</th>
                    <th className="px-4 py-2">% Var</th>
                    <th className="px-4 py-2">Referência</th>
                  </tr>
                </thead>
                <tbody className="text-sm tabular-nums divide-y divide-[#434843]/10 text-[#e2e3df]">
                  {watchlistMarketData.map((c) => (
                    <tr 
                      key={c.ticker} 
                      onClick={() => setSelectedSymbol(c.ticker)}
                      className={`hover:bg-[#333533] transition-colors group cursor-pointer ${selectedSymbol === c.ticker ? 'bg-[#333533]' : ''}`}
                    >
                      <td className="px-4 py-3 font-semibold">
                        <div className="flex items-center gap-2">
                          {selectedSymbol === c.ticker && <div className="w-1.5 h-1.5 rounded-full bg-[#a1d494] animate-pulse"></div>}
                          {c.name}
                        </div>
                      </td>
                      <td className="px-4 py-3">{c.price.toLocaleString('pt-BR')}</td>
                      <td className={`px-4 py-3 ${c.change > 0 ? 'text-[#a1d494]' : 'text-[#ffb4ab]'}`}>
                        {c.change > 0 ? '+' : ''}{c.change}
                      </td>
                      <td className={`px-4 py-3 ${c.change > 0 ? 'text-[#a1d494]' : 'text-[#ffb4ab]'}`}>
                        {c.change > 0 ? '+' : ''}{c.changePercent}%
                      </td>
                      <td className="px-4 py-3"><ReferenceDate date={c.trade_date} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Grade de Grficos Macro */}
          <section className="bg-[#1e201e] rounded-xl p-6 border border-[#434843]/10">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h4 className="text-[10px] text-[#c3c8c1] font-bold uppercase tracking-widest">Histórico de Preços / {selectedAssetInfo?.name || '-'}</h4>
                  <span className="bg-[#a1d494]/10 text-[#a1d494] text-[9px] font-bold px-1.5 py-0.5 rounded">INTERATIVO</span>
                </div>
                <div className="flex items-baseline gap-3">
                  <span className="text-3xl font-headline font-extrabold text-[#e2e3df]">
                    {historicalData.length > 0 ? historicalData[historicalData.length - 1].price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}
                  </span>
                  <span className={`text-sm font-bold ${selectedAssetInfo?.change > 0 ? 'text-[#a1d494]' : 'text-[#ffb4ab]'}`}>
                    {selectedAssetInfo?.change > 0 ? '+' : ''}{selectedAssetInfo?.changePercent ?? 0}%
                  </span>
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                <div className="bg-[#1a1c1a] p-1 rounded-lg flex gap-1 border border-[#434843]/10">
                  {[
                    { label: '7D', value: '7d' },
                    { label: '1M', value: '30d' },
                    { label: '3M', value: '90d' },
                    { label: '1A', value: '1y' }
                  ].map((t) => (
                    <button 
                      key={t.value}
                      onClick={() => setTimeRange(t.value)}
                      className={`text-[10px] px-3 py-1.5 rounded-md font-bold transition-all ${timeRange === t.value ? 'bg-[#333533] text-[#a1d494] shadow-lg' : 'text-[#c3c8c1] hover:text-[#e2e3df]'}`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="h-[350px] w-full relative">
              {loading && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#1e201e]/50 backdrop-blur-[1px]">
                  <RefreshCw className="animate-spin text-[#a1d494]" size={32} />
                </div>
              )}
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={historicalData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#a1d494" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#a1d494" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#434843" vertical={false} opacity={0.2} />
                  <XAxis 
                    dataKey="date" 
                    hide 
                  />
                  <YAxis 
                    domain={['auto', 'auto']} 
                    orientation="right"
                    tick={{ fill: '#c3c8c1', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(val) => val.toLocaleString()}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Area 
                    type="monotone" 
                    dataKey="price" 
                    stroke="#a1d494" 
                    strokeWidth={2}
                    fillOpacity={1} 
                    fill="url(#colorPrice)" 
                    animationDuration={1000}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            
            <div className="mt-4 flex justify-between items-center text-[10px] text-[#c3c8c1] font-bold uppercase tracking-widest opacity-60">
              <span>{historicalData.length > 0 ? formatIsoDate(historicalData[0].date) : ''}</span>
              <div className="flex gap-4">
                <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-[#a1d494]"></div> FECHAMENTO</span>
              </div>
              <span>{historicalData.length > 0 ? formatIsoDate(historicalData[historicalData.length - 1].date) : ''}</span>
            </div>
          </section>

        </div>
      </div>

      </>
      )}
    </motion.div>
  );
}
