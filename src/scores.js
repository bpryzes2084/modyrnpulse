// Sports scores from API-SPORTS (api-sports.io). Secret: APISPORTS_KEY (one key works for every sport).
// Each SPORT is fetched with one request for all of today's games (every league), at most once per
// REFRESH_MIN, and shared through D1 (table scores_cache, keyed by sport). Leagues are then filtered
// from that copy, so adding leagues costs no extra requests and every sport stays under the free
// plan's 100 requests/day.

const REFRESH_MIN = 16;
const TZ = 'America/New_York';

const SPORTS = {
  'american-football': { host: 'v1.american-football.api-sports.io', path: '/games' },
  basketball: { host: 'v1.basketball.api-sports.io', path: '/games' },
  baseball: { host: 'v1.baseball.api-sports.io', path: '/games' },
  hockey: { host: 'v1.hockey.api-sports.io', path: '/games' },
  football: { host: 'v3.football.api-sports.io', path: '/fixtures' }, // soccer
};

// Leagues match by API-SPORTS league id, or by name (plus country where the name is common).
export const LEAGUES = {
  nfl: { label: 'NFL', sport: 'american-football', ids: [1], names: ['NFL'] },
  ncaaf: { label: 'College FB', sport: 'american-football', ids: [2], names: ['NCAA'] },
  nba: { label: 'NBA', sport: 'basketball', ids: [12], names: ['NBA'] },
  ncaab: { label: 'College BB', sport: 'basketball', ids: [116], names: ['NCAA'] },
  wnba: { label: 'WNBA', sport: 'basketball', ids: [13], names: ['WNBA'] },
  mlb: { label: 'MLB', sport: 'baseball', ids: [1], names: ['MLB'] },
  nhl: { label: 'NHL', sport: 'hockey', ids: [57], names: ['NHL'] },
  mls: { label: 'MLS', sport: 'football', ids: [253], names: ['Major League Soccer'] },
  epl: { label: 'Premier League', sport: 'football', ids: [39], names: ['Premier League'], country: 'England' },
  ucl: { label: 'Champions League', sport: 'football', ids: [2], names: ['UEFA Champions League'] },
};

function easternDay(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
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

function scoreOf(s) {
  if (s == null) return null;
  if (typeof s === 'number') return s;
  if (typeof s.total === 'number') return s.total;
  if (typeof s.points === 'number') return s.points;
  return null;
}

function stateOf(st = {}) {
  const long = String(st.long || '');
  const short = String(st.short ?? '');
  if (/finished|final|after over ?time|after penalties|after extra time/i.test(long) || ['FT', 'AOT', 'AP', 'AET', 'PEN'].includes(short)) return 'final';
  if (/not started|scheduled|to be defined|time to be defined/i.test(long) || ['NS', 'TBD'].includes(short)) return 'pre';
  if (/postponed|cancel|delay|suspend|interrupt|abandon/i.test(long) || ['PST', 'CANC', 'SUSP', 'INT', 'ABD', 'AWD', 'WO'].includes(short)) return 'off';
  return 'live';
}

// Turns API-SPORTS games (their shapes differ by sport) into one simple shape.
export function normalize(items = []) {
  return items.map((item) => {
    const g = item.fixture || item.game || item;
    const st = g.status || item.status || {};
    let ts = g.timestamp ?? g.date?.timestamp ?? item.timestamp ?? null;
    if (!ts && typeof g.date === 'string') ts = Math.floor(Date.parse(g.date) / 1000);
    const teams = item.teams || {};
    const away = teams.away || teams.visitors || {};
    const home = teams.home || {};
    const sc = item.goals || item.scores || {};
    const state = stateOf(st);
    let detail = st.long || '';
    if (state === 'live') {
      if (typeof st.elapsed === 'number') detail = st.short === 'HT' ? 'Halftime' : `${st.elapsed}'`;
      else detail = [pretty(st.short) || st.long, st.timer || st.clock].filter(Boolean).join(' ');
    }
    const lg = item.league || {};
    const country = typeof lg.country === 'string' ? lg.country : (lg.country?.name || item.country?.name || '');
    return {
      id: String(g.id ?? item.id ?? ''),
      lid: lg.id ?? null,
      lname: lg.name || '',
      country,
      state,
      detail,
      start: ts ? ts * 1000 : null,
      away: { name: away.name || 'Away', score: scoreOf(sc.away ?? sc.visitors) },
      home: { name: home.name || 'Home', score: scoreOf(sc.home) },
    };
  }).sort((a, b) => (a.start || 0) - (b.start || 0));
}

function inLeague(game, cfg) {
  if (cfg.ids.includes(game.lid)) return true;
  if (!cfg.names.includes(game.lname)) return false;
  return cfg.country ? game.country === cfg.country : (game.country === '' || /usa|united states|world/i.test(game.country));
}

async function fetchSport(env, sport, day) {
  const s = SPORTS[sport];
  const base = env.APISPORTS_BASE ? `${env.APISPORTS_BASE.replace(/\/$/, '')}/${sport}` : `https://${s.host}`;
  const qs = new URLSearchParams({ date: day, timezone: TZ }).toString();
  const r = await fetch(`${base}${s.path}?${qs}`, { headers: { 'x-apisports-key': env.APISPORTS_KEY, accept: 'application/json' } });
  if (!r.ok) throw new Error(`API-SPORTS ${sport} HTTP ${r.status}`);
  const d = await r.json();
  const errs = d.errors && (Array.isArray(d.errors) ? d.errors : Object.values(d.errors));
  if (errs && errs.length) throw new Error(`API-SPORTS ${sport}: ${JSON.stringify(d.errors)}`);
  return normalize(d.response || []);
}

function json(body, maxAge) {
  return new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${maxAge}` },
  });
}

function pick(cfg, all, extra = {}) {
  const games = all.filter((g) => inLeague(g, cfg)).map(({ lid, lname, country, ...g }) => g);
  return { ok: true, label: cfg.label, games, ...extra };
}

export async function scores(request, env) {
  const url = new URL(request.url);
  const id = String(url.searchParams.get('league') || '').toLowerCase();
  const cfg = LEAGUES[id];
  if (!cfg) return json({ ok: false, reason: 'unknown-league' }, 3600);
  if (!env.APISPORTS_KEY) return json({ ok: false, reason: 'not-configured' }, 300);

  const sport = cfg.sport;
  const day = easternDay();
  const now = Date.now();
  const row = await env.DB.prepare('SELECT data, fetched_at, lock_until FROM scores_cache WHERE league = ?1 AND day = ?2').bind(sport, day).first();
  if (row && row.data && now - row.fetched_at < REFRESH_MIN * 60000) return json(pick(cfg, JSON.parse(row.data), { updated: row.fetched_at }), 120);

  // Only one request refreshes a sport at a time; everyone else gets the last copy meanwhile.
  await env.DB.prepare('INSERT OR IGNORE INTO scores_cache (league, day) VALUES (?1, ?2)').bind(sport, day).run();
  const claim = await env.DB.prepare('UPDATE scores_cache SET lock_until = ?3 WHERE league = ?1 AND day = ?2 AND lock_until < ?4')
    .bind(sport, day, now + 60000, now).run();
  if (!claim.meta?.changes) {
    if (row && row.data) return json(pick(cfg, JSON.parse(row.data), { updated: row.fetched_at }), 60);
    // A lock longer than a minute means the last try failed and is waiting out its 10-minute pause.
    return json({ ok: false, reason: row && row.lock_until - now > 61000 ? 'unavailable' : 'loading' }, 15);
  }
  try {
    const all = await fetchSport(env, sport, day);
    await env.DB.prepare('UPDATE scores_cache SET data = ?3, fetched_at = ?4, lock_until = 0 WHERE league = ?1 AND day = ?2')
      .bind(sport, day, JSON.stringify(all), now).run();
    if (Math.random() < 0.05) await env.DB.prepare("DELETE FROM scores_cache WHERE day < date('now', '-3 day')").run();
    return json(pick(cfg, all, { updated: now }), 120);
  } catch (err) {
    console.error('scores failed', sport, err);
    // Wait 10 minutes before trying again, so failures don't burn the daily quota.
    await env.DB.prepare('UPDATE scores_cache SET lock_until = ?3 WHERE league = ?1 AND day = ?2').bind(sport, day, now + 10 * 60000).run();
    if (row && row.data) return json(pick(cfg, JSON.parse(row.data), { updated: row.fetched_at, stale: true }), 60);
    return json({ ok: false, reason: 'unavailable' }, 60);
  }
}
