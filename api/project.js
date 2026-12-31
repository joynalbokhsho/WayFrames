// Cache public project metadata without sending visitor requests to GitHub.
export default async function project(req, res) {
  if (req.method !== "GET") return res.status(405).end();
  const get = async (path) => {
    const response = await fetch(
      "https://api.github.com/repos/joynalbokhsho/WayFrames" + path,
      { signal: AbortSignal.timeout(4000) },
    );
    return response.ok ? response.json() : {};
  };
  const [repo, release] = await Promise.all([
    get("").catch(() => ({})),
    get("/releases/latest").catch(() => ({})),
  ]);
  res.setHeader(
    "Cache-Control",
    "public, max-age=600, s-maxage=21600, stale-while-revalidate=86400",
  );
  res.json({ stars: repo.stargazers_count, version: release.tag_name });
}
