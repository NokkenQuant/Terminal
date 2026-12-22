import { addWatchlist, listWatchlist, removeWatchlist, send } from "../../lib/user-api.js";
export default async function handler(req: any, res: any) {
  if (req.method === "GET") return send(res, await listWatchlist(req.headers?.authorization));
  if (req.method === "POST") return send(res, await addWatchlist(req.headers?.authorization, req.body));
  if (req.method === "DELETE") return send(res, await removeWatchlist(req.headers?.authorization, req.query?.asset));
  return res.status(405).json({ error: "Method not allowed" });
}
