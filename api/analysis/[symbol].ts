import { getAnalysis } from "../../lib/supabase-data.js";
import { denyUnlessPremium, send } from "../../lib/user-api.js";

export default async function handler(req: any, res: any) {
  try {
    const denied = await denyUnlessPremium(req.headers?.authorization);
    if (denied) return send(res, denied);
    const symbol = req.query.symbol as string;
    const selectedDate = req.query.date as string | undefined;
    const data = await getAnalysis(symbol, selectedDate);
    res.status(200).json(data);
  } catch (error) {
    console.error("Analysis data error:", error);
    res.status(500).json({ error: "Failed to fetch analysis data from Supabase" });
  }
}
