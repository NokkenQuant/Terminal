import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const localServer = readFileSync(resolve(root, "server.ts"), "utf8");

const contract = [
  { method: "GET", local: '/api/watchlist', serverless: "api/watchlist/index.ts" },
  { method: "POST", local: '/api/watchlist', serverless: "api/watchlist/index.ts" },
  { method: "DELETE", local: '/api/watchlist/:asset', serverless: "api/watchlist/[asset].ts" },
  { method: "GET", local: '/api/price-alerts', serverless: "api/price-alerts.ts" },
  { method: "POST", local: '/api/price-alerts', serverless: "api/price-alerts.ts" },
  { method: "POST", local: '/api/payments/mercadopago/checkout', serverless: "api/payments/mercadopago/checkout.ts" },
];

for (const route of contract) {
  const escapedRoute = route.local.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  assert.match(localServer, new RegExp(`app\\.${route.method.toLowerCase()}\\(\\"${escapedRoute}\\"`), `${route.method} ${route.local} is missing in Express`);
  assert.ok(existsSync(resolve(root, route.serverless)), `${route.method} ${route.local} is missing in Vercel (${route.serverless})`);
}

const shared = readFileSync(resolve(root, "lib/user-api.ts"), "utf8");
for (const name of ["listWatchlist", "addWatchlist", "removeWatchlist", "listPriceAlerts", "addPriceAlert", "createMercadoPagoCheckout"]) {
  assert.match(shared, new RegExp(`export async function ${name}`), `${name} must remain shared`);
}

console.log(`API contract passed: ${contract.length} local/serverless routes are aligned.`);
