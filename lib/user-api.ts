type JsonResponse = { status: number; body: Record<string, unknown> };

type Env = {
  supabaseUrl: string;
  serviceRoleKey: string;
  mpAccessToken: string;
  appBaseUrl: string;
  premiumAmount: number;
  currency: string;
};

const env = (): Env => ({
  supabaseUrl: process.env.SUPABASE_URL || "",
  serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  mpAccessToken: process.env.MP_ACCESS_TOKEN || "",
  appBaseUrl: process.env.APP_BASE_URL || "http://localhost:3000",
  premiumAmount: Number(process.env.MP_PREMIUM_AMOUNT || "49.90"),
  currency: process.env.MP_CURRENCY || "BRL",
});

function bearer(value: unknown): string {
  const header = String(value || "");
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

async function currentUserId(authorization: unknown): Promise<string | JsonResponse> {
  const config = env();
  if (!config.supabaseUrl || !config.serviceRoleKey) {
    return { status: 500, body: { error: "SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY nao configurados." } };
  }
  const token = bearer(authorization);
  if (!token) return { status: 401, body: { error: "Token ausente." } };
  const response = await fetch(`${config.supabaseUrl}/auth/v1/user`, {
    headers: { apikey: config.serviceRoleKey, Authorization: `Bearer ${token}` },
  });
  if (!response.ok) return { status: 401, body: { error: "Token invalido." } };
  const user = await response.json();
  return user?.id || { status: 401, body: { error: "Token invalido." } };
}

function isResponse(value: string | JsonResponse): value is JsonResponse {
  return typeof value !== "string";
}

function serviceHeaders(extra: Record<string, string> = {}) {
  const { serviceRoleKey } = env();
  return { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`, ...extra };
}

type SubscriptionRow = { plan?: string; status?: string; renewal_date?: string | null };

// Sem renewal_date = concessao manual sem vencimento.
export function isPremiumActive(row: SubscriptionRow, now = new Date()): boolean {
  const today = now.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  return row.plan === "premium" && row.status === "active" && (!row.renewal_date || row.renewal_date.slice(0, 10) >= today);
}

export async function hasPremium(userId: string): Promise<boolean> {
  const { supabaseUrl } = env();
  const response = await fetch(
    `${supabaseUrl}/rest/v1/subscriptions?select=plan,status,renewal_date&user_id=eq.${userId}&plan=eq.premium&status=eq.active`,
    { headers: serviceHeaders() },
  );
  if (!response.ok) throw new Error(`Falha ao consultar assinatura (${response.status}).`);
  const rows = await response.json();
  return Array.isArray(rows) && rows.some((row) => isPremiumActive(row));
}

/** Retorna null quando o acesso e permitido; caso contrario, a resposta de erro. */
export async function denyUnlessPremium(authorization: unknown): Promise<JsonResponse | null> {
  const userId = await currentUserId(authorization);
  if (isResponse(userId)) return userId;
  if (await hasPremium(userId)) return null;
  return { status: 403, body: { error: "Recurso exclusivo do plano premium." } };
}

export async function listWatchlist(authorization: unknown): Promise<JsonResponse> {
  const userId = await currentUserId(authorization);
  if (isResponse(userId)) return userId;
  const { supabaseUrl } = env();
  const response = await fetch(`${supabaseUrl}/rest/v1/watchlists?select=asset_code&user_id=eq.${userId}&order=asset_code.asc`, { headers: serviceHeaders() });
  if (!response.ok) return { status: 500, body: { error: "Falha ao carregar watchlist." } };
  const rows = await response.json();
  return { status: 200, body: { assets: Array.isArray(rows) ? rows.map((row: { asset_code?: string }) => row.asset_code) : [] } };
}

export async function addWatchlist(authorization: unknown, body: unknown): Promise<JsonResponse> {
  const userId = await currentUserId(authorization);
  if (isResponse(userId)) return userId;
  const asset = String((body as { asset?: unknown })?.asset || "").trim().toUpperCase();
  if (!asset) return { status: 400, body: { error: "Asset obrigatorio." } };
  const { supabaseUrl } = env();
  const response = await fetch(`${supabaseUrl}/rest/v1/watchlists`, {
    method: "POST", headers: serviceHeaders({ "Content-Type": "application/json", Prefer: "resolution=merge-duplicates" }),
    body: JSON.stringify([{ user_id: userId, asset_code: asset }]),
  });
  return response.ok ? { status: 200, body: { ok: true } } : { status: 500, body: { error: "Falha ao salvar watchlist." } };
}

export async function removeWatchlist(authorization: unknown, rawAsset: unknown): Promise<JsonResponse> {
  const userId = await currentUserId(authorization);
  if (isResponse(userId)) return userId;
  const asset = String(rawAsset || "").trim().toUpperCase();
  if (!asset) return { status: 400, body: { error: "Asset obrigatorio." } };
  const { supabaseUrl } = env();
  const response = await fetch(`${supabaseUrl}/rest/v1/watchlists?user_id=eq.${userId}&asset_code=eq.${encodeURIComponent(asset)}`, { method: "DELETE", headers: serviceHeaders() });
  return response.ok ? { status: 200, body: { ok: true } } : { status: 500, body: { error: "Falha ao remover watchlist." } };
}

export async function listPriceAlerts(authorization: unknown): Promise<JsonResponse> {
  const userId = await currentUserId(authorization);
  if (isResponse(userId)) return userId;
  const { supabaseUrl } = env();
  const response = await fetch(`${supabaseUrl}/rest/v1/price_alerts?select=asset_code,target_price,direction,expires_at,created_at&user_id=eq.${userId}&order=created_at.desc&limit=100`, { headers: serviceHeaders() });
  if (!response.ok) return { status: 500, body: { error: "Falha ao carregar alertas." } };
  const rows = await response.json();
  return { status: 200, body: { alerts: Array.isArray(rows) ? rows.map((row: any) => ({ asset: row.asset_code, targetPrice: Number(row.target_price), direction: row.direction, expiresAt: row.expires_at, createdAt: row.created_at })) : [] } };
}

export async function addPriceAlert(authorization: unknown, body: any): Promise<JsonResponse> {
  const userId = await currentUserId(authorization);
  if (isResponse(userId)) return userId;
  const asset = String(body?.asset || "").trim().toUpperCase();
  const price = Number(body?.targetPrice);
  if (!asset || !Number.isFinite(price) || price <= 0 || !["above", "below"].includes(body?.direction) || !body?.expiresAt) return { status: 400, body: { error: "Payload de alerta invalido." } };
  const { supabaseUrl } = env();
  const response = await fetch(`${supabaseUrl}/rest/v1/price_alerts`, {
    method: "POST", headers: serviceHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify([{ user_id: userId, asset_code: asset, target_price: price, direction: body.direction, expires_at: body.expiresAt, active: true }]),
  });
  return response.ok ? { status: 200, body: { ok: true } } : { status: 500, body: { error: "Falha ao salvar alerta." } };
}

export async function createMercadoPagoCheckout(authorization: unknown): Promise<JsonResponse> {
  const userId = await currentUserId(authorization);
  if (isResponse(userId)) return userId;
  const config = env();
  if (!config.mpAccessToken) return { status: 500, body: { error: "MP_ACCESS_TOKEN nao configurado." } };
  const response = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST", headers: { Authorization: `Bearer ${config.mpAccessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ items: [{ title: "Plano Premium Agro Terminal", quantity: 1, currency_id: config.currency, unit_price: config.premiumAmount }], external_reference: userId, metadata: { user_id: userId, plan: "premium", source: "agro-terminal" }, back_urls: { success: `${config.appBaseUrl}/premium?status=success`, pending: `${config.appBaseUrl}/premium?status=pending`, failure: `${config.appBaseUrl}/premium?status=failure` }, auto_return: "approved" }),
  });
  if (!response.ok) return { status: 500, body: { error: "Falha ao criar checkout Mercado Pago." } };
  const payment = await response.json();
  return { status: 200, body: { init_point: payment?.init_point || "", sandbox_init_point: payment?.sandbox_init_point || "", preference_id: payment?.id || "" } };
}

export function send(res: any, result: JsonResponse) { res.status(result.status).json(result.body); }
