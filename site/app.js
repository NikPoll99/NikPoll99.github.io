const grid = document.getElementById("grid");
const chips = document.getElementById("chips");
let data = [], active = null;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const isSafeHttpUrl = (value) => {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

function render() {
  const list = active ? data.filter((p) => p.tech.includes(active)) : data;
  document.getElementById("project-count").textContent =
    `${String(list.length).padStart(2, "0")} ${list.length === 1 ? "project" : "projects"}`;
  if (!list.length) {
    grid.innerHTML = '<p class="empty-state">No projects use this technology yet.</p>';
    return;
  }
  grid.innerHTML = list.map((p, index) => `
    <article class="card">
      <div class="card-topline">
        <span class="card-number">${String(index + 1).padStart(2, "0")}</span>
        ${p.featured ? "<span>SELECTED</span>" : ""}
      </div>
      <h3>${esc(p.title)} ${p.private ? '<small class="lock">Private</small>' : ""}</h3>
      <p>${esc(p.summary || "")}</p>
      <ul class="tags">${(p.tech || []).map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      <div class="links">
        ${isSafeHttpUrl(p.url) ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">Source <span aria-hidden="true">↗</span></a>` : ""}
        ${isSafeHttpUrl(p.demo) ? `<a href="${esc(p.demo)}" target="_blank" rel="noopener">Live demo <span aria-hidden="true">↗</span></a>` : ""}
      </div>
    </article>`).join("");
}

function renderChips() {
  const all = [...new Set(data.flatMap((p) => p.tech))].sort();
  chips.innerHTML = ["All", ...all].map((t) =>
    `<button class="${(t === "All" ? !active : t === active) ? "on" : ""}" aria-pressed="${(t === "All" ? !active : t === active)}" data-t="${esc(t)}">${esc(t)}</button>`).join("");
}

chips.addEventListener("click", (e) => {
  const t = e.target.dataset.t; if (!t) return;
  active = t === "All" ? null : t;
  renderChips(); render();
});

fetch("data/projects.json")
  .then((r) => {
    if (!r.ok) throw new Error(`Could not load projects (${r.status})`);
    return r.json();
  })
  .then((d) => {
    if (!Array.isArray(d)) throw new Error("Project data must be an array");
    data = d;
    renderChips();
    render();
  })
  .catch((error) => {
    console.error(error);
    grid.innerHTML = '<p class="empty-state">Projects could not be loaded. Please try again later.</p>';
  });