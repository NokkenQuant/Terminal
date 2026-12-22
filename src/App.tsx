import React, { useEffect, useMemo, useState } from "react";
import { View } from "./types";
import Sidebar from "./components/Sidebar";
import TopNav from "./components/TopNav";
import Dashboard from "./views/Dashboard";
import MarketData from "./views/MarketData";
import PhysicalMarket from "./views/PhysicalMarket";
import LocalPrice from "./views/LocalPrice";
import Premium from "./views/Premium";
import Analysis from "./views/Analysis";
import Pricing from "./views/Pricing";
import Profile from "./views/Profile";
import { BarChart3, BrainCircuit, Crown, LayoutDashboard, Thermometer, Wheat } from "lucide-react";
import { AuthSession, ensureAuthSeedUsers, getSession, login, logout, RegisterInput, registerFreeAccount, SESSION_EXPIRED_EVENT } from "./auth";

export default function App() {
  const [currentView, setCurrentView] = useState<View>(() =>
    new URLSearchParams(window.location.search).get("tela") === "preco-local" ? "local-price" : "dashboard",
  );
  const [session, setSession] = useState<AuthSession | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [marketSearch, setMarketSearch] = useState("");

  useEffect(() => {
    ensureAuthSeedUsers();
    setSession(getSession());
    const onExpired = () => {
      setSession(null);
      setSessionExpired(true);
      setCurrentView((view) => (view === "analysis" ? "dashboard" : view));
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  const isPremium = useMemo(() => session?.plan === "premium", [session]);

  const onLogin = async (username: string, password: string) => {
    const authSession = await login(username, password);
    setSession(authSession);
    setSessionExpired(false);
  };

  const onRegister = async (input: RegisterInput) => {
    await registerFreeAccount(input);
  };

  const onLogout = () => {
    logout();
    setSession(null);
    if (currentView === "analysis") {
      setCurrentView("dashboard");
    }
  };

  const goToView = (view: View) => {
    setMarketSearch("");
    if (view === "analysis" && !isPremium) {
      setCurrentView("premium");
      return;
    }
    setCurrentView(view);
  };

  const searchMarket = (query: string) => {
    setMarketSearch(query);
    setCurrentView("market-data");
  };

  const renderView = () => {
    switch (currentView) {
      case "dashboard":
        return <Dashboard session={session} onViewChange={goToView} />;
      case "market-data":
        return <React.Fragment key={marketSearch}><MarketData session={session} initialSearch={marketSearch} /></React.Fragment>;
      case "physical-market":
        return <PhysicalMarket />;
      case "local-price":
        return <LocalPrice />;
      case "premium":
        return <Premium isPremium={isPremium} onViewChange={goToView} />;
      case "analysis":
        return isPremium ? (
          <Analysis />
        ) : (
          <section className="bg-[#1e201e] rounded-2xl border border-[#434843]/10 p-8">
            <h1 className="text-2xl font-headline font-extrabold text-[#e2e3df] mb-2">Análise de Ativos bloqueada</h1>
            <p className="text-sm text-[#c3c8c1] mb-4">
              Somente assinantes premium podem acessar esta aba. As demais abas continuam livres.
            </p>
            <button
              onClick={() => setCurrentView("pricing")}
              className="bg-[#a1d494] text-[#0a3909] text-xs font-bold rounded-lg px-4 py-2"
            >
              Ver plano premium
            </button>
          </section>
        );
      case "pricing":
        return <Pricing />;
      case "portfolio":
        return <Profile session={session} />;
      default:
        return <Dashboard session={session} onViewChange={goToView} />;
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0d0f0d] text-[#e2e3df] font-body">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(161,212,148,0.12),transparent_26%),radial-gradient(circle_at_bottom_right,rgba(34,58,32,0.3),transparent_30%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-40 [background-image:linear-gradient(rgba(67,72,67,0.11)_1px,transparent_1px),linear-gradient(90deg,rgba(67,72,67,0.11)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(circle_at_center,black,transparent_84%)]" />
      <TopNav
        currentView={currentView}
        onViewChange={goToView}
        onSearch={searchMarket}
        session={session}
        onLogin={onLogin}
        onRegister={onRegister}
        onLogout={onLogout}
      />

      <div className="relative z-10 flex pt-14 h-screen overflow-hidden">
        <Sidebar currentView={currentView} onViewChange={goToView} session={session} />

        <main className="flex-1 ml-0 md:ml-64 p-4 pb-24 md:pb-6 lg:p-6 overflow-y-auto bg-transparent scrollbar-hide">
          {sessionExpired && (
            <p role="status" className="mb-4 rounded-lg border border-[#e9c349]/40 bg-[#1e201e] px-4 py-3 text-sm text-[#e9c349]">
              Sua sessão expirou. Entre novamente para ver favoritos, alertas e análises.
            </p>
          )}
          {renderView()}
        </main>
      </div>

      <nav className="md:hidden fixed bottom-0 left-0 w-full bg-[#101210]/95 backdrop-blur-xl h-16 flex items-center justify-around z-50 border-t border-[#434843]/20">
        <button
          onClick={() => goToView("dashboard")}
          className={`min-w-12 min-h-12 flex flex-col items-center justify-center gap-1 rounded-lg ${currentView === "dashboard" ? "text-[#a1d494]" : "text-[#c3c8c1] opacity-70"}`}
          aria-label="Abrir painel"
        >
          <LayoutDashboard size={18} />
          <span className="text-[10px] font-bold">Painel</span>
        </button>
        <button
          onClick={() => goToView("market-data")}
          className={`min-w-12 min-h-12 flex flex-col items-center justify-center gap-1 rounded-lg ${currentView === "market-data" ? "text-[#a1d494]" : "text-[#c3c8c1] opacity-70"}`}
          aria-label="Abrir dados de mercado"
        >
          <BarChart3 size={18} />
          <span className="text-[10px] font-bold">Mercados</span>
        </button>
        <button
          onClick={() => goToView("physical-market")}
          className={`min-w-12 min-h-12 flex flex-col items-center justify-center gap-1 rounded-lg ${currentView === "physical-market" ? "text-[#a1d494]" : "text-[#c3c8c1] opacity-70"}`}
          aria-label="Abrir mercado físico"
        >
          <Wheat size={18} />
          <span className="text-[10px] font-bold">Físico</span>
        </button>
        <button
          onClick={() => goToView("local-price")}
          className={`min-w-12 min-h-12 flex flex-col items-center justify-center gap-1 rounded-lg ${currentView === "local-price" ? "text-[#a1d494]" : "text-[#c3c8c1] opacity-70"}`}
          aria-label="Abrir termômetro do preço local"
        >
          <Thermometer size={18} />
          <span className="text-[10px] font-bold">Preço local</span>
        </button>
        <button
          onClick={() => goToView("analysis")}
          className={`min-w-12 min-h-12 flex flex-col items-center justify-center gap-1 rounded-lg ${currentView === "analysis" ? "text-[#a1d494]" : "text-[#c3c8c1] opacity-70"}`}
          aria-label="Abrir análises"
        >
          <BrainCircuit size={18} />
          <span className="text-[10px] font-bold">Análise</span>
        </button>
        <button
          onClick={() => goToView("premium")}
          className={`min-w-12 min-h-12 flex flex-col items-center justify-center gap-1 rounded-lg ${currentView === "premium" ? "text-[#a1d494]" : "text-[#c3c8c1] opacity-70"}`}
          aria-label="Abrir área premium"
        >
          <Crown size={18} />
          <span className="text-[10px] font-bold">Premium</span>
        </button>
      </nav>
    </div>
  );
}
