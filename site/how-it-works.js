const formatNumber = (value) => Number(value).toLocaleString("en-GB");
const setText = (id, value) => {
  document.getElementById(id).textContent = value;
};

function renderBuildInfo(info) {
  if (!info || !info.repositories || !info.api || !info.site) return;

  const date = new Date(info.builtAt);
  if (Number.isNaN(date.getTime())) return;

  const repos = info.repositories;
  const exclusions = repos.exclusions || {};
  const triggerNames = {
    schedule: "Scheduled",
    push: "Push",
    workflow_dispatch: "Manual run",
  };
  const size = info.site.bytes;

  setText("metric-built-at", new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Rome",
  }).format(date));
  setText("metric-duration", `${formatNumber(info.durationSeconds)} s`);
  setText("metric-repos-read", formatNumber(repos.read));
  setText("metric-included", formatNumber(repos.included));
  setText("metric-requests", formatNumber(info.api.requests));
  setText("metric-rate-limit", info.api.rateLimitRemaining == null
    ? "Unavailable"
    : formatNumber(info.api.rateLimitRemaining));
  setText("metric-trigger", triggerNames[info.trigger] || "Unavailable");
  setText("metric-site-files", formatNumber(info.site.files));
  setText("metric-site-size", `${formatNumber(size)} bytes (${(size / 1024).toLocaleString("en-GB", { maximumFractionDigits: 1 })} KiB)`);
  setText("metric-excluded", formatNumber(repos.excluded));
  setText("exclude-fork", formatNumber(exclusions.fork || 0));
  setText("exclude-archived", formatNumber(exclusions.archived || 0));
  setText("exclude-no-portfolio", formatNumber(exclusions.noPortfolio || 0));
  setText("exclude-hidden", formatNumber(exclusions.hidden || 0));
  setText("exclude-private", formatNumber(exclusions.privateWithoutTopic || 0));
  setText("exclude-other", formatNumber(exclusions.other || 0));
  setText("metric-private-published", formatNumber(repos.privatePublished));
  setText("metric-no-description", formatNumber(repos.withoutDescription));

  const commit = document.getElementById("metric-commit");
  const commitMissing = document.getElementById("metric-commit-missing");
  if (info.commit && info.commit.sha && info.commit.url) {
    commit.href = info.commit.url;
    commit.textContent = info.commit.sha;
    commit.hidden = false;
    commitMissing.hidden = true;
  }

  setText("build-summary",
    `Latest build: ${document.getElementById("metric-built-at").textContent}, ${formatNumber(info.durationSeconds)} s, ${formatNumber(repos.read)} repositories read, ${formatNumber(repos.included)} published.`);
  document.getElementById("build-stats").hidden = false;
  document.getElementById("exclusion-stats").hidden = false;
}

if (document.documentElement.dataset.buildInfo === "1") {
  const request = new XMLHttpRequest();
  request.open("GET", "data/build-info.json");
  request.addEventListener("load", () => {
    if (request.status === 404) return;
    if (request.status < 200 || request.status >= 300) {
      console.error(new Error(`Could not load build information (${request.status})`));
      return;
    }
    try {
      renderBuildInfo(JSON.parse(request.responseText));
    } catch (error) {
      console.error(error);
    }
  });
  request.addEventListener("error", () => {
    console.error(new Error("Could not load build information"));
  });
  request.send();
}
