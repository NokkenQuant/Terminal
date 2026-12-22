import React from "react";
import { BrainCircuit, Clock } from "lucide-react";
import { View } from "../types";

type PremiumProps = { isPremium: boolean; onViewChange: (view: View) => void };

const PLANNED = ["Fundamentos de oferta e demanda (CONAB)", "Basis regional", "Clima por região produtora"];

export default function Premium({ isPremium, onViewChange }: PremiumProps) {
  return (
    <div className="space-y-6 max-w-4xl">
      <header>
        <h1 className="text-3xl font-headline font-extrabold text-[#e2e3df] mb-2">Premium</h1>
        <p className="text-sm text-[#c3c8c1]">O que o plano inclui hoje e o que ainda está em desenvolvimento.</p>
      </header>

      <section className="bg-[#1e201e] rounded-xl border border-[#434843]/10 p-6">
        <h2 className="text-lg font-headline font-bold text-[#e2e3df] mb-2 flex items-center gap-2">
          <BrainCircuit size={20} className="text-[#a1d494]" /> Análise de Ativos
        </h2>
        <p className="text-sm text-[#c3c8c1] mb-4">
          Momentum, volatilidade, z-score e tendência por ativo e macro grupo, com histórico de datas. Os indicadores são
          experimentais e não constituem recomendação de investimento.
        </p>
        <button
          onClick={() => onViewChange(isPremium ? "analysis" : "pricing")}
          className="bg-[#a1d494] text-[#0a3909] text-xs font-bold rounded-lg px-4 py-2"
        >
          {isPremium ? "Abrir análise" : "Ver planos"}
        </button>
      </section>

      <section className="bg-[#1a1c1a] rounded-xl border border-[#434843]/10 p-6">
        <h2 className="text-lg font-headline font-bold text-[#e2e3df] mb-3 flex items-center gap-2">
          <Clock size={20} className="text-[#c3c8c1]" /> Em desenvolvimento
        </h2>
        <ul className="space-y-2 text-sm text-[#c3c8c1]">
          {PLANNED.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
