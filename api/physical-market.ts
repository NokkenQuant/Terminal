import { getPhysicalMarketData } from "../lib/supabase-data.js";

export default async function handler(_req: any, res: any) {
  try {
    res.status(200).json(await getPhysicalMarketData());
  } catch (error) {
    console.error("Physical market data error:", error);
    res.status(500).json({ error: "Falha ao carregar os precos da CONAB." });
  }
}
