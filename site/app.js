const grid = document.getElementById("grid");
const technologyButtons = document.getElementById("technology-buttons");
const clearFilterButton = document.getElementById("clear-tech-filter");
const searchInput = document.getElementById("project-search");
const activeFilterCount = document.getElementById("active-filter-count");
const toggleTechnologyListButton = document.getElementById("toggle-tech-list");
const INITIAL_VISIBLE_TECHNOLOGIES = 6;
let data = [];
let selectedTechnologies = new Set();
let searchQuery = "";
let allTechnologiesVisible = false;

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
  const query = searchQuery.trim().toLowerCase();
  const list = data.filter((project) => {
    const technologies = Array.isArray(project.tech) ? project.tech : [];
    const matchesTechnology =
      selectedTechnologies.size === 0 ||
      technologies.some((technology) => selectedTechnologies.has(technology));
    const searchable = [project.name, project.title, project.summary, ...technologies]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return matchesTechnology && (!query || searchable.includes(query));
  });

  document.getElementById("project-count").textContent =
    `${String(list.length).padStart(2, "0")} ${list.length === 1 ? "project" : "projects"}`;
  if (!list.length) {
    grid.innerHTML = '<p class="empty-state">No projects match these filters.</p>';
    updateFilterControls();
    return;
  }

  grid.innerHTML = list.map((project, index) => `
    <article class="card${project.featured ? " featured" : ""}">
      <div class="card-topline">
        <span class="card-number">${String(index + 1).padStart(2, "0")}</span>
        ${project.featured ? '<svg class="featured-pin" viewBox="0 0 24 24" role="img" aria-label="Pinned project" title="Pinned project"><path d="M7 2h10v3H7V2Zm1 4h8l-1.5 5.5V15l2 2v1H7.5v-1l2-2v-3.5L7.5 6H8Zm3.5 12h1v4h-1v-4Z"/></svg>' : ""}
      </div>
      <h3>${esc(project.title)} ${project.private ? '<small class="lock">Private</small>' : ""}</h3>
      <p>${esc(project.summary || "")}</p>
      <ul class="tags">${(project.tech || []).map((technology) => `<li>${esc(technology)}</li>`).join("")}</ul>
      <div class="links">
        ${isSafeHttpUrl(project.url) ? `<a href="${esc(project.url)}" target="_blank" rel="noopener">Source <span aria-hidden="true">↗</span></a>` : ""}
        ${isSafeHttpUrl(project.demo) ? `<a href="${esc(project.demo)}" target="_blank" rel="noopener">Live demo <span aria-hidden="true">↗</span></a>` : ""}
        ${isSafeHttpUrl(project.website) ? `<a href="${esc(project.website)}" target="_blank" rel="noopener">Website <span aria-hidden="true">↗</span></a>` : ""}
      </div>
    </article>`).join("");
  updateFilterControls();
}

function renderTechnologyButtons() {
  const counts = new Map();
  for (const project of data) {
    const technologies = Array.isArray(project.tech) ? project.tech : [];
    for (const technology of technologies) {
      counts.set(technology, (counts.get(technology) || 0) + 1);
    }
  }

  technologyButtons.replaceChildren();
  const sortedTechnologies = [...counts].sort(([technologyA, countA], [technologyB, countB]) =>
    countB - countA || technologyA.localeCompare(technologyB));
  for (const [technology, count] of sortedTechnologies) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "technology-button";
    button.textContent = `${technology} (${count})`;
    button.dataset.technology = technology;
    button.setAttribute("aria-pressed", String(selectedTechnologies.has(technology)));
    button.addEventListener("click", () => toggleTechnology(technology));
    technologyButtons.append(button);
  }
  updateTechnologyVisibility();
}

function updateTechnologyButtons() {
  for (const button of technologyButtons.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(selectedTechnologies.has(button.dataset.technology)));
  }
  updateTechnologyVisibility();
}

function updateTechnologyVisibility() {
  const buttons = [...technologyButtons.querySelectorAll("button")];
  for (const [index, button] of buttons.entries()) {
    button.hidden = !allTechnologiesVisible &&
      index >= INITIAL_VISIBLE_TECHNOLOGIES &&
      !selectedTechnologies.has(button.dataset.technology);
  }
  toggleTechnologyListButton.hidden = buttons.length <= INITIAL_VISIBLE_TECHNOLOGIES;
  toggleTechnologyListButton.textContent = allTechnologiesVisible ? "Show less" : "Show more";
  toggleTechnologyListButton.setAttribute("aria-expanded", String(allTechnologiesVisible));
}

function updateFilterControls() {
  const activeCount = selectedTechnologies.size + (searchQuery.trim() ? 1 : 0);
  activeFilterCount.textContent = activeCount ? `· ${activeCount} active` : "";
  clearFilterButton.disabled = activeCount === 0;
}

function toggleTechnology(technology) {
  if (selectedTechnologies.has(technology)) selectedTechnologies.delete(technology);
  else selectedTechnologies.add(technology);
  updateTechnologyButtons();
  render();
}

clearFilterButton.addEventListener("click", () => {
  selectedTechnologies.clear();
  searchQuery = "";
  searchInput.value = "";
  updateTechnologyButtons();
  render();
});

searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value;
  render();
});

toggleTechnologyListButton.addEventListener("click", () => {
  allTechnologiesVisible = !allTechnologiesVisible;
  updateTechnologyVisibility();
});

fetch("data/projects.json")
  .then((response) => {
    if (!response.ok) throw new Error(`Could not load projects (${response.status})`);
    return response.json();
  })
  .then((projects) => {
    if (!Array.isArray(projects)) throw new Error("Project data must be an array");
    data = projects;
    renderTechnologyButtons();
    render();
  })
  .catch((error) => {
    console.error(error);
    grid.innerHTML = '<p class="empty-state">Projects could not be loaded. Please try again later.</p>';
  });
