import assert from "node:assert/strict";
import { computeLocalPrice, percentBelow, type FutureClose, type WeeklyPrice } from "../lib/local-price";

const iso = (day: number) => new Date(Date.UTC(2026, 11, 14) + day * 86_400_000).toISOString().slice(0, 10);
const prices: WeeklyPrice[] = [];
const closes: FutureClose[] = [];
const add = (uf: string, week: number, price: number) =>
  prices.push({ product_id: 4742, uf, week_start: iso(-7 * week), week_end: iso(-7 * week + 4), price_kg: price / 60, sale_unit_kg: 60 });

// Semana 0 e a atual; 60 semanas de bolsa a R$ 70 na media.
for (let week = 0; week < 60; week += 1) {
  closes.push({ asset: "MILHO_BRASIL", trade_date: iso(-7 * week), close: 69 });
  closes.push({ asset: "MILHO_BRASIL", trade_date: iso(-7 * week + 4), close: 71 });
  add("BA", week, week === 0 ? 66 : 60);
  add("MT", week, week === 0 ? 40 : 50);
  add("PR", week, 55);
  if (week < 10) add("CE", week, 70);
  if (week >= 5) add("AP", week, 72);
}
closes.push({ asset: "MILHO_BRASIL", trade_date: iso(5), close: 999 }); // sabado: fora da semana
closes.push({ asset: "MILHO_BRASIL", trade_date: iso(1), close: null });

const [corn, cattle] = computeLocalPrice(prices, closes);
const state = (uf: string) => corn.states.find((item) => item.uf === uf)!;

assert.equal(corn.latestWeek, iso(4));
assert.deepEqual([state("BA").local, state("BA").future, state("BA").base], [66, 70, -4]);
assert.deepEqual([state("BA").level, state("BA").percent, state("BA").typicalBase, state("BA").priceVsYear], ["acima", 100, -10, 10]);
assert.deepEqual([state("MT").level, state("MT").percent], ["abaixo", 0]);
assert.deepEqual([state("PR").level, state("PR").percent], ["normal", 50], "preco parado nao pode parecer bom nem ruim");
assert.equal(state("BA").comparedWeeks, 52, "a janela e de 12 meses");
assert.equal(state("CE").level, "sem-leitura", "historico curto");
assert.equal(state("AP").level, "sem-leitura", "estado sem dado recente");
assert.equal(state("AP").percent, null);
assert.deepEqual(cattle.states, []);

// Semana com um unico fechamento nao serve de referencia.
assert.deepEqual(computeLocalPrice(prices.slice(0, 1), closes.slice(0, 1))[0].states, []);
assert.equal(percentBelow(2, [1, 2, 3, 4]), 38);
console.log("Local price tests passed.");
