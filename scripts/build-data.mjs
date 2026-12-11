import { writeFile, readFile, mkdir, readdir, stat, rm } from "node:fs/promises";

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
    const batch = await api(`/user/repos?affiliation=owner,collaborator&per_page=100&page=${page}`);
    out.push(...batch);
    if (batch.length < 100) return out;
  }
}

// ---- README -> summary -----------------------------------------------------

const MAX_LEN = 240;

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
const user = await api("/user");
const all = await allRepos();
const overrideFor = (repo) => {
  const override = overrides[repo.name] ?? {};
  return override.repository && override.repository.toLowerCase() !== repo.full_name.toLowerCase()
    ? {}
    : override;
};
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
  const o = overrideFor(r);
  const hasPortfolioTopic = r.topics.includes("portfolio");
  const explicitlyIncluded = o.include === true;
  const isOwner = r.owner.login.toLowerCase() === user.login.toLowerCase();

  if (r.fork && !explicitlyIncluded) exclusions.fork++;
  else if (r.archived) exclusions.archived++;
  else if (r.name === `${r.owner.login}.github.io`) exclusions.other++;
  else if (r.topics.includes("no-portfolio")) exclusions.noPortfolio++;
  else if (r.private && !hasPortfolioTopic && !explicitlyIncluded) exclusions.privateWithoutTopic++;
  else if (!isOwner && !explicitlyIncluded && !(r.private && hasPortfolioTopic)) exclusions.other++;
  else repos.push(r);
}

// ---- Build project data ---------------------------------------------------

const projects = [];
for (const r of repos) {
  const o = overrideFor(r);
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
    website: o.website ?? null,
    private: r.private,
    featured: r.topics.includes("featured"),
    stars: r.private ? 0 : r.stargazers_count,
    updated: r.pushed_at,
  });
}

let manuallyIncluded = 0;
for (const [name, o] of Object.entries(overrides)) {
  const isListed = all.some((r) =>
    r.name === name &&
    (!o.repository || o.repository.toLowerCase() === r.full_name.toLowerCase())
  );
  if (o.include !== true || isListed) continue;
  if (o.hidden) {
    exclusions.hidden++;
    continue;
  }
  if (
    typeof o.title !== "string" ||
    typeof o.summary !== "string" ||
    !Array.isArray(o.tech) ||
    o.tech.some((technology) => typeof technology !== "string")
  ) {
    throw new Error(`Manual project override "${name}" requires title, summary, and tech`);
  }

  projects.push({
    name,
    title: o.title,
    summary: o.summary,
    tech: o.tech,
    url: null,
    demo: o.demo ?? null,
    website: o.website ?? null,
    private: true,
    featured: false,
    stars: 0,
    updated: null,
  });
  manuallyIncluded++;
}

projects.sort((a, b) => b.featured - a.featured || new Date(b.updated) - new Date(a.updated));

await mkdir("site/data", { recursive: true });
await rm("site/data/tech-graph.json", { force: true });
await writeFile("site/data/projects.json", JSON.stringify(projects, null, 2));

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
    manuallyIncluded,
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
if (missingDescriptions) console.log(`Missing descriptions: ${missingDescriptions}`);