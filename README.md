# linkedin-company-employees-cli

Self-hosted, no-Apify-cost CLI that mirrors the **shape** of the commercial [harvestapi/linkedin-company-employees](https://apify.com/harvestapi/linkedin-company-employees) flow: resolve companies, run LinkedIn **People** search with `facetCurrentCompany`, paginate, optionally open profiles for richer fields, and append **JSONL** results.

This is **not** a drop-in replacement for HarvestAPI’s hosted “no cookies” model. That product runs on their infrastructure (proxies, scale, maintenance). Here **you** run Chromium locally with a **normal LinkedIn session** stored in `USER_DATA_DIR` so LinkedIn sees a real browser profile—not a free public hosted bypass.

## Prerequisites

- Node.js 20+
- Install browser binaries once:

```bash
npx playwright install chromium
```

## Quick start

```bash
npm install
npm run build
copy .env.example .env
```

1. Put companies and filters in `input.json` (see [`input.example.json`](input.example.json)).
2. First run: log in manually with a visible browser.

```bash
set HEADLESS=false
set USER_DATA_DIR=.linkedin-profile
node dist/cli.js --input input.example.json --output out/profiles.jsonl
```

Log in to LinkedIn in the opened window, complete any security checks, then let the scraper continue. Later runs may use `HEADLESS=true`, but stricter bot checks can still appear.

## CLI

```text
node dist/cli.js --input input.json --output out/profiles.jsonl
```

### Environment variables

| Variable | Purpose |
|----------|---------|
| `USER_DATA_DIR` | Persistent Chromium profile (cookies/session). Default: `.linkedin-profile` in the project directory. |
| `HEADLESS` | Set to `false` for visible browser (recommended until session works). |
| `PROXY_SERVER` | Optional proxy URL, e.g. `http://127.0.0.1:8888` (you supply any paid or local proxy). |

## Input JSON (Zod-validated)

| Field | Description |
|-------|-------------|
| `companies` | LinkedIn company URLs, slugs, or numeric ids (strings). Max 1000. |
| `mode` | `oneByOne` (one search per company) or `allAtOnce` (up to **10** companies per search; larger lists are auto-chunked into batches of 10). |
| `depth` | `short` (search cards only) or `full` (opens each profile in a **separate** tab for best-effort headline/about/experience/education/skills text). |
| `keywords` | Optional fuzzy text for the People search `keywords` parameter. |
| `currentJobTitles` | Optional list; merged into search keywords (strict title facet parity is not guaranteed). |
| `locations` | Optional list; merged into search keywords unless you use `geoUrns`. |
| `geoUrns` | Optional advanced: raw facet URNs if you copy them from LinkedIn’s own URL bar. |
| `maxItems` | Cap per run. Use `0` for **2500** (LinkedIn’s practical per-query ceiling). Values above 2500 are clamped. |
| `startPage` | **1-based** People search page to open first (resume). See resume note below. |
| `delayMs` | Base delay between major steps; extra jitter is added automatically. |

## Resume (`startPage`)

Logs look like:

```text
Scraped page 10. Found 25 profiles. facetCurrentCompany=["1441"]
```

To continue from page **11**, set `"startPage": 11` in your input.

**Important:** `startPage` is applied only to the **first** company (in `oneByOne`) or the **first** 10-company batch (in `allAtOnce`). For predictable resumes, use **one company per input file** (or one batch) when `startPage` > 1, matching how Apify’s README suggests splitting work.

## LinkedIn’s ~2,500 result ceiling

LinkedIn does not reliably expose more than about **2,500** people per search query. Split runs by location, title, or smaller company batches—same guidance as the Apify actor README.

## Legal, ToS, and data protection

- Automating LinkedIn may violate the **LinkedIn User Agreement** and related policies. You are responsible for lawful, authorized use.
- Scraping can raise **computer misuse / contract** issues depending on jurisdiction and facts.
- Personal data may be subject to **GDPR** and similar laws: document your purpose, lawful basis, minimization, retention, and data subject rights where applicable.

This tool is for **operators who accept that responsibility** (e.g. internal research with compliance review). It is not positioned as a way to anonymously bulk-harvest third-party accounts without a session.

## Output

UTF-8 **JSONL**: one JSON object per line. Each line includes `linkedinUrl`, optional `fullName`, `headline`, `location`, and `_meta.pagination.pageNumber` for correlation with logs. When `depth` is `full`, a `profile` object is attached with best-effort text arrays (DOM selectors can break if LinkedIn changes markup).

## Differences vs Apify “no cookies”

| Apify actor (HarvestAPI) | This CLI |
|---------------------------|----------|
| You do not pass cookies; their stack fronts access | You run a real browser; session lives in your `USER_DATA_DIR` |
| Paid run + platform proxy options | Free marginal cost; you provide machine + optional `PROXY_SERVER` |
| Optional email discovery (SMTP) | **Not implemented** (high abuse / compliance risk) |

## Development

```bash
npm run dev -- --input input.example.json --output out/dev.jsonl
```

## License

MIT
