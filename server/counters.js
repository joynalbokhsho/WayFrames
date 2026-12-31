import { Redis } from "ioredis";
import { createHmac, randomUUID } from "node:crypto";
import iso from "i18n-iso-countries";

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

// Run the conversion and each visit in one Redis script. Never overwrite
// the original sketch: it is the only evidence of pre-migration visitors.
const counters = `
local action=ARGV[1]
if action~='stats' then
 local requests=redis.call('INCR',KEYS[5])
 if requests==1 then redis.call('EXPIRE',KEYS[5],60) end
 if requests>tonumber(ARGV[3]) then return false end
end

local result={}
for i=1,3 do
 local key=KEYS[i]
 local legacy=key..':legacy-hll'
 local members=key..':seen'
 local assigned=key..':assigned'
 local distribution=key..':countries'
 local value=redis.pcall('GET',key)
 if value and (type(value)~='string' or not string.match(value,'^%d+$')) then
  redis.call('PFCOUNT',key) -- validate before moving any existing value
  if redis.call('RENAMENX',key,legacy)==0 then
   return redis.error_reply('Conflicting visitor archives')
  end
  value=false
 end
 if not value and redis.call('EXISTS',legacy)==1 then
  local ttl=redis.call('PTTL',legacy)
  value=redis.call('PFCOUNT',legacy)
  redis.call('SET',key,value)
  if ttl>=0 then redis.call('PEXPIRE',key,math.max(ttl,1)) end
 end
 if action=='visit' then
  local id=ARGV[2]
  if redis.call('SISMEMBER',members,id)==0 then
   local fresh=1
   if redis.call('EXISTS',legacy)==1 then
    -- A known ID can never change the original HLL. Probe a temporary
    -- copy so new arrivals do not increase the legacy collision rate.
    local probe=legacy..':probe:'..ARGV[4]
    redis.call('PFMERGE',probe,legacy)
    fresh=redis.call('PFADD',probe,id)
    redis.call('DEL',probe)
   end
   if redis.call('SADD',members,id)==1 and fresh==1 then
    value=redis.call('INCR',key)
   end
  end
  -- Keep only aggregate country counts and a set of IDs already attributed.
  -- The legacy sketch can undercount, so never allocate more than the total.
  if ARGV[5]~='ZZ' and redis.call('SCARD',assigned)<(tonumber(value) or 0)
     and redis.call('SADD',assigned,id)==1 then
   redis.call('HINCRBY',distribution,ARGV[5],1)
  end
  if i<3 then
   local seconds=i==1 and 172800 or 1209600
   redis.call('EXPIRE',key,seconds)
   redis.call('EXPIRE',members,seconds)
   redis.call('EXPIRE',legacy,seconds)
   redis.call('EXPIRE',assigned,seconds)
   redis.call('EXPIRE',distribution,seconds)
  end
 end
 result[i]=tonumber(value) or 0
 result[i+4]=redis.call('HGETALL',distribution)
end
if action=='render' and redis.call('SET',KEYS[6],'1','NX','EX',604800) then
 redis.call('INCR',KEYS[4])
end
result[4]=tonumber(redis.call('GET',KEYS[4])) or 0
-- Only aggregate counts. Expire daily and weekly snapshots independently.
if ARGV[6] then
 local day=tonumber(ARGV[6])
 local week=tonumber(ARGV[7])
 local daily='wayframe:trend:day:'
 local weekly='wayframe:trend:week:'
 redis.call('SET',daily..day,result[1]..','..result[3]..','..result[4],'EX',777600)
 redis.call('SET',weekly..week,result[2],'EX',5443200)
 local keys={}
 for i=7,1,-1 do
  table.insert(keys,daily..(day-i))
  table.insert(keys,weekly..(week-i*7))
 end
 result[8]=redis.call('MGET',unpack(keys))
end
return result`;
// Sorted sets contain browser IDs scored by last activity. The reverse
// lookup moves a returning browser between countries in one atomic step.
const presence = `
local now=tonumber(ARGV[1])
local id=ARGV[2]
local country=ARGV[3]
local prefix='wayframe:live:'
if id~='' then
 local visitor=prefix..'visitor:'..id
 local previous=redis.call('GET',visitor)
 if previous and previous~=country then
  redis.call('ZREM',prefix..previous,id)
 end
 redis.call('SET',visitor,country,'EX',1800)
 redis.call('ZADD',prefix..country,now,id)
 redis.call('EXPIRE',prefix..country,1800)
 redis.call('SADD',KEYS[1],country)
 redis.call('EXPIRE',KEYS[1],1800)
end
local result={}
for _,code in ipairs(redis.call('SMEMBERS',KEYS[1])) do
 local key=prefix..code
 redis.call('ZREMRANGEBYSCORE',key,'-inf',now-1800000)
 local n=redis.call('ZCARD',key)
 if n==0 then redis.call('SREM',KEYS[1],code)
 else table.insert(result,code) table.insert(result,n) end
end
return result`;

export function visitorCountry(
  headers,
  provider = process.env.ANALYTICS_COUNTRY_PROVIDER,
) {
  const source = provider?.trim().toLowerCase() || "vercel";
  // Never mix providers if the selected proxy has no country for this visit.
  const country =
    source === "cloudflare"
      ? headers["cf-ipcountry"]
      : source === "vercel"
        ? headers["x-vercel-ip-country"]
        : undefined;
  return typeof country === "string" &&
    /^[A-Z]{2}$/.test(country) &&
    (iso.isValid(country) || country === "XK")
    ? country
    : "ZZ";
}

function distribution(result, total = 0) {
  const countries = {};
  for (let i = 0; i < result.length; i += 2) {
    const count = Number(result[i + 1]);
    countries[result[i]] = count;
    total -= count;
  }
  if (total > 0) countries.ZZ = total;
  return countries;
}

async function live(id = "", code = "ZZ") {
  const result = await database().eval(
    presence,
    1,
    "wayframe:live:countries",
    Date.now(),
    id,
    code,
  );
  return distribution(result);
}

export function endpoint(action) {
  return async (req, res) => {
    res.setHeader("X-Robots-Tag", "noindex");
    res.setHeader("Cache-Control", "no-store");
    const read = action === "stats" || action === "realtime";
    if (req.method !== (read ? "GET" : "POST")) return res.status(405).end();
    if (
      !process.env.REDIS_URL ||
      process.env.ANALYTICS_ENABLED === "false" ||
      process.env.VERCEL_ENV !== "production"
    )
      return res.status(204).end();
    try {
      if (action === "realtime") {
        const countries = await live();
        res.setHeader("Cache-Control", "public, max-age=0, s-maxage=15");
        return res.status(200).json({ countries });
      }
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
      let id = "",
        bucket = "";
      if (!read) {
        if (
          req.headers.origin !== "https://" + req.headers.host ||
          !req.headers["content-type"]?.startsWith("application/json")
        )
          return res.status(403).end();
        id = req.body?.id;
        if (
          typeof id !== "string" ||
          !/^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.test(
            id,
          )
        )
          return res.status(400).end();
        const ip = req.headers["x-real-ip"] || req.socket.remoteAddress;
        bucket = createHmac("sha256", process.env.REDIS_URL)
          .update(day + ip)
          .digest("hex");
      }
      const country = visitorCountry(req.headers);
      const counts = await database().eval(
        counters,
        6,
        ...keys,
        "wayframe:limit:" + action + ":" + bucket,
        "wayframe:render:" + id,
        action,
        id,
        action === "visit" ? 120 : 30,
        randomUUID(),
        country,
        Date.parse(day) / 86400000,
        Date.parse(week) / 86400000,
      );
      if (!counts) return res.status(429).end();
      const [today, weekly, total, renders, dailyRows, weeklyRows, totalRows] =
        counts;
      const countryPeriods = {
        today: distribution(dailyRows, today),
        weekly: distribution(weeklyRows, weekly),
        total: distribution(totalRows, total),
      };
      const countries =
        action === "render"
          ? undefined
          : await live(id, country).catch(() => undefined);
      res.setHeader("X-Wayframe-Counters", "integer-v1");
      if (read)
        res.setHeader("Cache-Control", "public, max-age=0, s-maxage=15");
      return res.status(200).json({
        today,
        weekly,
        total,
        renders: Number(renders),
        countries,
        countryPeriods,
        history: Array.from({ length: 7 }, (_, i) => {
          const [today, total, renders] =
            counts[7]?.[2 * i]?.split(",").map(Number) ?? [];
          const value = counts[7]?.[2 * i + 1];
          return {
            today,
            total,
            renders,
            weekly: value == null ? undefined : Number(value),
          };
        }),
      });
    } catch {
      return res.status(503).end();
    }
  };
}
