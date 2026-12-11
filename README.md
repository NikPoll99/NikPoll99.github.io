# Personal portfolio

A static portfolio website hosted on **GitHub Pages**. It showcases my GitHub projects and their technologies, and updates automatically through **GitHub Actions**.

Website: `https://nikpoll99.github.io`

---

## How it works

```
GitHub Actions (daily, on every push, or manually)
└─ scripts/build-data.mjs reads the GitHub API using a secret token
   └─ generates site/data/projects.json and site/data/build-info.json
      └─ scripts/prepare-pages.mjs stages the site for deployment
         └─ deploys to GitHub Pages
            └─ the static website reads projects.json and displays the cards
```

The token is never included in the website: it stays in the Actions secrets. The browser reads the generated `projects.json` and `build-info.json` files.

The [How it works](https://nikpoll99.github.io/how-it-works.html) page shows aggregate counts, API request and rate-limit data, commit/build metadata, and the measured size of published files. Its build summary does not contain repository names, tokens, or private repository details.

## Repository structure

```
.
├── .github/workflows/deploy.yml   # build and deploy (daily schedule)
├── scripts/build-data.mjs         # generates site/data/projects.json and build-info.json
├── scripts/prepare-pages.mjs      # stages the generated site for Pages
├── content/overrides.json         # manual corrections and text
├── site/                          # static website source
│   ├── index.html
│   ├── how-it-works.html          # architecture and latest build metrics
│   ├── style.css
│   ├── app.js
│   └── data/
│       ├── projects.json          # generated; do not edit manually
│       └── build-info.json        # aggregate build metrics; generated
└── README.md
```

Only files from `site/` are published; Actions stages a copy in `site-publish/` and enables the build-data request there. This README, the scripts, and `content/` are not served by the website.

---

## Project visibility

Project visibility is controlled using **topics** on GitHub repositories.

| Goal | Topic to add |
|---|---|
| Show a **private** repository (without a code link) | `portfolio` |
| **Feature** a project (show it first with a colored border) | `featured` |
| **Exclude** a public repository | `no-portfolio` |
| Show a **fork** | Set `"include": true` in `content/overrides.json` |

Default rules:

* Public repositories are included automatically.
* Forks are excluded by default; a fork can be explicitly included with `"include": true`. Archived repositories are always excluded.
* The `NikPoll99.github.io` repository is excluded.
* Private repositories appear when they have the `portfolio` topic, or when `include: true` is set in `content/overrides.json`; they have no code link.
* Repositories owned by someone else are not included automatically. Add an override with `include: true` to feature one; if the build token cannot list it, the title, summary, and technologies in the override are used to create its card manually.
* Technologies are derived from the repository's languages (the top four by code volume) and its other topics (e.g. `react`, `docker`). The `portfolio`, `featured`, and `no-portfolio` topics are not shown as technologies.
* `tech` in `content/overrides.json` replaces detected languages and topics.
* Expand **Filter projects** to search project names, descriptions, and technologies or select multiple technologies. Selected technologies use OR logic; text search narrows those results.

### Add or remove a topic

**On GitHub:** open the repository page → gear icon ⚙️ next to *About* → *Topics* field → enter the topic and press Enter → *Save changes*.

**From the terminal (GitHub CLI):**

```bash
# Show a private repository
gh repo edit NikPoll99/repository-name --add-topic portfolio

# Feature a project
gh repo edit NikPoll99/repository-name --add-topic featured

# Exclude a public repository
gh repo edit NikPoll99/repository-name --add-topic no-portfolio

# Remove a topic
gh repo edit NikPoll99/repository-name --remove-topic no-portfolio

# List repositories and their topics
gh repo list NikPoll99 --limit 100 --json name,visibility,repositoryTopics
```

Topics must be lowercase, contain no spaces (use hyphens), and be no longer than 50 characters. Topics on public repositories are visible to everyone.

### Force an update

After changing a topic, the website will not update immediately. You can:

```bash
gh workflow run deploy.yml
```

Or go to **Actions → Build & Deploy portfolio → Run workflow** on GitHub. Otherwise, wait for the daily run (06:00 UTC).

---

## Customize individual projects (`content/overrides.json`)

Correct or enrich a project without changing its original repository:

```json
{
  "repository-name": {
    "title": "A more descriptive title",
    "summary": "A concise description of what the project does and why it is interesting.",
    "tech": ["Python", "FastAPI", "Docker"],
    "include": true,
    "demo": "https://example.com",
    "hidden": false
  }
}
```

| Field | Effect |
|---|---|
| `title` | Replaces the repository name as the title |
| `summary` | Description shown on the card (takes precedence over all other sources) |
| `tech` | Replaces the automatically detected technologies |
| `include` | Set to `true` to opt in a fork or a repository not discovered by the build token. For a repository the token cannot list, provide `title`, `summary`, and `tech` to add it manually as a private project without a code link |
| `repository` | Optional full `owner/repo` name to apply the override only to that repository when names collide |
| `demo` | Link to an online demo |
| `hidden` | Set to `true` to hide the project |

For private repositories, the GitHub `description` is never published. The displayed text comes only from `summary` or the `<!-- portfolio: ... -->` block in the README (see below).

---

## Project descriptions

Each card displays a short description (`summary`). The script uses the first available source in this order:

| Priority | Source | Public repositories | Private repositories |
|---|---|---|---|
| 1 | `summary` in `content/overrides.json` | Yes | Yes |
| 2 | `<!-- portfolio: ... -->` block in the project README | Yes | Yes |
| 3 | First README paragraph (excluding headings, badges, images, and links) | Yes | **Never** |
| 4 | Repository description on GitHub | Yes | **Never** |

Markdown formatting is removed, and the text is shortened to about 240 characters.

### The `<!-- portfolio: ... -->` block

Add a line like this near the top of a project's README:

```markdown
<!-- portfolio: A web app for managing work shifts, built with a FastAPI backend and push notifications. -->
```

This is an HTML comment: it is not visible on GitHub, but the script can read it. It is the recommended option for private repositories because the published text is exactly what you provide.

Automatic extraction is intentionally disabled for private repositories: their README files may contain client names, internal endpoints, or other confidential notes.

### Projects without a description

After running, the script prints the number of projects that still have no description (not their names):

```
Generated 12 projects
Missing descriptions: 2
```

This appears in the Actions log or in the terminal when running locally. Add a `portfolio` block to the project's README or set a `summary` in `overrides.json` to provide a description. `build-info.json` records that count without listing repository names.

---

## Local development

Requirements: Node.js 20+, Git, and GitHub CLI (`gh auth login`).

**PowerShell (Windows):**

```powershell
$env:PORTFOLIO_TOKEN = (gh auth token)
node scripts/build-data.mjs
node scripts/prepare-pages.mjs
npx serve site-publish
```

**Bash:**

```bash
# 1. Generate the data using your gh token
PORTFOLIO_TOKEN=$(gh auth token) node scripts/build-data.mjs

# 2. Start a static server
npx serve site-publish
```

To check the static fallback, serve `site/` before generating data and open `how-it-works.html`; it makes no request for `build-info.json` and shows no numbers. To check live metrics, run both build commands and serve `site-publish/`. This separate staging copy enables the request only after the JSON has been generated, so the missing-file fallback produces no console error.

The files in `site/data/` and the `site-publish/` staging directory are generated. Do not edit them manually; you can add them to `.gitignore` if you prefer, since the Action regenerates them for every deployment.

---

## Initial setup (one time)

1. Create the **public** `NikPoll99.github.io` repository.
2. Create a **fine-grained personal access token**: Settings → Developer settings → Fine-grained tokens.

   * Repository access: *All repositories*
   * Read-only permissions: *Metadata* and *Contents*
   * Expiration: up to one year
3. Save it as a repository secret named `PORTFOLIO_TOKEN` (Settings → Secrets and variables → Actions).
4. Go to Settings → Pages and set **Source: GitHub Actions**.
5. Push to `main`; the first deployment starts automatically.

---

## Maintenance

* **The token expires** (after at most one year). Add a reminder to your calendar. To renew it, generate a new token and update the `PORTFOLIO_TOKEN` secret.
* **A new public project:** appears within 24 hours, or immediately after *Run workflow*.
* **A new private project to show:** add the `portfolio` topic, or use `include: true` in `overrides.json` for a repository you can access as a collaborator, then rerun the workflow.
* **Custom domain (optional):** Settings → Pages → Custom domain.

## Common issues

| Symptom | Likely cause | Solution |
|---|---|---|
| The Action fails with `401` | The token has expired or the secret is incorrect | Generate a new token and update `PORTFOLIO_TOKEN` |
| A private repository you own does not appear | It is missing the `portfolio` topic, or the token cannot access it | Add the topic and check *All repositories* in the token settings |
| A private collaborator repository does not appear | It is missing `include: true` or its manual override has no title, summary, or technologies | Add `include: true`, `title`, `summary`, and `tech` to its override; the workflow does not need access to the private repository |
| A public repository does not appear | It is a fork, archived, marked `no-portfolio`, or has `"hidden": true` | Check the topics and `overrides.json`; set `"include": true` to opt in a fork |
| A card has no description | A private repository has no `portfolio` README block or override, or its README is empty or contains only badges and headings | Add `<!-- portfolio: ... -->` to the project README or set a `summary` in `overrides.json` |
| Deployment fails with a Pages error | The Pages source is not set to GitHub Actions | Go to Settings → Pages → Source: GitHub Actions |
| The website does not change after a topic update | The website has not been rebuilt yet | Run the workflow manually, then reload with Ctrl+Shift+R |
| `PORTFOLIO_TOKEN` is missing locally | The environment variable is not set | Run `PORTFOLIO_TOKEN=$(gh auth token) node scripts/build-data.mjs` |

---

## Security and privacy

* **This repository is public:** the README, `overrides.json`, scripts, and workflow are visible to everyone. Do not include client names, confidential details, or tokens.
* For private projects, the website publishes the **name, technologies, and summary**. If the repository name is too revealing, use `title` in `overrides.json`.
* For **public** repositories, the website may automatically use the first README paragraph, which is already public. For **private** repositories, only the `<!-- portfolio: ... -->` block is read; make sure it contains no confidential information.
* Never commit the token. If you do, revoke it on GitHub immediately and create a new one.
* The token has read-only permissions, but should still be treated like a password.

---

## Using AI to update content

AI is useful locally, not in the automated pipeline:

* **Design and code:** refine `site/` (styling, accessibility, SEO, animations).
* **Project descriptions:** ask Copilot Agent to write a concrete sentence (up to 200 characters, without inventing features it cannot verify) for the `<!-- portfolio: ... -->` block near the top of a project's README. For several repositories, ask it to generate or update `content/overrides.json` by reading their READMEs, structure, and dependencies.

The Action does not use AI: it only extracts text already present in READMEs or overrides.
