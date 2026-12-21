// Builds the pre-launch Modyrn Pulse site into ./dist. No dependencies: run `node build.mjs`.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEAGUES } from './src/scores.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const OUT = join(ROOT, 'dist');
const site = JSON.parse(readFileSync(join(ROOT, 'data/site.json'), 'utf8'));
const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ver = Date.now().toString(36);

// Creator types offered on the application form. Keep in sync with TYPES in src/worker.js.
const CREATOR_TYPES = ['Videos & shorts', 'Music', 'Podcasts', 'Writing'];

// Legal pages: drop an .html fragment into content/legal/ (privacy.html, terms.html, dmca.html)
// and it gets a page and a footer link.
const LEGAL = { privacy: 'Privacy Policy', terms: 'Terms of Service', dmca: 'DMCA' };
const legal = Object.entries(LEGAL)
  .filter(([k]) => existsSync(join(ROOT, `content/legal/${k}.html`)))
  .map(([k, title]) => ({ slug: k, title, html: readFileSync(join(ROOT, `content/legal/${k}.html`), 'utf8') }));
const privacy = legal.find((l) => l.slug === 'privacy');

const logo = `<svg aria-hidden="true" width="32" height="32" viewBox="0 0 30 30"><rect width="30" height="30" rx="7" fill="#5B3DF5"/><path d="M5 16h5l3-7 4 12 3-5h5" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICONS = {
  video: `<svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="#FFFFFF"><path d="M7 4l13 8-13 8z"/></svg>`,
  music: `<svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
  podcast: `<svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#1C1633" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>`,
  writing: `<svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 11h16M4 16h10"/></svg>`,
};

function page({ title, description = site.description, path, body, home = false }) {
  const url = site.url + path;
  const fullTitle = title ? `${title} · ${site.name}` : `${site.name}: independent videos, music, podcasts and writing`;
  const nav = (p) => (home ? p : `/${p}`);
  const footerLinks = [
    `<a href="${nav('#early')}">Early access</a>`,
    site.contactEmail ? `<a href="mailto:${esc(site.contactEmail)}">Contact</a>` : '',
    ...legal.map((l) => `<a href="/${l.slug}/">${esc(l.title)}</a>`),
  ].filter(Boolean).join('\n        ');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary">
<meta name="theme-color" content="#1C1633">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Inter:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="/styles.css?v=${ver}">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header>
  <div class="topbar">
    <div class="wrap topbar-inner">
      <a class="brand" href="/">${logo}<span>Modyrn Pulse</span></a>
      <a class="btn btn-accent" href="/apply/">Apply as a creator</a>
    </div>
  </div>
  <nav class="tabs" aria-label="Sections">
    <div class="wrap tabs-inner">
      <a href="/"${home ? ' aria-current="page"' : ''}>Home</a>
      <a href="${nav('#videos')}">Videos</a>
      <a href="${nav('#music')}">Music</a>
      <a href="${nav('#podcasts')}">Podcasts</a>
      <a href="${nav('#writing')}">Writing</a>
      <a href="${nav('#verse')}">Verse of the day</a>
      <a href="${nav('#scores')}">Scores</a>
      <a href="/apply/">For creators</a>
      <a href="${nav('#early')}">Early access</a>
    </div>
  </nav>
  <div class="ticker" aria-label="What's coming">
    <div class="wrap ticker-inner">
      <span class="ticker-label">On the way</span>
      <ul class="ticker-items">
        <li><strong>Subscriptions</strong><span>monthly support</span><b>▲</b></li>
        <li><strong>Tips</strong><span>one-time thanks</span><b>▲</b></li>
        <li><strong>Members-only posts</strong><span>for subscribers</span><b>▲</b></li>
        <li><strong>Bank payouts</strong><span>for creators</span><b>▲</b></li>
        <li><strong>Videos · Music · Podcasts · Writing</strong><span>all in one place</span><b>▲</b></li>
      </ul>
    </div>
  </div>
  <div class="banner">
    <div class="wrap banner-inner"><strong>Opening soon</strong><span>Modyrn Pulse is opening to its first creators.</span></div>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="wrap footer-inner">
    <span>© ${site.year} ${esc(site.owner)} · ${esc(site.name)}</span>
    <nav aria-label="Footer">
        ${footerLinks}
    </nav>
  </div>
</footer>
<script src="/app.js?v=${ver}" defer></script>
</body>
</html>
`;
}

const consent = privacy
  ? `By sending this you agree to our <a href="/privacy/">Privacy Policy</a>.`
  : 'We only use your email to contact you about Modyrn Pulse.';

const MODULES = [
  { id: 'music', title: 'Music', icon: 'music', tone: 'violet', text: 'New tracks, demos and early releases, with charts of the creators fans are backing.' },
  { id: 'podcasts', title: 'Podcasts', icon: 'podcast', tone: 'orange', text: 'Episodes, bonus shows and ad-free feeds for subscribers.' },
  { id: 'writing', title: 'Writing', icon: 'writing', tone: 'ink', text: 'Essays, stories and posts, some free and some for subscribers.' },
];

function home() {
  const body = `
<div class="wrap portal">

  <div class="col col-3 left-stack">
  <section class="module verse" id="verse" aria-labelledby="verse-title">
    <h2 class="module-title" id="verse-title">Verse of the day</h2>
    <figure class="verse-body" data-verse>
      <blockquote><p data-verse-text>For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.</p></blockquote>
      <figcaption><strong data-verse-ref>John 3:16</strong> <span data-verse-tr>King James Version</span></figcaption>
    </figure>
  </section>
  <aside class="module" aria-labelledby="how-title" id="how">
    <h2 class="module-title" id="how-title">How it works</h2>
    <ol class="rail">
      <li><span class="rail-n">1</span><div><strong>Follow creators</strong><p>Find independent videos, music, podcasts and writing.</p></div></li>
      <li><span class="rail-n">2</span><div><strong>Subscribe or tip</strong><p>Back a creator monthly, or send a one-time tip.</p></div></li>
      <li><span class="rail-n">3</span><div><strong>Unlock more</strong><p>Subscribers get members-only posts. Cancel anytime.</p></div></li>
      <li><span class="rail-n">4</span><div><strong>Creators get paid</strong><p>Earnings are paid out to their own bank account.</p></div></li>
    </ol>
  </aside>
  </div>

  <section class="col col-6 lead" aria-labelledby="lead-title">
    <div class="lead-card">
      <div class="lead-media">
        <span class="tag tag-orange">Coming soon</span>
        <p class="lead-kicker">Videos · Music · Podcasts · Writing</p>
        <h1 class="lead-title" id="lead-title">Find creators worth getting lost in.</h1>
        <p class="lead-text">Modyrn Pulse is a new home for independent creators. Subscribe to the ones you love, or send a tip when something hits.</p>
        <div class="lead-cta">
          <a class="btn btn-orange btn-lg" href="#early">Get early access</a>
        </div>
      </div>
    </div>
    <div class="lead-subs" id="videos">
      <div class="sub-card"><div class="sub-thumb tone-violet">${ICONS.video}<span class="tag">Videos</span></div><p>Long videos with subscriber-only cuts</p></div>
      <div class="sub-card"><div class="sub-thumb tone-orange">${ICONS.video.replace('#FFFFFF', '#1C1633')}<span class="tag">Shorts</span></div><p>Quick shorts from the creators you follow</p></div>
      <div class="sub-card"><div class="sub-thumb tone-ink">${ICONS.video}<span class="tag">Members</span></div><p>Behind-the-scenes extras for subscribers</p></div>
    </div>
  </section>

  <aside class="col col-3 side" aria-label="Get involved">
    <section class="module weather" id="weather" aria-labelledby="weather-title" data-weather>
      <h2 class="module-title" id="weather-title">Weather</h2>
      <p class="wx-place" data-wx-place>Finding your local forecast…</p>
      <div class="wx-now" data-wx-now hidden>
        <span class="wx-icon" data-wx-icon aria-hidden="true"></span>
        <div><p class="wx-temp" data-wx-temp></p><p class="wx-short" data-wx-short></p></div>
      </div>
      <ul class="wx-next" data-wx-next hidden></ul>
      <p class="fine wx-credit">Forecast from the National Weather Service. US locations only.</p>
    </section>
    <div class="module" id="early">
      <h2 class="module-title">Fans: get in early</h2>
      <p class="module-text">Hear when Modyrn Pulse opens, and be first to follow new creators.</p>
      <form class="stack-form" action="/api/subscribe" method="post" data-ajax novalidate>
        <div class="field"><label for="e-email">Email address</label><input class="input" id="e-email" name="email" type="email" required maxlength="254" autocomplete="email" placeholder="you@example.com"></div>
        <div class="hp" aria-hidden="true"><label for="e-website">Leave this empty</label><input id="e-website" name="website" tabindex="-1" autocomplete="off"></div>
        <input type="hidden" name="source" value="early-access">
        <button class="btn btn-accent btn-block" type="submit">Get early access</button>
        <p class="form-msg" role="status" aria-live="polite" data-msg></p>
        <p class="fine">${consent}</p>
      </form>
    </div>
  </aside>

  ${MODULES.map((m) => `<section class="col col-4 module" id="${m.id}" aria-labelledby="${m.id}-title">
    <h2 class="module-title" id="${m.id}-title">${m.title} <span class="soon">Coming soon</span></h2>
    <div class="module-art tone-${m.tone}">${ICONS[m.icon]}</div>
    <p class="module-text">${esc(m.text)}</p>
  </section>`).join('\n  ')}

  <section class="col col-12 module scores" id="scores" aria-labelledby="scores-title" data-scores>
    <div class="scores-head">
      <h2 class="module-title" id="scores-title">Scores</h2>
      <div class="league-tabs" role="tablist" aria-label="League">
        ${Object.entries(LEAGUES).map(([id, l], i) => `<button type="button" role="tab" id="tab-${id}" aria-controls="games-panel" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-league="${id}">${esc(l.label)}</button>`).join('')}
      </div>
    </div>
    <div id="games-panel" role="tabpanel" aria-labelledby="tab-nfl">
      <p class="scores-status" data-scores-status aria-live="polite">Loading scores…</p>
      <ul class="games" data-games></ul>
    </div>
    <p class="fine">Today’s games. Scores refresh about every 15 minutes. Data from API-SPORTS.</p>
  </section>
</div>`;
  return page({ path: '/', body, home: true });
}

function applyPage() {
  const body = `<div class="wrap portal">
${APPLY}</div>`;
  return page({ title: 'Apply as a creator', description: 'Apply to be one of the first creators on Modyrn Pulse.', path: '/apply/', body });
}
const APPLY = `  <section class="col col-12 module apply" id="apply" aria-labelledby="apply-title">
    <div class="apply-intro">
      <h2 class="module-title big" id="apply-title">Be one of the first creators</h2>
      <p class="module-text">We’re opening Modyrn Pulse to a small group of creators first. Tell us what you make and we’ll be in touch when creator accounts open.</p>
    </div>
    <form class="apply-form" action="/api/apply" method="post" data-ajax novalidate>
      <div class="field"><label for="a-name">Your name or creator name</label><input class="input" id="a-name" name="name" required maxlength="100" autocomplete="name"></div>
      <div class="field"><label for="a-email">Email</label><input class="input" id="a-email" name="email" type="email" required maxlength="254" autocomplete="email"></div>
      <fieldset class="checks full"><legend>What do you make?</legend>
        ${CREATOR_TYPES.map((t) => `<label class="check"><input type="checkbox" name="types" value="${esc(t)}"><span>${esc(t)}</span></label>`).join('\n        ')}
      </fieldset>
      <div class="field full"><label for="a-link">Link to your work <span class="opt">(optional)</span></label><input class="input" id="a-link" name="link" type="url" maxlength="300" placeholder="https://"></div>
      <div class="field full"><label for="a-about">Tell us about what you make <span class="opt">(optional)</span></label><textarea class="input" id="a-about" name="about" rows="4" maxlength="1500"></textarea></div>
      <div class="hp" aria-hidden="true"><label for="a-website">Leave this empty</label><input id="a-website" name="website" tabindex="-1" autocomplete="off"></div>
      <div class="full apply-actions">
        <button class="btn btn-accent btn-lg" type="submit">Send application</button>
        <p class="form-msg" role="status" aria-live="polite" data-msg></p>
      </div>
      <p class="fine full">${consent}</p>
    </form>
  </section>
`;

const simple = (path, kicker, title, text, cta = '<a class="btn btn-light btn-lg" href="/">Back home</a>') => page({
  title: kicker, path,
  body: `<div class="wrap simple"><div class="lead-card"><div class="lead-media"><span class="tag tag-orange">${esc(kicker)}</span><h1 class="lead-title">${title}</h1><p class="lead-text">${esc(text)}</p><div class="lead-cta">${cta}</div></div></div></div>`,
});

function write(path, html) {
  mkdirSync(join(OUT, path), { recursive: true });
  writeFileSync(join(OUT, path, 'index.html'), html);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync(join(ROOT, 'public'), OUT, { recursive: true });
cpSync(join(ROOT, 'src/styles.css'), join(OUT, 'styles.css'));
cpSync(join(ROOT, 'src/app.js'), join(OUT, 'app.js'));

const urls = ['/'];
write('/', home());
write('/apply/', applyPage());
urls.push('/apply/');
write('/applied/', simple('/applied/', 'Application received', 'Thanks, we’ve got your application.', 'We’ll email you when creator accounts open on Modyrn Pulse.'));
write('/subscribed/', simple('/subscribed/', 'Early access', 'You’re on the list.', 'We’ll email you when Modyrn Pulse opens.'));
for (const l of legal) {
  const path = `/${l.slug}/`;
  write(path, page({ title: l.title, path, description: `${l.title} for ${site.name}.`, body: `<div class="wrap"><div class="module prose"><h1>${esc(l.title)}</h1>${l.html}</div></div>` }));
  urls.push(path);
}
writeFileSync(join(OUT, '404.html'), simple('/404', '404', 'This page doesn’t exist.', 'It may have moved while Modyrn Pulse gets ready for creators.', '<a class="btn btn-orange btn-lg" href="/">Back home</a>'));

const today = new Date().toISOString().slice(0, 10);
writeFileSync(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${site.url}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`);

// AI assistants and AI training crawlers are asked to stay out. Regular search engines are allowed.
const AI_BOTS = ['GPTBot', 'ChatGPT-User', 'OAI-SearchBot', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'anthropic-ai',
  'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Bytespider', 'meta-externalagent',
  'Meta-ExternalFetcher', 'Amazonbot', 'cohere-ai', 'Diffbot', 'DuckAssistBot', 'MistralAI-User', 'YouBot', 'Timpibot'];
writeFileSync(join(OUT, 'robots.txt'), `${AI_BOTS.map((b) => `User-agent: ${b}`).join('\n')}
Disallow: /

User-agent: *
Allow: /
Disallow: /applied/
Disallow: /subscribed/

Sitemap: ${site.url}/sitemap.xml
`);

console.log(`Built ${urls.length + 2} pages into dist/`);
