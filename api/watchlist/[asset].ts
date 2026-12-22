import { removeWatchlist, send } from "../../lib/user-api.js";
export default async function handler(req: any, res: any) {
  if (req.method !== "DELETE") return res.status(405).json({ error: "Method not allowed" });
  return send(res, await removeWatchlist(req.headers?.authorization, req.query?.asset));
}
