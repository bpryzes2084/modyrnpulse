// Cloudflare Worker for modyrnpulse.com (pre-launch).
// Serves the static site from dist/, the Verse of the day (GET /api/verse), and two forms:
//   POST /api/apply       creator applications  -> creator_applications table
//   POST /api/subscribe   fan early-access list -> subscribers table
// View both in Cloudflare: Storage & Databases → D1 → modyrnpulse-members → Console.

import { VERSES } from './verses.js';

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
  return Response.redirect(ok ? `${origin}${thanksPath}` : `${origin}/#apply`, 303);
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

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/verse' && request.method === 'GET') return verse(request, ctx);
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
