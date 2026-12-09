import { writeFile, readFile, mkdir } from "node:fs/promises";

const TOKEN = process.env.PORTFOLIO_TOKEN;
if (!TOKEN) throw new Error("Manca PORTFOLIO_TOKEN");
const H = { Authorization: `Bearer ${TOKEN}`, Accept: "application/vnd.github+json" };

const safeHttpUrl = (value) => {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
};

const api = async (p) => {
  const r = await fetch(`https://api.github.com${p}`, { headers: H });
  if (!r.ok) throw new Error(`${p} -> ${r.status}`);
  return r.json();
};

async function allRepos() {
  const out = [];
  for (let page = 1; ; page++) {
    const batch = await api(`/user/repos?affiliation=owner&per_page=100&page=${page}`);
    out.push(...batch);
    if (batch.length < 100) return out;
  }
}

let overrides = {};
try { overrides = JSON.parse(await readFile("content/overrides.json", "utf8")); } catch {}

const META = new Set(["portfolio", "featured", "no-portfolio"]);
const repos = (await allRepos()).filter(
  (r) =>
    !r.fork && !r.archived &&
    r.name !== `${r.owner.login}.github.io` &&
    !r.topics.includes("no-portfolio") &&
    (!r.private || r.topics.includes("portfolio"))
);

const projects = [];
for (const r of repos) {
  const o = overrides[r.name] ?? {};
  if (o.hidden) continue;
  const langs = Object.entries(await api(`/repos/${r.full_name}/languages`))
    .sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n]) => n);

  projects.push({
    name: r.name,
    title: o.title ?? r.name.replace(/[-_]/g, " "),
    // per i privati usa solo l'override: la description potrebbe contenere info riservate
    summary: o.summary ?? (r.private ? "" : r.description ?? ""),
    tech: o.tech ?? [...new Set([...langs, ...r.topics.filter((t) => !META.has(t))])],
    url: r.private ? null : r.html_url,
    demo: safeHttpUrl(o.demo ?? (r.private ? null : r.homepage || null)),
    private: r.private,
    featured: r.topics.includes("featured"),
    stars: r.private ? 0 : r.stargazers_count,
    updated: r.pushed_at,
  });
}

projects.sort((a, b) => b.featured - a.featured || new Date(b.updated) - new Date(a.updated));

await mkdir("site/data", { recursive: true });
await writeFile("site/data/projects.json", JSON.stringify(projects, null, 2));
console.log(`Generati ${projects.length} progetti`);