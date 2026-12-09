# Portfolio personale

Sito portfolio statico ospitato su **GitHub Pages**. Mostra i miei progetti GitHub con le tecnologie usate e si aggiorna da solo tramite **GitHub Actions**.

Sito online: `https://TUO-USERNAME.github.io`

---

## Come funziona

```
GitHub Actions (ogni giorno, a ogni push, o manualmente)
   └─ scripts/build-data.mjs legge le API GitHub con un token segreto
        └─ genera site/data/projects.json (solo i dati pubblicabili)
             └─ deploy su GitHub Pages
                  └─ il sito statico legge projects.json e mostra le card
```

Il token non finisce mai nel sito: resta nei *secret* di Actions. Il browser legge soltanto il file `projects.json` già generato.

## Struttura del repo

```
.
├── .github/workflows/deploy.yml   # build + deploy (cron giornaliero)
├── scripts/build-data.mjs         # genera site/data/projects.json
├── content/overrides.json         # correzioni e testi scritti a mano
├── site/                          # tutto ciò che viene pubblicato
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── data/projects.json         # generato, non modificare a mano
└── README.md
```

Solo la cartella `site/` viene pubblicata. Questo README, gli script e `content/` restano nel repo ma non sono serviti dal sito.

---

## Regole di visibilità dei progetti

La visibilità si controlla con i **topic** dei repo GitHub.

| Obiettivo | Topic da aggiungere |
|---|---|
| Mostrare un repo **privato** (senza link al codice) | `portfolio` |
| Mettere un progetto **in evidenza** (in alto, bordo colorato) | `featured` |
| **Escludere** un repo pubblico | `no-portfolio` |

Regole di default:

- I repo **pubblici** sono inclusi automaticamente.
- I **fork** e i repo **archiviati** sono sempre esclusi.
- Il repo `TUO-USERNAME.github.io` è escluso.
- I repo **privati** compaiono solo con il topic `portfolio`, senza link al codice.
- Le tecnologie derivano dai linguaggi del repo (i primi 4 per quantità di codice) più gli altri topic (es. `react`, `docker`). I topic `portfolio`, `featured` e `no-portfolio` non vengono mostrati come tecnologie.

### Come aggiungere o togliere un topic

**Dal sito GitHub:** pagina del repo → ingranaggio ⚙️ accanto ad *About* → campo *Topics* → scrivi il topic, premi Invio → *Save changes*.

**Da terminale (GitHub CLI):**

```bash
# Mostrare un repo privato
gh repo edit TUO-USERNAME/nome-repo --add-topic portfolio

# Mettere in evidenza
gh repo edit TUO-USERNAME/nome-repo --add-topic featured

# Escludere un repo pubblico
gh repo edit TUO-USERNAME/nome-repo --add-topic no-portfolio

# Rimuovere un topic
gh repo edit TUO-USERNAME/nome-repo --remove-topic no-portfolio

# Elenco dei repo con i loro topic
gh repo list TUO-USERNAME --limit 100 --json name,visibility,repositoryTopics
```

Note: i topic devono essere minuscoli, senza spazi (usa i trattini), max 50 caratteri. I topic dei repo pubblici sono visibili a tutti.

### Forzare l'aggiornamento

Dopo aver cambiato un topic il sito non si aggiorna subito. Opzioni:

```bash
gh workflow run deploy.yml
```

oppure dal sito: **Actions → Build & Deploy portfolio → Run workflow**. In alternativa si aspetta il run giornaliero (06:00 UTC).

---

## Personalizzare i singoli progetti (`content/overrides.json`)

Per correggere o arricchire un progetto senza toccare il repo originale:

```json
{
  "nome-repo": {
    "title": "Titolo più bello",
    "summary": "Due righe su cosa fa e perché è interessante.",
    "tech": ["Python", "FastAPI", "Docker"],
    "demo": "https://esempio.com",
    "hidden": false
  }
}
```

| Campo | Effetto |
|---|---|
| `title` | Sostituisce il nome del repo come titolo |
| `summary` | Descrizione mostrata nella card (ha la precedenza su tutto) |
| `tech` | Sostituisce l'elenco automatico delle tecnologie |
| `demo` | Link a una demo online |
| `hidden` | `true` nasconde il progetto |

Per i repo privati la `description` di GitHub **non** viene mai pubblicata: il testo mostrato è solo quello in `summary` o nel blocco `<!-- portfolio: ... -->` del README (vedi sotto).

---

## Descrizioni dei progetti

Ogni card mostra una breve descrizione (`summary`). Lo script la sceglie dalla prima di queste fonti che trova:

| Priorità | Fonte | Repo pubblici | Repo privati |
|---|---|---|---|
| 1 | `summary` in `content/overrides.json` | sì | sì |
| 2 | Blocco `<!-- portfolio: ... -->` nel README del progetto | sì | sì |
| 3 | Primo paragrafo del README (senza titoli, badge, immagini, link) | sì | **mai** |
| 4 | Description del repo su GitHub | sì | **mai** |

Il testo viene ripulito dalla formattazione markdown e tagliato a circa 240 caratteri.

### Il blocco `<!-- portfolio: ... -->`

Aggiungi una riga come questa in cima al README del progetto:

```markdown
<!-- portfolio: App web per gestire turni di lavoro, con backend FastAPI e notifiche push. -->
```

È un commento HTML: su GitHub non si vede, ma lo script lo legge. È il modo consigliato per i repo **privati**, perché il testo pubblicato è esattamente quello che scrivi tu.

Per i privati l'estrazione automatica è disattivata di proposito: il README potrebbe contenere nomi di clienti, endpoint interni o altre note riservate.

### Progetti senza descrizione

A fine esecuzione lo script stampa l'elenco dei progetti rimasti senza descrizione:

```
Generati 12 progetti
Senza descrizione: progetto-a, progetto-b
```

Lo trovi nel log della Action o nel terminale se lo lanci in locale. Per completarli aggiungi il blocco `portfolio` al README del progetto oppure un `summary` in `overrides.json`.

---

## Sviluppo in locale

Requisiti: Node 20+, git, GitHub CLI (`gh auth login`).

```bash
# 1. genera i dati usando il tuo token gh
PORTFOLIO_TOKEN=$(gh auth token) node scripts/build-data.mjs

# 2. avvia un server statico
npx serve site
```

Se la pagina è vuota o in console vedi un errore 404 su `data/projects.json`, il punto 1 non è stato eseguito.

Il file `site/data/projects.json` è generato: non modificarlo a mano e, se preferisci, aggiungilo a `.gitignore` (la Action lo rigenera a ogni deploy).

---

## Setup iniziale (una tantum)

1. Crea il repo **pubblico** `TUO-USERNAME.github.io`.
2. Crea un **fine-grained personal access token**: Settings → Developer settings → Fine-grained tokens.
   - Repository access: *All repositories*
   - Permessi di sola lettura: *Metadata* e *Contents*
   - Scadenza: massimo 1 anno
3. Salvalo come secret del repo con nome `PORTFOLIO_TOKEN` (Settings → Secrets and variables → Actions).
4. Settings → Pages → **Source: GitHub Actions**.
5. Fai push su `main`: il primo deploy parte da solo.

---

## Manutenzione

- **Il token scade** (max 1 anno). Segna la data in calendario. Per rinnovarlo: genera un nuovo token e aggiorna il secret `PORTFOLIO_TOKEN`.
- **Nuovo progetto pubblico:** compare entro 24 ore (o subito con *Run workflow*).
- **Nuovo progetto privato da mostrare:** aggiungi il topic `portfolio` e rilancia il workflow.
- **Dominio personalizzato (opzionale):** Settings → Pages → Custom domain.

## Problemi comuni

| Sintomo | Causa probabile | Soluzione |
|---|---|---|
| La Action fallisce con `401` | Token scaduto o secret errato | Rigenera il token e aggiorna `PORTFOLIO_TOKEN` |
| Un repo privato non compare | Manca il topic `portfolio`, oppure il token non ha accesso a quel repo | Aggiungi il topic; controlla *All repositories* nel token |
| Un repo pubblico non compare | È un fork, è archiviato, ha `no-portfolio` o `"hidden": true` | Controlla topic e `overrides.json` |
| Una card non ha descrizione | Repo privato senza blocco `portfolio` nel README e senza override, oppure README vuoto o fatto solo di badge e titoli | Aggiungi `<!-- portfolio: ... -->` al README del progetto o un `summary` in `overrides.json` |
| Il deploy fallisce con errore su Pages | Source non impostata su GitHub Actions | Settings → Pages → Source: GitHub Actions |
| Ho cambiato un topic ma il sito è uguale | Il sito si aggiorna solo al prossimo run | Lancia il workflow a mano; poi ricarica con Ctrl+Shift+R |
| `Manca PORTFOLIO_TOKEN` in locale | Variabile non impostata | Usa `PORTFOLIO_TOKEN=$(gh auth token) node scripts/build-data.mjs` |

---

## Sicurezza e privacy

- **Questo repo è pubblico**: README, `overrides.json`, script e workflow sono visibili a tutti. Non inserirci nomi di clienti, dettagli riservati o token.
- Per i progetti privati il sito pubblica **nome, tecnologie e summary**. Se il nome del repo è troppo rivelatore, usa `title` in `overrides.json`.
- Per i repo **pubblici** il sito può riprendere automaticamente il primo paragrafo del README, che è comunque già pubblico. Per i **privati** viene letto solo il blocco `<!-- portfolio: ... -->`: controlla che non contenga informazioni riservate.
- Non committare mai il token. Se succede, revocalo subito da GitHub e creane uno nuovo.
- Il token ha solo permessi di lettura, ma va comunque trattato come una password.

---

## Usare l'IA per aggiornare i contenuti

L'IA è utile in locale, non nella pipeline automatica:

- **Design e codice:** per rifinire `site/` (stile, accessibilità, SEO, animazioni).
- **Descrizioni dei progetti:** apri un repo in Copilot Agent (o Antigravity) e chiedi di scrivere una frase (max 200 caratteri, concreta, senza inventare funzionalità che non vede nel codice) da inserire nel blocco `<!-- portfolio: ... -->` in cima al README. In alternativa, su più repo insieme, chiedi di generare o aggiornare `content/overrides.json` leggendo README, struttura e dipendenze.

La Action non usa l'IA: estrae solo il testo già presente nei README o negli override.

Rileggi sempre il risultato prima del commit: l'IA tende a gonfiare i progetti e ogni frase del portfolio va poi difesa. Controlla anche che nei testi dei repo privati non finiscano informazioni riservate.