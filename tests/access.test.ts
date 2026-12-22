import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import analysis from "../api/analysis";
import assetAnalysis from "../api/analysis/[symbol]";
import login from "../api/auth/login";
import register from "../api/auth/register";
import watchlist from "../api/watchlist/index";
import physicalHistory from "../api/physical-market/history";
import { isPremiumActive } from "../lib/user-api";
import { daysSince, formatIsoDate } from "../src/dates";

Object.assign(process.env, { SUPABASE_URL: "http://fake", SUPABASE_SERVICE_ROLE_KEY: "service", SUPABASE_ANON_KEY: "anon" });

let subscriptions: unknown[] = [];
let subscriptionsOk = true;
let signup: unknown = {};
let writes: Array<{ url: string; body: any }> = [];
const reply = (body: unknown, ok = true, status = ok ? 200 : 500) => ({ ok, status, json: async () => body, text: async () => JSON.stringify(body) });

globalThis.fetch = (async (input: string, init: any = {}) => {
  const url = String(input);
  if (url.includes("/rest/v1/") && init.method === "POST") writes.push({ url, body: JSON.parse(init.body) });
  if (url.includes("/auth/v1/signup")) return reply(signup);
  if (url.includes("/auth/v1/token")) return reply({ access_token: "ok", user: { id: "u1", user_metadata: { username: "maria" } } });
  if (url.includes("/auth/v1/user")) return init.headers.Authorization === "Bearer ok" ? reply({ id: "u1" }) : reply({}, false, 401);
  if (url.includes("/subscriptions")) return reply(subscriptions, subscriptionsOk);
  return reply([]);
}) as any;

async function call(handler: any, req: any) {
  const result = { status: 200, body: undefined as any };
  const res = { status(code: number) { result.status = code; return res; }, json(body: any) { result.body = body; } };
  await handler({ method: "GET", headers: {}, query: {}, ...req }, res);
  return result;
}
const signedIn = { headers: { authorization: "Bearer ok" } };
const premium = (renewal_date: string | null) => ({ plan: "premium", status: "active", renewal_date });

// Premium: vencimento
const now = new Date("2026-12-22T12:00:00Z");
assert.equal(isPremiumActive(premium("2026-12-22"), now), true, "vale ate o fim do dia do vencimento");
assert.equal(isPremiumActive(premium("2026-12-21"), now), false);
assert.equal(isPremiumActive(premium(null), now), true);
assert.equal(isPremiumActive({ ...premium(null), status: "canceled" }, now), false);

// Premium: rotas de analise
for (const handler of [analysis, assetAnalysis]) {
  subscriptions = [];
  assert.equal((await call(handler, {})).status, 401);
  assert.equal((await call(handler, { headers: { authorization: "Bearer falso" } })).status, 401);
  assert.equal((await call(handler, signedIn)).status, 403);
  subscriptions = [premium("2020-01-01")];
  assert.equal((await call(handler, signedIn)).status, 403, "assinatura vencida nao libera");
  subscriptions = [premium("2999-01-01")];
  assert.equal((await call(handler, { ...signedIn, query: { symbol: "SOJA_EUA" } })).status, 200);
  subscriptionsOk = false;
  const errors = console.error; console.error = () => {};
  assert.equal((await call(handler, signedIn)).status, 500, "falha na consulta nao libera acesso");
  console.error = errors; subscriptionsOk = true;
}

// Login nao altera o perfil
writes = [];
const session = await call(login, { method: "POST", body: { username: "maria@x.com", password: "segredo" } });
assert.equal(session.body.user.plan, "premium");
assert.deepEqual(writes, []);

// Cadastro salva os dados informados quando ha confirmacao por e-mail (usuario na raiz)
const form = { username: "maria", password: "segredo", fullName: "Maria Teste", email: "maria@x.com", age: 42, sex: "Feminino", phone: "(65) 99999-9999", state: "MT", city: "Sinop" };
signup = { id: "u2", identities: [{}] };
await call(register, { method: "POST", body: form });
const profile = writes.find((write) => write.url.includes("/profiles"))?.body[0];
assert.deepEqual([profile.id, profile.age, profile.sex, profile.city], ["u2", 42, "Feminino", "Sinop"]);
writes = []; signup = { id: "ficticio", identities: [] };
assert.equal((await call(register, { method: "POST", body: form })).status, 200);
assert.deepEqual(writes, [], "e-mail ja existente nao grava perfil");

// Favoritos: a remocao usa a mesma funcao da listagem e afeta so o ativo do proprio usuario
const mockFetch = globalThis.fetch;
let deleted = "";
globalThis.fetch = (async (input: string, init: any = {}) => {
  if (init.method === "DELETE") deleted = String(input);
  return mockFetch(input, init);
}) as any;
assert.equal((await call(watchlist, { method: "DELETE", query: { asset: "SOJA_EUA" } })).status, 401);
assert.equal(deleted, "");
assert.equal((await call(watchlist, { ...signedIn, method: "DELETE", query: { asset: "SOJA_EUA" } })).status, 200);
assert.ok(deleted.includes("user_id=eq.u1") && deleted.includes("asset_code=eq.SOJA_EUA"), deleted);
globalThis.fetch = mockFetch;

// Historico da CONAB: parametros invalidos nao chegam ao banco
assert.equal((await call(physicalHistory, { query: { productId: "4744", uf: "mt" } })).status, 200);
for (const query of [{}, { productId: "x", uf: "MT" }, { productId: "4744", uf: "MT&select=*" }]) {
  assert.equal((await call(physicalHistory, { query })).status, 400);
}

// Datas
assert.equal(formatIsoDate("2026-12-21"), "21/12/2026");
assert.equal(formatIsoDate(null), "-");
assert.equal(daysSince("2026-10-29", new Date(2026, 11, 22)), 54);

// Vercel (ESM) exige extensao .js em imports relativos
const root = resolve(import.meta.dirname, "..");
for (const dir of ["api", "lib"]) {
  for (const file of readdirSync(resolve(root, dir), { recursive: true }) as string[]) {
    if (!file.endsWith(".ts")) continue;
    for (const [, path] of readFileSync(resolve(root, dir, file), "utf8").matchAll(/from "(\.[^"]+)"/g)) {
      assert.ok(path.endsWith(".js"), `${dir}/${file}: import sem .js (${path})`);
    }
  }
}
console.log("Access tests passed.");
