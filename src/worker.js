// Cloudflare Worker for modyrnpulse.com (pre-launch).
// Serves the static site from dist/, Verse of the day (GET /api/verse), local weather (GET /api/weather), scores (GET /api/scores, see scores.js), and two forms:
//   POST /api/apply       creator applications  -> creator_applications table
//   POST /api/subscribe   fan early-access list -> subscribers table
// View both in Cloudflare: Storage & Databases → D1 → modyrnpulse-members → Console.

import { VERSES } from './verses.js';
import { scores } from './scores.js';

const TYPES = ['Videos & shorts', 'Music', 'Podcasts', 'Writing'];

// ---------- Verse of the day ----------
// One verse per calendar day (US Mountain time), King James Version from bible-api.com, cached for the day.
const FALLBACK = { reference: 'John 3:16', text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.' };

function todayKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function verseFor(day) {
  const n = Math.floor(Date.parse(day + 'T12:00:00Z') / 86400000);
  return VERSES[((n % VERSES.length) + VERSES.length) % VERSES.length];
}

async function verse(request, ctx) {
  const day = todayKey();
  const cache = caches.default;
  const key = new Request(`https://modyrnpulse.com/api/verse?day=${day}`);
  const hit = await cache.match(key);
  if (hit) return hit;

  const ref = verseFor(day);
  let body = { ...FALLBACK, translation: 'King James Version', day, fallback: true };
  try {
    const r = await fetch(`https://bible-api.com/${encodeURIComponent(ref)}?translation=kjv`, { headers: { accept: 'application/json' } });
    if (r.ok) {
      const d = await r.json();
      const text = String(d.text || '').replace(/\s+/g, ' ').trim();
      if (text) body = { reference: d.reference || ref, text, translation: d.translation_name || 'King James Version', day };
    }
  } catch (err) {
    console.error('verse fetch failed', err);
  }
  const res = new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': body.fallback ? 'public, max-age=300' : 'public, max-age=3600' },
  });
  if (!body.fallback) ctx.waitUntil(cache.put(key, new Response(res.clone().body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=86400' } })));
  return res;
}
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

function cleanEmail(v) {
  const e = String(v || '').trim().toLowerCase();
  return e.length <= 254 && EMAIL_RE.test(e) ? e : null;
}

function cleanText(v, max) {
  return String(v || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}

function cleanLink(v) {
  const s = cleanText(v, 300);
  if (!s) return '';
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

function reply(request, ok, message, thanksPath, status = ok ? 200 : 400) {
  if ((request.headers.get('accept') || '').includes('application/json')) {
    return new Response(JSON.stringify({ ok, message }), {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  const origin = new URL(request.url).origin;
  return Response.redirect(ok ? `${origin}${thanksPath}` : `${origin}${thanksPath === '/applied/' ? '/apply/' : '/#early'}`, 303);
}

async function readForm(request) {
  try {
    const fd = await request.formData();
    return { get: (k) => fd.get(k), all: (k) => fd.getAll(k) };
  } catch {
    return null;
  }
}

async function apply(request, env) {
  const f = await readForm(request);
  if (!f) return reply(request, false, 'Something went wrong. Please try again.', '/applied/');
  const thanks = 'Thanks! We’ve got your application and will be in touch when creator accounts open.';
  if (f.get('website')) return reply(request, true, thanks, '/applied/'); // spam trap

  const name = cleanText(f.get('name'), 100);
  const email = cleanEmail(f.get('email'));
  const link = cleanLink(f.get('link'));
  const about = cleanText(f.get('about'), 1500);
  const types = f.all('types').map(String).filter((t) => TYPES.includes(t));
  if (!name) return reply(request, false, 'Please add your name or creator name.', '/applied/');
  if (!email) return reply(request, false, 'Please enter a valid email address.', '/applied/');
  if (link === null) return reply(request, false, 'Please enter a full link, starting with https://', '/applied/');

  // One application per email per day is plenty.
  const recent = await env.DB.prepare(
    "SELECT id FROM creator_applications WHERE email = ?1 AND created_at > datetime('now', '-1 day') LIMIT 1",
  ).bind(email).first();
  if (!recent) {
    await env.DB.prepare('INSERT INTO creator_applications (name, email, creator_types, link, about) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(name, email, types.join(', ') || null, link || null, about || null).run();
  }
  return reply(request, true, thanks, '/applied/');
}

async function subscribe(request, env) {
  const f = await readForm(request);
  if (!f) return reply(request, false, 'Something went wrong. Please try again.', '/subscribed/');
  const thanks = 'You’re on the list. We’ll email you when Modyrn Pulse opens.';
  if (f.get('website')) return reply(request, true, thanks, '/subscribed/');
  const email = cleanEmail(f.get('email'));
  if (!email) return reply(request, false, 'Please enter a valid email address.', '/subscribed/');
  const source = cleanText(f.get('source'), 50) || null;
  await env.DB.prepare('INSERT OR IGNORE INTO subscribers (email, source) VALUES (?1, ?2)').bind(email, source).run();
  return reply(request, true, thanks, '/subscribed/');
}

// ---------- Weather (US National Weather Service, free for any use; US locations only) ----------
// Location comes from Cloudflare's approximate IP location (request.cf); nothing is stored.
const NWS_HEADERS = { 'user-agent': '(modyrnpulse.com, weather box)', accept: 'application/geo+json' };

function weatherJson(body, maxAge) {
  return new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `private, max-age=${maxAge}` },
  });
}

async function weather(request, ctx) {
  const url = new URL(request.url);
  const cf = request.cf || {};
  let lat = Number(url.searchParams.get('lat') ?? cf.latitude);
  let lon = Number(url.searchParams.get('lon') ?? cf.longitude);
  const forced = url.searchParams.has('lat');
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || (!forced && cf.country && cf.country !== 'US')) {
    return weatherJson({ available: false, reason: 'outside-us' }, 3600);
  }
  lat = Math.round(lat * 10) / 10;
  lon = Math.round(lon * 10) / 10;

  const cache = caches.default;
  const key = new Request(`https://modyrnpulse.com/api/weather?k=${lat},${lon}`);
  const hit = await cache.match(key);
  if (hit) return weatherJson(await hit.json(), 900);

  try {
    const p = await fetch(`https://api.weather.gov/points/${lat},${lon}`, { headers: NWS_HEADERS });
    if (!p.ok) return weatherJson({ available: false, reason: p.status === 404 ? 'outside-us' : 'unavailable' }, 600);
    const props = (await p.json()).properties || {};
    const where = props.relativeLocation?.properties || {};
    const f = await fetch(props.forecast, { headers: NWS_HEADERS });
    if (!f.ok) return weatherJson({ available: false, reason: 'unavailable' }, 300);
    const periods = ((await f.json()).properties?.periods || []).slice(0, 3).map((x) => ({
      name: x.name, temp: x.temperature, unit: x.temperatureUnit, short: x.shortForecast, day: x.isDaytime, wind: x.windSpeed,
    }));
    if (!periods.length) return weatherJson({ available: false, reason: 'unavailable' }, 300);
    const body = { available: true, place: [where.city, where.state].filter(Boolean).join(', '), periods };
    ctx.waitUntil(cache.put(key, new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=1800' } })));
    return weatherJson(body, 900);
  } catch (err) {
    console.error('weather failed', err);
    return weatherJson({ available: false, reason: 'unavailable' }, 300);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/verse' && request.method === 'GET') return verse(request, ctx);
    if (url.pathname === '/api/weather' && request.method === 'GET') return weather(request, ctx);
    if (url.pathname === '/api/scores' && request.method === 'GET') {
      try { return await scores(request, env); } catch (err) { console.error('scores route', err); return new Response(JSON.stringify({ ok: false, reason: 'unavailable' }), { headers: { 'content-type': 'application/json' } }); }
    }
    if (url.pathname === '/api/apply' || url.pathname === '/api/subscribe') {
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { allow: 'POST' } });
      const origin = request.headers.get('origin');
      if (origin && origin !== url.origin) return new Response('Forbidden', { status: 403 });
      try {
        return url.pathname === '/api/apply' ? await apply(request, env) : await subscribe(request, env);
      } catch (err) {
        console.error('form failed', err);
        return reply(request, false, 'Something went wrong on our side. Please try again in a minute.', '/', 500);
      }
    }
    if (url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    return env.ASSETS.fetch(request);
  },
};
