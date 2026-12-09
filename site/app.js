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
  grid.innerHTML = list.map((p) => `
    <article class="card ${p.featured ? "featured" : ""}">
      <h2>${esc(p.title)} ${p.private ? '<small class="lock">Private</small>' : ""}</h2>
      <p>${esc(p.summary || "")}</p>
      <ul class="tags">${p.tech.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      <div class="links">
        ${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">Code</a>` : ""}
        ${isSafeHttpUrl(p.demo) ? `<a href="${esc(p.demo)}" target="_blank" rel="noopener">Demo</a>` : ""}
      </div>
    </article>`).join("");
}

function renderChips() {
  const all = [...new Set(data.flatMap((p) => p.tech))].sort();
  chips.innerHTML = ["All", ...all].map((t) =>
    `<button class="${(t === "All" ? !active : t === active) ? "on" : ""}" data-t="${esc(t)}">${esc(t)}</button>`).join("");
}

chips.addEventListener("click", (e) => {
  const t = e.target.dataset.t; if (!t) return;
  active = t === "All" ? null : t;
  renderChips(); render();
});

fetch("data/projects.json").then((r) => r.json()).then((d) => { data = d; renderChips(); render(); });