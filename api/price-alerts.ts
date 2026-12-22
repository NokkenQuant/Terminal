import { addPriceAlert, listPriceAlerts, send } from "../lib/user-api.js";
export default async function handler(req: any, res: any) {
  if (req.method === "GET") return send(res, await listPriceAlerts(req.headers?.authorization));
  if (req.method === "POST") return send(res, await addPriceAlert(req.headers?.authorization, req.body));
  return res.status(405).json({ error: "Method not allowed" });
}
