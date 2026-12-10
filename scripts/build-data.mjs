import { writeFile, readFile, mkdir, readdir, stat } from "node:fs/promises";

const startedAt = Date.now();
const TOKEN = process.env.PORTFOLIO_TOKEN;
if (!TOKEN) throw new Error("PORTFOLIO_TOKEN is missing");
const H = { Authorization: `Bearer ${TOKEN}`, Accept: "application/vnd.github+json" };

let apiRequests = 0;
let rateLimitRemaining = null;

async function request(path, headers = H) {
  apiRequests++;
  const r = await fetch(`https://api.github.com${path}`, { headers });
  const remainingHeader = r.headers.get("x-ratelimit-remaining");
  if (remainingHeader !== null && /^\d+$/.test(remainingHeader)) {
    rateLimitRemaining = Number(remainingHeader);
  }
  return r;
}

const api = async (p) => {
  const r = await request(p);
  if (!r.ok) throw new Error(`GitHub API request failed (${r.status})`);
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
const MAX_GRAPH_NODES = 40;
const TECH_CATEGORIES = new Set(["language", "framework", "database", "devops", "tool"]);

const aliases = JSON.parse(await readFile("content/tech-aliases.json", "utf8"));
const aliasMap = new Map(
  Object.entries(aliases).map(([alias, value]) => {
    if (!value || typeof value.name !== "string" || !value.name.trim()) {
      throw new Error(`Invalid technology alias: ${alias}`);
    }
    if (value.category && !TECH_CATEGORIES.has(value.category)) {
      throw new Error(`Invalid technology category for alias: ${alias}`);
    }
    return [alias.toLowerCase().trim().replace(/[\s_-]+/g, ""), value];
  }),
);

async function getReadme(fullName) {
  const r = await request(`/repos/${fullName}/readme`, {
    ...H, Accept: "application/vnd.github.raw+json",
  });
  return r.ok ? r.text() : "";
}

// Remove images, links, HTML, and Markdown formatting.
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

  // 1) Explicit block: <!-- portfolio: text --> (also valid for private repositories)
  const marked = md.match(/<!--\s*portfolio:\s*([\s\S]*?)-->/i);
  if (marked) return shorten(clean(marked[1]));

  // Do not extract automatically for private repositories; their README may contain confidential information.
  if (isPrivate) return "";

  // 2) First "real" paragraph (skip headings, quotes, code, tables, lists, badges, and HTML)
  const blocks = md.replace(/<!--[\s\S]*?-->/g, "").split(/\n\s*\n/);
  for (const block of blocks) {
    const t = block.trim();
    if (!t || /^(#|>|```|\||[-*+]\s|\d+\.\s|!\[|\[!\[|<)/.test(t)) continue;
    const c = clean(t);
    if (c.length > 40) return shorten(c);
  }
  return "";
}

// ---- Repository selection -------------------------------------------------

let overrides = {};
try { overrides = JSON.parse(await readFile("content/overrides.json", "utf8")); } catch {}

const META = new Set(["portfolio", "featured", "no-portfolio"]);
const all = await allRepos();
const exclusions = {
  fork: 0,
  archived: 0,
  noPortfolio: 0,
  hidden: 0,
  privateWithoutTopic: 0,
  other: 0,
};
const repos = [];

for (const r of all) {
  if (r.fork) exclusions.fork++;
  else if (r.archived) exclusions.archived++;
  else if (r.name === `${r.owner.login}.github.io`) exclusions.other++;
  else if (r.topics.includes("no-portfolio")) exclusions.noPortfolio++;
  else if (r.private && !r.topics.includes("portfolio")) exclusions.privateWithoutTopic++;
  else repos.push(r);
}

// ---- Build project data ---------------------------------------------------

const projects = [];
for (const r of repos) {
  const o = overrides[r.name] ?? {};
  if (o.hidden) {
    exclusions.hidden++;
    continue;
  }

  const langs = Object.entries(await api(`/repos/${r.full_name}/languages`))
    .sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n]) => n);

  // Order: override -> README block/paragraph -> description (public repositories only)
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

const unrecognizedTech = new Set();
const techCategories = new Map();
for (const project of projects) {
  const normalized = [];
  for (const rawTech of project.tech) {
    const tech = String(rawTech).trim();
    const alias = aliasMap.get(tech.toLowerCase().replace(/[\s_-]+/g, ""));
    if (!alias) unrecognizedTech.add(tech);
    const label = alias?.name ?? tech;
    if (!label) continue;
    if (alias?.category) techCategories.set(label, alias.category);
    if (!normalized.includes(label)) normalized.push(label);
  }
  project.tech = normalized;
}

projects.sort((a, b) => b.featured - a.featured || new Date(b.updated) - new Date(a.updated));

await mkdir("site/data", { recursive: true });
await writeFile("site/data/projects.json", JSON.stringify(projects, null, 2));

const technologyProjects = new Map();
for (const project of projects) {
  for (const label of project.tech) {
    if (!technologyProjects.has(label)) {
      technologyProjects.set(label, { projects: new Set(), category: techCategories.get(label) ?? "tool" });
    }
    technologyProjects.get(label).projects.add(project.name);
  }
}

let graphNodes = [...technologyProjects.entries()].map(([label, info]) => ({
  id: label,
  label,
  category: info.category,
  projectCount: info.projects.size,
  projects: [...info.projects],
}));
if (graphNodes.length > MAX_GRAPH_NODES) {
  graphNodes = graphNodes.filter((node) => node.projectCount > 1);
}

const includedNodeIds = new Set(graphNodes.map((node) => node.id));
const linkWeights = new Map();
for (const project of projects) {
  const technologyIds = project.tech.filter((tech) => includedNodeIds.has(tech));
  for (let i = 0; i < technologyIds.length; i++) {
    for (let j = i + 1; j < technologyIds.length; j++) {
      const pair = [technologyIds[i], technologyIds[j]].sort();
      const key = JSON.stringify(pair);
      linkWeights.set(key, (linkWeights.get(key) ?? 0) + 1);
    }
  }
}
const graphLinks = [...linkWeights.entries()]
  .map(([key, weight]) => {
    const [source, target] = JSON.parse(key);
    return { source, target, weight };
  })
  .sort((a, b) => b.weight - a.weight || a.source.localeCompare(b.source) || a.target.localeCompare(b.target));

graphNodes.sort((a, b) => a.label.localeCompare(b.label));
await writeFile(
  "site/data/tech-graph.json",
  JSON.stringify({ nodes: graphNodes, links: graphLinks }, null, 2),
);

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) return listFiles(path);
    return entry.isFile() ? [path] : [];
  }));
  return nested.flat();
}

async function siteSize() {
  const files = await listFiles("site");
  const sizes = await Promise.all(files.map(async (file) => (await stat(file)).size));
  return { files: files.length, bytes: sizes.reduce((total, size) => total + size, 0) };
}

const buildInfo = {
  builtAt: new Date(startedAt).toISOString(),
  durationSeconds: 0,
  trigger: process.env.GITHUB_EVENT_NAME || null,
  commit: {
    sha: process.env.GITHUB_SHA ? process.env.GITHUB_SHA.slice(0, 7) : null,
    url: process.env.GITHUB_SHA
      ? `https://github.com/NikPoll99/NikPoll99.github.io/commit/${process.env.GITHUB_SHA}`
      : null,
  },
  repositories: {
    read: all.length,
    included: projects.length,
    excluded: Object.values(exclusions).reduce((total, count) => total + count, 0),
    exclusions,
    privatePublished: projects.filter((project) => project.private).length,
    withoutDescription: projects.filter((project) => !project.summary).length,
  },
  api: { requests: apiRequests, rateLimitRemaining },
  site: { files: 0, bytes: 0 },
};

const buildInfoPath = "site/data/build-info.json";
for (let attempt = 0; attempt < 5; attempt++) {
  buildInfo.durationSeconds = Number(((Date.now() - startedAt) / 1000).toFixed(1));
  buildInfo.site = await siteSize();
  await writeFile(buildInfoPath, JSON.stringify(buildInfo, null, 2));
  const actualSize = await siteSize();
  if (actualSize.files === buildInfo.site.files && actualSize.bytes === buildInfo.site.bytes) break;
  if (attempt === 4) throw new Error("Could not finalize site size in build-info.json");
}

const missingDescriptions = buildInfo.repositories.withoutDescription;
console.log(`Generated ${projects.length} projects`);
console.log(`Generated technology graph: ${graphNodes.length} nodes, ${graphLinks.length} links`);
console.log(
  `Unrecognized technologies (${unrecognizedTech.size}): ${
    [...unrecognizedTech].sort((a, b) => a.localeCompare(b)).join(", ") || "none"
  }`,
);
if (missingDescriptions) console.log(`Missing descriptions: ${missingDescriptions}`);