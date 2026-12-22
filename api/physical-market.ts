import { getLocalPriceThermometer, getPhysicalMarketData } from "../lib/supabase-data.js";

export default async function handler(req: any, res: any) {
  try {
    // Mesma funcao para as duas leituras: o plano Hobby da Vercel limita o projeto a 12.
    const localPrice = req.query?.view === "local-price";
    res.status(200).json(localPrice ? await getLocalPriceThermometer() : await getPhysicalMarketData());
  } catch (error) {
    console.error("Physical market data error:", error);
    res.status(500).json({ error: "Falha ao carregar os precos da CONAB." });
  }
}
