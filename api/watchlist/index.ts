import { addWatchlist, listWatchlist, send } from "../../lib/user-api.js";
export default async function handler(req: any, res: any) {
  if (req.method === "GET") return send(res, await listWatchlist(req.headers?.authorization));
  if (req.method === "POST") return send(res, await addWatchlist(req.headers?.authorization, req.body));
  return res.status(405).json({ error: "Method not allowed" });
}
