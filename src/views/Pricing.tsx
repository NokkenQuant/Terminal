import React from "react";
import { CheckCircle, Crown } from "lucide-react";

const PLANS = [
  {
    name: "Gratuito",
    price: "R$ 0",
    features: ["Preços e histórico de futuros agrícolas", "Mercado físico CONAB por estado", "Termômetro do Preço Local", "Favoritos no painel", "Cadastro de alertas de preço (envio em desenvolvimento)"],
  },
  {
    name: "Premium",
    price: "Valor a definir",
    premium: true,
    features: ["Tudo do plano gratuito", "Análise de Ativos por macro grupo", "Momentum, volatilidade, z-score e tendência"],
  },
];

export default function Pricing() {
  return (
    <div className="space-y-6 max-w-4xl">
      <header>
        <h1 className="text-3xl font-headline font-extrabold text-[#e2e3df] mb-2">Planos</h1>
        <p className="text-sm text-[#c3c8c1]">As assinaturas ainda não estão abertas.</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {PLANS.map((plan) => (
          <section key={plan.name} className={`bg-[#1e201e] rounded-xl border p-6 ${plan.premium ? "border-[#a1d494]/50" : "border-[#434843]/10"}`}>
            <h2 className="text-xl font-headline font-bold text-[#e2e3df] flex items-center gap-2">
              {plan.name}
              {plan.premium && <Crown size={20} className="text-[#a1d494]" />}
            </h2>
            <p className="text-2xl font-extrabold text-[#e2e3df] mt-3 mb-5">{plan.price}</p>
            <ul className="space-y-3">
              {plan.features.map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-sm text-[#c3c8c1]">
                  <CheckCircle size={16} className="text-[#a1d494] shrink-0 mt-0.5" /> {feature}
                </li>
              ))}
            </ul>
            {plan.premium && (
              <button disabled className="mt-6 w-full py-2.5 rounded-lg bg-[#292a28] text-[#c3c8c1] text-sm font-bold cursor-not-allowed">
                Em breve
              </button>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
