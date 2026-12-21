# Modyrn Pulse

A creator platform for independent videos, music, podcasts and writing. This repo holds the **pre-launch site**: the homepage, a creator application form, and an early-access sign-up for fans.

`node build.mjs` writes the static pages to `dist/`. `src/worker.js` handles the two forms and serves everything else from `dist/`. The site deploys on Cloudflare Workers from GitHub on every push to `main`:
- Build command: `node build.mjs`
- Deploy command: `npx wrangler deploy`

## Verse of the day

The homepage shows one verse a day, changing at midnight Mountain time. The text is the King James Version (public domain), fetched from bible-api.com by the Worker (`GET /api/verse`) and cached for the day. The rotation list is `src/verses.js`: add, remove or reorder references there. If bible-api.com can't be reached, the box shows John 3:16.

## Weather

The right column shows a local forecast from the US National Weather Service (api.weather.gov, free for any use), fetched by the Worker (`GET /api/weather`). The visitor's approximate location comes from Cloudflare's IP lookup (`request.cf`), so there is no location prompt and nothing is stored. Forecasts are cached for 30 minutes per area. Visitors outside the US see a short note instead.

## Scores

The bottom of the homepage shows today's games for NFL, college football, NBA, men's college basketball, WNBA, MLB, NHL, MLS, the Premier League and the Champions League, from API-SPORTS (api-sports.io). The Worker serves them at `GET /api/scores?league=nfl`; the code is in `src/scores.js`.

**Setup:** sign up free at dashboard.api-sports.io. One key works for every sport. Add it to the Worker as a **Secret** named `APISPORTS_KEY` (Settings → Variables and Secrets). Until then the box says "Scores are coming soon."

**Quota:** the Worker makes one request per *sport* (american-football, basketball, baseball, hockey, soccer) for all of today's games, at most every 16 minutes. That copy is shared through the D1 table `scores_cache`, and leagues are picked out of it. That's about 90 requests a day per sport, under the free plan's 100, however many leagues are shown. A failed call waits 10 minutes before retrying.

**Adding or removing a league:** edit `LEAGUES` in `src/scores.js`, using the API-SPORTS league id and name. The homepage tabs are built from that list. A league in a sport already listed costs no extra requests. A new sport (for example hockey's AHL is free, but MMA or Formula 1 are different APIs) adds its own requests.

## Creator applications

The application form is at `/apply/`, which the top-bar **Apply as a creator** button opens.

## Seeing applications and sign-ups

In Cloudflare, go to **Storage & Databases → D1 → modyrnpulse-members → Console**, then run one of these:

```sql
SELECT * FROM creator_applications ORDER BY created_at DESC;
SELECT * FROM subscribers WHERE source = 'early-access' ORDER BY created_at DESC;
```

## Editing

| What | Where |
|---|---|
| Page text and sections | `build.mjs` (the `home()` function) |
| Look and feel | `src/styles.css` |
| Contact email in the footer | `data/site.json` → `contactEmail` |
| Privacy Policy, Terms, DMCA | add `privacy.html`, `terms.html` or `dmca.html` to `content/legal/`; each gets a page and a footer link |
| Creator types on the form | `CREATOR_TYPES` in `build.mjs` **and** `TYPES` in `src/worker.js` |
| Old links that redirect home | `public/_redirects` |

`robots.txt` asks AI crawlers to stay out, while regular search engines can still index the site.

## History

Earlier versions of this repo held the rabbit-hole guide and a Square-based site membership. They were removed in December 2026 and remain in git history. The `members`, `sessions` and `pending_checkouts` tables in D1 are no longer used.
