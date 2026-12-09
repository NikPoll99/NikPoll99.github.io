import { writeFile, readFile, mkdir } from "node:fs/promises";

const TOKEN = process.env.PORTFOLIO_TOKEN;
if (!TOKEN) throw new Error("Manca PORTFOLIO_TOKEN");
const H = { Authorization: `Bearer ${TOKEN}`, Accept: "application/vnd.github+json" };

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

// ---- README -> summary -----------------------------------------------------

const MAX_LEN = 240;

async function getReadme(fullName) {
  const r = await fetch(`https://api.github.com/repos/${fullName}/readme`, {
    headers: { ...H, Accept: "application/vnd.github.raw+json" },
  });
  return r.ok ? r.text() : "";
}

// Toglie immagini, link, HTML e formattazione markdown
const clean = (md) =>
  md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const shorten = (s) =>
  s.length <= MAX_LEN ? s : s.slice(0, MAX_LEN - 1).replace(/\s\S*$/, "") + "…";

function summaryFromReadme(md, isPrivate) {
  if (!md) return "";

  // 1) Blocco esplicito: <!-- portfolio: testo -->  (valido anche per i privati)
  const marked = md.match(/<!--\s*portfolio:\s*([\s\S]*?)-->/i);
  if (marked) return shorten(clean(marked[1]));

  // Per i privati niente estrazione automatica: il README potrebbe contenere info riservate
  if (isPrivate) return "";

  // 2) Primo paragrafo "vero" (salta titoli, citazioni, codice, tabelle, liste, badge, html)
  const blocks = md.replace(/<!--[\s\S]*?-->/g, "").split(/\n\s*\n/);
  for (const block of blocks) {
    const t = block.trim();
    if (!t || /^(#|>|```|\||[-*+]\s|\d+\.\s|!\[|\[!\[|<)/.test(t)) continue;
    const c = clean(t);
    if (c.length > 40) return shorten(c);
  }
  return "";
}

// ---- Selezione repo --------------------------------------------------------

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

// ---- Costruzione dati ------------------------------------------------------

const projects = [];
for (const r of repos) {
  const o = overrides[r.name] ?? {};
  if (o.hidden) continue;

  const langs = Object.entries(await api(`/repos/${r.full_name}/languages`))
    .sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n]) => n);

  // Ordine: override -> blocco/paragrafo del README -> description (solo pubblici)
  let summary = o.summary;
  if (summary === undefined) {
    const readme = await getReadme(r.full_name);
    summary =
      summaryFromReadme(readme, r.private) ||
      (r.private ? "" : r.description ?? "");
  }

  projects.push({
    name: r.name,
    title: o.title ?? r.name.replace(/[-_]/g, " "),
    summary,
    tech: o.tech ?? [...new Set([...langs, ...r.topics.filter((t) => !META.has(t))])],
    url: r.private ? null : r.html_url,
    demo: o.demo ?? (r.private ? null : r.homepage || null),
    private: r.private,
    featured: r.topics.includes("featured"),
    stars: r.private ? 0 : r.stargazers_count,
    updated: r.pushed_at,
  });
}

projects.sort((a, b) => b.featured - a.featured || new Date(b.updated) - new Date(a.updated));

await mkdir("site/data", { recursive: true });
await writeFile("site/data/projects.json", JSON.stringify(projects, null, 2));

const senza = projects.filter((p) => !p.summary).map((p) => p.name);
console.log(`Generati ${projects.length} progetti`);
if (senza.length) console.log(`Senza descrizione: ${senza.join(", ")}`);