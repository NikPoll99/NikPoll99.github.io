const grid = document.getElementById("grid");
const technologySection = document.getElementById("technology-graph");
const technologySvg = document.getElementById("technology-svg");
const technologyButtons = document.getElementById("technology-buttons");
const clearFilterButton = document.getElementById("clear-tech-filter");
const graphSummary = document.getElementById("graph-summary");
const searchInput = document.getElementById("project-search");
const activeFilterCount = document.getElementById("active-filter-count");
let data = [], selectedTechnologies = new Set(), searchQuery = "";
let graphNodes = [], graphLinks = [];
let nodeElements = new Map(), linkElements = new Map();
let hoveredNode = null, draggedNode = null;
let dragStart = null, dragMoved = false;
let simulationFrame = 0;
const SVG_NS = "http://www.w3.org/2000/svg";
const GRAPH_WIDTH = 900, GRAPH_HEIGHT = 540, ITERATIONS = 300;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
  grid.innerHTML = list.map((p, index) => `
    <article class="card">
      <div class="card-topline">
        <span class="card-number">${String(index + 1).padStart(2, "0")}</span>
        ${p.featured ? "<span>SELECTED</span>" : ""}
      </div>
      <h3>${esc(p.title)} ${p.private ? '<small class="lock">Private</small>' : ""}</h3>
      <p>${esc(p.summary || "")}</p>
      <ul class="tags">${(p.tech || []).map((technology) => `<li>${esc(technology)}</li>`).join("")}</ul>
      <div class="links">
        ${isSafeHttpUrl(p.url) ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">Source <span aria-hidden="true">↗</span></a>` : ""}
        ${isSafeHttpUrl(p.demo) ? `<a href="${esc(p.demo)}" target="_blank" rel="noopener">Live demo <span aria-hidden="true">↗</span></a>` : ""}
      </div>
    </article>`).join("");
  updateFilterControls();
}

function setActiveTechnology(technology) {
  if (selectedTechnologies.has(technology)) selectedTechnologies.delete(technology);
  else selectedTechnologies.add(technology);
  updateTechnologyButtons();
  updateHighlights();
  render();
}

function renderTechnologyButtons() {
  technologyButtons.replaceChildren();
  const options = new Map();
  for (const project of data) {
    for (const label of Array.isArray(project.tech) ? project.tech : []) {
      if (!options.has(label)) {
        options.set(label, {
          id: label,
          label,
          category: "tool",
          projectCount: 0,
        });
      }
      options.get(label).projectCount++;
    }
  }
  for (const node of graphNodes) {
    options.set(node.id, node);
  }
  for (const node of [...options.values()].sort((a, b) => a.label.localeCompare(b.label))) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `technology-button category-${node.category}`;
    button.textContent = `${node.label} (${node.projectCount})`;
    button.dataset.technology = node.id;
    button.setAttribute("aria-pressed", String(selectedTechnologies.has(node.id)));
    button.addEventListener("click", () => setActiveTechnology(node.id));
    technologyButtons.append(button);
  }
  updateFilterControls();
  graphSummary.textContent = `${graphNodes.length} technologies · ${graphLinks.length} connections`;
}

function updateTechnologyButtons() {
  for (const button of technologyButtons.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(selectedTechnologies.has(button.dataset.technology)));
  }
}

function updateFilterControls() {
  const activeCount = selectedTechnologies.size + (searchQuery.trim() ? 1 : 0);
  activeFilterCount.textContent = activeCount ? `· ${activeCount} active` : "";
  clearFilterButton.disabled = activeCount === 0;
}

function svgElement(name, attributes = {}) {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

function renderGraph() {
  technologySvg.querySelectorAll(".graph-content").forEach((element) => element.remove());
  nodeElements.clear();
  linkElements.clear();

  const linksGroup = svgElement("g", { class: "graph-content graph-links" });
  const nodesGroup = svgElement("g", { class: "graph-content graph-nodes" });
  technologySvg.append(linksGroup, nodesGroup);

  for (const link of graphLinks) {
    const line = svgElement("line", {
      class: "graph-link",
      "data-source": link.source,
      "data-target": link.target,
      "stroke-width": String(1 + link.weight * 1.15),
    });
    linksGroup.append(line);
    linkElements.set(`${link.source}\u0000${link.target}`, line);
  }

  const centerX = GRAPH_WIDTH / 2, centerY = GRAPH_HEIGHT / 2;
  graphNodes.forEach((node, index) => {
    const angle = index * Math.PI * (3 - Math.sqrt(5));
    const distance = 30 + 18 * Math.sqrt(index);
    node.x = centerX + Math.cos(angle) * distance;
    node.y = centerY + Math.sin(angle) * distance;
    node.vx = 0;
    node.vy = 0;
    node.radius = Math.min(10 + Math.sqrt(node.projectCount) * 4, 25);

    const group = svgElement("g", {
      class: `graph-node category-${node.category}`,
      "data-id": node.id,
    });
    const circle = svgElement("circle", { r: String(node.radius) });
    const label = svgElement("text", { y: String(node.radius + 16) });
    label.textContent = node.label;
    group.append(circle, label);
    nodesGroup.append(group);
    nodeElements.set(node.id, group);
  });

  updateGraphPositions();
  updateHighlights();
  if (reducedMotion) {
    for (let i = 0; i < ITERATIONS; i++) simulateStep();
    updateGraphPositions();
  } else {
    cancelAnimationFrame(simulationFrame);
    let iteration = 0;
    const animate = () => {
      simulateStep();
      updateGraphPositions();
      iteration++;
      if (iteration < ITERATIONS) simulationFrame = requestAnimationFrame(animate);
    };
    simulationFrame = requestAnimationFrame(animate);
  }
}

function simulateStep() {
  const centerX = GRAPH_WIDTH / 2, centerY = GRAPH_HEIGHT / 2;
  const forces = new Map(graphNodes.map((node) => [node.id, { x: 0, y: 0 }]));

  for (let i = 0; i < graphNodes.length; i++) {
    const node = graphNodes[i];
    for (let j = i + 1; j < graphNodes.length; j++) {
      const other = graphNodes[j];
      let dx = node.x - other.x, dy = node.y - other.y;
      const distanceSquared = Math.max(dx * dx + dy * dy, 25);
      const distance = Math.sqrt(distanceSquared);
      const strength = 1700 / distanceSquared;
      dx = dx / distance * strength;
      dy = dy / distance * strength;
      forces.get(node.id).x += dx;
      forces.get(node.id).y += dy;
      forces.get(other.id).x -= dx;
      forces.get(other.id).y -= dy;
    }
  }

  for (const link of graphLinks) {
    const source = graphNodes.find((node) => node.id === link.source);
    const target = graphNodes.find((node) => node.id === link.target);
    if (!source || !target) continue;
    const dx = target.x - source.x, dy = target.y - source.y;
    const distance = Math.max(Math.hypot(dx, dy), 1);
    const strength = (distance - 105) * 0.012 * Math.min(link.weight, 4);
    const fx = dx / distance * strength, fy = dy / distance * strength;
    forces.get(source.id).x += fx;
    forces.get(source.id).y += fy;
    forces.get(target.id).x -= fx;
    forces.get(target.id).y -= fy;
  }

  for (const node of graphNodes) {
    if (node === draggedNode || node.fixed) continue;
    const force = forces.get(node.id);
    node.vx = (node.vx + force.x + (centerX - node.x) * 0.002) * 0.82;
    node.vy = (node.vy + force.y + (centerY - node.y) * 0.002) * 0.82;
    node.x = Math.max(node.radius + 12, Math.min(GRAPH_WIDTH - node.radius - 12, node.x + node.vx));
    node.y = Math.max(node.radius + 24, Math.min(GRAPH_HEIGHT - node.radius - 12, node.y + node.vy));
  }
}

function updateGraphPositions() {
  for (const node of graphNodes) {
    const group = nodeElements.get(node.id);
    if (group) group.setAttribute("transform", `translate(${node.x.toFixed(1)} ${node.y.toFixed(1)})`);
  }
  for (const link of graphLinks) {
    const line = linkElements.get(`${link.source}\u0000${link.target}`);
    const source = graphNodes.find((node) => node.id === link.source);
    const target = graphNodes.find((node) => node.id === link.target);
    if (!line || !source || !target) continue;
    line.setAttribute("x1", source.x.toFixed(1));
    line.setAttribute("y1", source.y.toFixed(1));
    line.setAttribute("x2", target.x.toFixed(1));
    line.setAttribute("y2", target.y.toFixed(1));
  }
}

function updateHighlights() {
  const connected = new Set();
  if (hoveredNode) {
    connected.add(hoveredNode);
    for (const link of graphLinks) {
      if (link.source === hoveredNode) connected.add(link.target);
      if (link.target === hoveredNode) connected.add(link.source);
    }
  }
  for (const [id, element] of nodeElements) {
    element.classList.toggle("is-highlighted", !hoveredNode || connected.has(id));
    element.classList.toggle("is-active", id === hoveredNode);
    element.classList.toggle("is-selected", selectedTechnologies.has(id));
  }
  for (const link of graphLinks) {
    const element = linkElements.get(`${link.source}\u0000${link.target}`);
    element?.classList.toggle("is-highlighted", !hoveredNode || link.source === hoveredNode || link.target === hoveredNode);
  }
}

function pointerPosition(event) {
  const point = technologySvg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const transformed = point.matrixTransform(technologySvg.getScreenCTM().inverse());
  return { x: transformed.x, y: transformed.y };
}

technologySvg.addEventListener("pointerdown", (event) => {
  const group = event.target.closest(".graph-node");
  if (!group) return;
  draggedNode = graphNodes.find((node) => node.id === group.dataset.id) ?? null;
  if (!draggedNode) return;
  dragStart = pointerPosition(event);
  dragMoved = false;
  technologySvg.setPointerCapture(event.pointerId);
  event.preventDefault();
});

technologySvg.addEventListener("pointermove", (event) => {
  if (!draggedNode) return;
  const position = pointerPosition(event);
  if (Math.hypot(position.x - dragStart.x, position.y - dragStart.y) > 3) dragMoved = true;
  draggedNode.x = Math.max(draggedNode.radius, Math.min(GRAPH_WIDTH - draggedNode.radius, position.x));
  draggedNode.y = Math.max(draggedNode.radius, Math.min(GRAPH_HEIGHT - draggedNode.radius, position.y));
  draggedNode.vx = draggedNode.vy = 0;
  updateGraphPositions();
});

function endDrag(event) {
  if (event.type === "pointerup" && draggedNode && !dragMoved) {
    setActiveTechnology(draggedNode.id);
  }
  if (event.type === "pointerup" && draggedNode && dragMoved) draggedNode.fixed = true;
  draggedNode = null;
  dragStart = null;
}
technologySvg.addEventListener("pointerup", endDrag);
technologySvg.addEventListener("pointercancel", endDrag);

technologySvg.addEventListener("pointerover", (event) => {
  const group = event.target.closest(".graph-node");
  if (group) {
    hoveredNode = group.dataset.id;
    updateHighlights();
  }
});
technologySvg.addEventListener("pointerout", (event) => {
  const group = event.target.closest(".graph-node");
  if (group && !group.contains(event.relatedTarget)) {
    hoveredNode = null;
    updateHighlights();
  }
});

clearFilterButton.addEventListener("click", () => {
  selectedTechnologies.clear();
  searchQuery = "";
  searchInput.value = "";
  updateTechnologyButtons();
  updateHighlights();
  render();
});

searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value;
  render();
});

fetch("data/projects.json")
  .then((r) => {
    if (!r.ok) throw new Error(`Could not load projects (${r.status})`);
    return r.json();
  })
  .then((d) => {
    if (!Array.isArray(d)) throw new Error("Project data must be an array");
    data = d;
    renderTechnologyButtons();
    render();
  })
  .catch((error) => {
    console.error(error);
    grid.innerHTML = '<p class="empty-state">Projects could not be loaded. Please try again later.</p>';
  });

fetch("data/tech-graph.json")
  .then((response) => response.ok ? response.json() : null)
  .then((graph) => {
    if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.links)) return;
    graphNodes = graph.nodes.filter((node) =>
      typeof node.id === "string" &&
      typeof node.label === "string" &&
      Number.isFinite(node.projectCount) &&
      Array.isArray(node.projects));
    graphLinks = graph.links.filter((link) =>
      typeof link.source === "string" &&
      typeof link.target === "string" &&
      Number.isFinite(link.weight));
    if (!graphNodes.length) return;
    document.body.classList.add("has-tech-graph");
    technologySection.hidden = false;
    renderTechnologyButtons();
    renderGraph();
  })
  .catch(() => {
    technologySection.hidden = true;
  });