import React from "react";
import { LayoutDashboard, BarChart3, BrainCircuit, Crown, User, Stars, Thermometer, Wheat } from "lucide-react";
import { View } from "../types";
import { AuthSession } from "../auth";

interface SidebarProps {
  currentView: View;
  onViewChange: (view: View) => void;
  session: AuthSession | null;
}

export default function Sidebar({ currentView, onViewChange, session }: SidebarProps) {
  const isPremium = session?.plan === "premium";
  const menuItems: Array<{ id: View; label: string; icon: React.ComponentType<any>; premium?: boolean }> = [
    { id: "dashboard", label: "Painel", icon: LayoutDashboard },
    { id: "local-price", label: "Preço Local", icon: Thermometer },
    { id: "market-data", label: "Dados de Mercado", icon: BarChart3 },
    { id: "physical-market", label: "Mercado Físico", icon: Wheat },
    { id: "analysis", label: "Análise de Ativos", icon: BrainCircuit, premium: true },
    { id: "premium", label: "Premium", icon: Crown },
    { id: "portfolio", label: "Perfil", icon: User },
  ];

  return (
    <aside className="fixed left-0 top-0 flex flex-col h-full py-4 bg-[#101210]/95 backdrop-blur-xl w-64 pt-16 z-40 hidden md:flex border-r border-[#434843]/15">
      <div className="px-5 mb-8">
        <img src="/brand/duagro_logo_compacto.svg" alt="AGRI-TERMINAL" className="w-44 h-auto" />
        <p className="mt-2 text-[10px] uppercase tracking-[0.28em] text-[#c3c8c1] opacity-70">Inteligência para o agro</p>
      </div>

      <nav className="flex-1 space-y-1">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onViewChange(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={`w-full flex items-center px-6 py-3 gap-3 text-left transition-all ${
                isActive
                  ? "bg-[#1e201e] text-[#a1d494]"
                  : "text-[#e2e3df] opacity-70 hover:text-[#a1d494] hover:bg-[#292a28]"
              }`}
            >
              <Icon size={18} />
              <span className="text-sm font-medium">{item.label}</span>
              {item.premium && !isPremium && (
                <span className="ml-auto text-[9px] uppercase tracking-widest text-[#c3c8c1]">Premium</span>
              )}
            </button>
          );
        })}
      </nav>

      {!isPremium && (
        <div className="mx-4 mt-auto bg-gradient-to-br from-[#043405] to-[#1a1c1a] p-4 rounded-xl border border-[#a1d494]/15">
          <p className="flex items-center gap-2 mb-1 text-xs font-bold text-[#a1d494]">
            <Stars size={14} className="fill-current" /> Plano Premium
          </p>
          <p className="text-[11px] text-[#c3c8c1] mb-3">Inclui a Análise de Ativos.</p>
          <button
            onClick={() => onViewChange("pricing")}
            className="bg-[#a1d494] text-[#0a3909] text-[11px] font-bold py-1.5 px-3 rounded-md w-full hover:brightness-110 transition-all"
          >
            Ver planos
          </button>
        </div>
      )}
    </aside>
  );
}
