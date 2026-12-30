import { Redis } from "ioredis";
import { createHmac } from "node:crypto";

let connection;
function database() {
  if (!connection) {
    connection = new Redis(process.env.REDIS_URL, {
      connectTimeout: 2500,
      commandTimeout: 4000,
      maxRetriesPerRequest: 1,
      retryStrategy: () => null,
    });
    connection.on("error", () => console.warn("Analytics Redis unavailable"));
    connection.once("end", () => {
      connection = undefined;
    });
  }
  return connection;
}

export function periods(now, timeZone) {
  const day = new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const monday = new Date(day + "T00:00:00Z");
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return [day, monday.toISOString().slice(0, 10)];
}

// Limit writes and deduplicate completed exports atomically on standalone Redis.
const update = `
local requests=redis.call('INCR',KEYS[5])
if requests==1 then redis.call('EXPIRE',KEYS[5],60) end
if requests>tonumber(ARGV[3]) then return 0 end
if ARGV[1]=='visit' then
 for i=1,3 do redis.call('PFADD',KEYS[i],ARGV[2]) end
 redis.call('EXPIRE',KEYS[1],172800)
 redis.call('EXPIRE',KEYS[2],1209600)
elseif redis.call('SET',KEYS[6],'1','NX','EX',604800) then
 redis.call('INCR',KEYS[4])
end
return 1`;

export function endpoint(action) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const read = action === "stats";
    if (req.method !== (read ? "GET" : "POST")) return res.status(405).end();
    if (
      !process.env.REDIS_URL ||
      process.env.ANALYTICS_ENABLED === "false" ||
      process.env.VERCEL_ENV !== "production"
    )
      return res.status(204).end();
    try {
      const [day, week] = periods(
        new Date(),
        process.env.ANALYTICS_TIMEZONE || "Asia/Dhaka",
      );
      const keys = [
        "visitors:day:" + day,
        "visitors:week:" + week,
        "visitors:total",
        "renders:total",
      ].map((k) => "wayframe:" + k);
      if (!read) {
        if (
          req.headers.origin !== "https://" + req.headers.host ||
          !req.headers["content-type"]?.startsWith("application/json")
        )
          return res.status(403).end();
        const id = req.body?.id;
        if (
          typeof id !== "string" ||
          !/^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.test(
            id,
          )
        )
          return res.status(400).end();
        const ip = req.headers["x-real-ip"] || req.socket.remoteAddress;
        const bucket = createHmac("sha256", process.env.REDIS_URL)
          .update(day + ip)
          .digest("hex");
        const ok = await database().eval(
          update,
          6,
          ...keys,
          "wayframe:limit:" + action + ":" + bucket,
          "wayframe:render:" + id,
          action,
          id,
          action === "visit" ? 120 : 30,
        );
        if (!ok) return res.status(429).end();
      }
      const db = database();
      const [today, weekly, total, renders] = await Promise.all([
        db.pfcount(keys[0]),
        db.pfcount(keys[1]),
        db.pfcount(keys[2]),
        db.get(keys[3]),
      ]);
      if (read)
        res.setHeader("Cache-Control", "public, max-age=0, s-maxage=15");
      return res
        .status(200)
        .json({ today, weekly, total, renders: Number(renders) });
    } catch {
      return res.status(503).end();
    }
  };
}
