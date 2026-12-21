// Sports scores from API-SPORTS (api-sports.io). Secret: APISPORTS_KEY.
// Each league's scoreboard is fetched at most once per REFRESH window and shared through D1
// (table scores_cache), so every data center uses the same copy and the free plan's
// 100 requests/day per sport is never exceeded.

const LEAGUES = {
  nfl: { host: 'v1.american-football.api-sports.io', sport: 'american-football', league: 1, refreshMin: 16, season: 'fall' },
  nba: { host: 'v2.nba.api-sports.io', sport: 'nba', league: null, refreshMin: 32, season: 'fall', utcDates: true },
  mlb: { host: 'v1.baseball.api-sports.io', sport: 'baseball', league: 1, refreshMin: 16, season: 'calendar' },
  nhl: { host: 'v1.hockey.api-sports.io', sport: 'hockey', league: 57, refreshMin: 16, season: 'fall' },
};
export const LEAGUE_IDS = Object.keys(LEAGUES);

const TZ = 'America/New_York';

function easternDay(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

function seasonFor(cfg, day) {
  const [y, m] = day.split('-').map(Number);
  return cfg.season === 'calendar' ? y : (m >= 8 ? y : y - 1);
}

function scoreOf(s) {
  if (s == null) return null;
  if (typeof s === 'number') return s;
  if (typeof s.total === 'number') return s.total;
  if (typeof s.points === 'number') return s.points;
  return null;
}

const ORD = ['', '1st', '2nd', '3rd'];
function pretty(code) {
  const c = String(code || '');
  let m;
  if ((m = c.match(/^P([1-3])$/))) return `${ORD[m[1]]} period`;
  if ((m = c.match(/^IN(\d+)$/))) return `Inning ${m[1]}`;
  if (c === 'HT') return 'Halftime';
  if (c === 'BT') return 'Break';
  return c;
}

function statusOf(st = {}) {
  const long = String(st.long || '');
  const short = String(st.short ?? '');
  if (/finished|final|after over ?time|after penalties|game finished/i.test(long) || ['FT', 'AOT', 'AP', '3'].includes(short)) return 'final';
  if (/not started|scheduled/i.test(long) || ['NS', '1'].includes(short)) return 'pre';
  if (/postponed|cancel|delay|suspend|interrupt|abandon/i.test(long)) return 'off';
  return 'live';
}

// Turns API-SPORTS games (their shapes differ by sport) into one simple shape.
export function normalize(items = []) {
  return items.map((item) => {
    const g = item.game || item;
    const st = g.status || item.status || {};
    let ts = g.date?.timestamp ?? item.timestamp ?? null;
    if (!ts && item.date?.start) ts = Math.floor(Date.parse(item.date.start) / 1000);
    if (!ts && typeof item.date === 'string') ts = Math.floor(Date.parse(item.date) / 1000);
    const teams = item.teams || {};
    const away = teams.away || teams.visitors || {};
    const home = teams.home || {};
    const sc = item.scores || {};
    const state = statusOf(st);
    let detail = st.long || '';
    if (state === 'live') {
      const clock = st.clock || st.timer || item.status?.clock;
      const period = item.periods?.current;
      detail = [st.short && !/^\d+$/.test(String(st.short)) ? pretty(st.short) : (period ? `Q${period}` : st.long), clock].filter(Boolean).join(' ');
    }
    return {
      id: String(g.id ?? item.id ?? ''),
      state,
      detail,
      start: ts ? ts * 1000 : null,
      away: { name: away.name || away.nickname || 'Away', score: scoreOf(sc.away ?? sc.visitors) },
      home: { name: home.name || home.nickname || 'Home', score: scoreOf(sc.home) },
    };
  }).sort((a, b) => (a.start || 0) - (b.start || 0));
}

async function callApi(env, cfg, params) {
  const base = env.APISPORTS_BASE ? `${env.APISPORTS_BASE.replace(/\/$/, '')}/${cfg.sport}` : `https://${cfg.host}`;
  const qs = new URLSearchParams(params).toString();
  const r = await fetch(`${base}/games?${qs}`, { headers: { 'x-apisports-key': env.APISPORTS_KEY, accept: 'application/json' } });
  if (!r.ok) throw new Error(`API-SPORTS ${cfg.sport} HTTP ${r.status}`);
  const d = await r.json();
  const errs = d.errors && (Array.isArray(d.errors) ? d.errors : Object.values(d.errors));
  if (errs && errs.length) throw new Error(`API-SPORTS ${cfg.sport}: ${JSON.stringify(d.errors)}`);
  return d.response || [];
}

async function fetchGames(env, id, day) {
  const cfg = LEAGUES[id];
  if (cfg.utcDates) {
    // NBA dates are UTC, and evening Eastern games fall on the next UTC day: ask for both, keep today's.
    const next = new Date(Date.parse(day + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
    const both = [...(await callApi(env, cfg, { date: day })), ...(await callApi(env, cfg, { date: next }))];
    const seen = new Set();
    return normalize(both).filter((g) => g.start && easternDay(new Date(g.start)) === day && !seen.has(g.id) && seen.add(g.id));
  }
  return normalize(await callApi(env, cfg, { date: day, league: cfg.league, season: seasonFor(cfg, day), timezone: TZ }));
}

function json(body, maxAge) {
  return new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${maxAge}` },
  });
}

export async function scores(request, env) {
  const url = new URL(request.url);
  const id = String(url.searchParams.get('league') || '').toLowerCase();
  if (!LEAGUES[id]) return json({ ok: false, reason: 'unknown-league' }, 3600);
  if (!env.APISPORTS_KEY) return json({ ok: false, reason: 'not-configured' }, 300);

  const day = easternDay();
  const now = Date.now();
  const refresh = LEAGUES[id].refreshMin * 60000;
  const row = await env.DB.prepare('SELECT data, fetched_at, lock_until FROM scores_cache WHERE league = ?1 AND day = ?2').bind(id, day).first();
  const fresh = row && row.data && now - row.fetched_at < refresh;
  if (fresh) return json({ ok: true, league: id, day, updated: row.fetched_at, games: JSON.parse(row.data) }, 120);

  // Only one request refreshes at a time; everyone else gets the last copy meanwhile.
  await env.DB.prepare('INSERT OR IGNORE INTO scores_cache (league, day) VALUES (?1, ?2)').bind(id, day).run();
  const claim = await env.DB.prepare('UPDATE scores_cache SET lock_until = ?3 WHERE league = ?1 AND day = ?2 AND lock_until < ?4')
    .bind(id, day, now + 60000, now).run();
  if (!claim.meta?.changes) {
    if (row && row.data) return json({ ok: true, league: id, day, updated: row.fetched_at, games: JSON.parse(row.data) }, 60);
    // A lock longer than a minute means the last try failed and is waiting out its 10-minute pause.
    return json({ ok: false, reason: row && row.lock_until - now > 61000 ? 'unavailable' : 'loading' }, 15);
  }
  try {
    const games = await fetchGames(env, id, day);
    await env.DB.prepare('UPDATE scores_cache SET data = ?3, fetched_at = ?4, lock_until = 0 WHERE league = ?1 AND day = ?2')
      .bind(id, day, JSON.stringify(games), now).run();
    if (Math.random() < 0.05) await env.DB.prepare("DELETE FROM scores_cache WHERE day < date('now', '-3 day')").run();
    return json({ ok: true, league: id, day, updated: now, games }, 120);
  } catch (err) {
    console.error('scores failed', id, err);
    // Wait 10 minutes before trying again, so failures don't burn the daily quota.
    await env.DB.prepare('UPDATE scores_cache SET lock_until = ?3 WHERE league = ?1 AND day = ?2').bind(id, day, now + 10 * 60000).run();
    if (row && row.data) return json({ ok: true, league: id, day, updated: row.fetched_at, games: JSON.parse(row.data), stale: true }, 60);
    return json({ ok: false, reason: 'unavailable' }, 60);
  }
}
