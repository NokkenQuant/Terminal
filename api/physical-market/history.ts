import { getPhysicalMarketHistory } from "../../lib/supabase-data.js";

export default async function handler(req: any, res: any) {
  try {
    const productId = Number(req.query.productId);
    const uf = String(req.query.uf || "").toUpperCase();
    if (!Number.isInteger(productId) || productId <= 0 || !/^[A-Z]{2}$/.test(uf)) {
      res.status(400).json({ error: "productId e uf sao obrigatorios." });
      return;
    }
    res.status(200).json(await getPhysicalMarketHistory(productId, uf));
  } catch (error) {
    console.error("Physical market history error:", error);
    res.status(500).json({ error: "Falha ao carregar o historico da CONAB." });
  }
}
