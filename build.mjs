// Builds the pre-launch Modyrn Pulse site into ./dist. No dependencies: run `node build.mjs`.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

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

const logo = `<svg aria-hidden="true" width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="#C8F135" stroke-width="2" stroke-linecap="round"><circle cx="14" cy="14" r="12"/><circle cx="14" cy="14" r="7"/><circle cx="14" cy="14" r="2.5"/></svg>`;
const lock = `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;

function page({ title, description = site.description, path, body, home = false }) {
  const url = site.url + path;
  const fullTitle = title ? `${title} · ${site.name}` : `${site.name}: independent videos, music, podcasts and writing`;
  const nav = (p) => (home ? p : `/${p}`);
  const footerLinks = [
    `<a href="${nav('#apply')}">Apply as a creator</a>`,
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
<meta name="theme-color" content="#0D0C12">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="/styles.css?v=${ver}">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <nav class="site-nav" aria-label="Main">
    <a class="brand" href="/">${logo}<span>Modyrn <em>Pulse</em></span></a>
    <div class="nav-links">
      <a class="hide-sm" href="${nav('#how')}">How it works</a>
      <a class="hide-sm" href="${nav('#creators')}">For creators</a>
      <a class="hide-sm" href="${nav('#early')}">Early access</a>
      <a class="btn btn-accent" href="${nav('#apply')}">Apply as a creator</a>
    </div>
  </nav>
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

const TYPES = [
  { label: 'Videos & shorts', ratio: '16 / 9', tint: '#2B2440', text: 'Long videos and quick shorts, with subscriber-only cuts.' },
  { label: 'Music', ratio: '16 / 9', tint: '#1F3324', text: 'New tracks, demos and early releases for supporters.' },
  { label: 'Podcasts', ratio: '16 / 9', tint: '#3A2228', text: 'Episodes, bonus shows and ad-free feeds.' },
  { label: 'Writing', ratio: '16 / 9', tint: '#1E2C3A', text: 'Essays, stories and posts, some for subscribers only.' },
];

function home() {
  const body = `
<section class="wrap hero">
  <div class="hero-main">
    <p class="eyebrow">Coming soon · Videos · Music · Podcasts · Writing</p>
    <h1 class="display">Find creators worth<br><em>getting lost in.</em></h1>
    <p class="lede">Modyrn Pulse is a new home for independent videos, music, podcasts and writing. Subscribe to the creators you love, or send a tip when something hits.</p>
  </div>
  <div class="hero-cta">
    <a class="btn btn-accent btn-lg" href="#apply">Apply as a creator <span aria-hidden="true">→</span></a>
    <a class="btn btn-ghost btn-lg" href="#early">Get early access</a>
  </div>
</section>

<section class="wrap section" aria-labelledby="types-title">
  <div class="section-head"><h2 class="h2" id="types-title">What you’ll find here</h2></div>
  <div class="grid">
    ${TYPES.map((t, i) => `<div class="card">
      <div class="thumb" style="aspect-ratio:${t.ratio};background:${t.tint}">
        <span class="badge">${esc(t.label)}</span>
        ${i % 2 === 0 ? `<span class="badge badge-lock">${lock}Subscribers</span>` : ''}
      </div>
      <div class="card-body"><h3>${esc(t.label)}</h3><p>${esc(t.text)}</p></div>
    </div>`).join('\n    ')}
  </div>
</section>

<section id="how" class="wrap section" aria-labelledby="how-title">
  <div class="section-head"><h2 class="h2" id="how-title">How it works</h2></div>
  <ol class="steps-grid">
    <li><span class="n">01</span><h3>Follow creators</h3><p>Find independent creators across videos, music, podcasts and writing.</p></li>
    <li><span class="n">02</span><h3>Subscribe or tip</h3><p>Back a creator with a monthly subscription, or send a one-time tip.</p></li>
    <li><span class="n">03</span><h3>Unlock more</h3><p>Subscribers get the creator’s members-only posts. Cancel anytime.</p></li>
  </ol>
</section>

<section id="creators" class="band" aria-labelledby="cr-title">
  <div class="wrap band-inner">
    <div class="band-lead">
      <p class="eyebrow">For creators</p>
      <h2 class="h2 big" id="cr-title">Get paid for<br><em>what you make.</em></h2>
      <a class="btn btn-accent btn-lg" href="#apply">Apply as a creator</a>
    </div>
    <div class="features">
      <div class="feature"><span class="n">01</span><h3>Monthly subscriptions</h3><p>Set your own price. Subscribers unlock your members-only posts.</p></div>
      <div class="feature"><span class="n">02</span><h3>Tips</h3><p>Fans can say thanks on any post, subscribed or not.</p></div>
      <div class="feature"><span class="n">03</span><h3>Payouts to your bank</h3><p>Your earnings are paid out to your own bank account.</p></div>
    </div>
  </div>
</section>

<section id="apply" class="wrap section form-section" aria-labelledby="apply-title">
  <div class="form-intro">
    <p class="eyebrow">Creator applications</p>
    <h2 class="h2" id="apply-title">Be one of the first<br><em>creators.</em></h2>
    <p class="lede">We’re opening Modyrn Pulse to a small group of creators first. Tell us what you make and we’ll be in touch when creator accounts open.</p>
  </div>
  <form class="panel-form" action="/api/apply" method="post" data-ajax novalidate>
    <div class="field"><label for="a-name">Your name or creator name</label><input class="input" id="a-name" name="name" required maxlength="100" autocomplete="name"></div>
    <div class="field"><label for="a-email">Email</label><input class="input" id="a-email" name="email" type="email" required maxlength="254" autocomplete="email"></div>
    <fieldset class="checks"><legend>What do you make?</legend>
      ${CREATOR_TYPES.map((t) => `<label class="check"><input type="checkbox" name="types" value="${esc(t)}"><span>${esc(t)}</span></label>`).join('\n      ')}
    </fieldset>
    <div class="field"><label for="a-link">Link to your work <span class="opt">(optional)</span></label><input class="input" id="a-link" name="link" type="url" maxlength="300" placeholder="https://"></div>
    <div class="field"><label for="a-about">Tell us about what you make <span class="opt">(optional)</span></label><textarea class="input" id="a-about" name="about" rows="4" maxlength="1500"></textarea></div>
    <div class="hp" aria-hidden="true"><label for="a-website">Leave this empty</label><input id="a-website" name="website" tabindex="-1" autocomplete="off"></div>
    <button class="btn btn-accent btn-lg" type="submit">Send application</button>
    <p class="form-msg" role="status" aria-live="polite" data-msg></p>
    <p class="fine">${consent}</p>
  </form>
</section>

<section id="early" class="band" aria-labelledby="early-title">
  <div class="wrap band-inner">
    <div class="band-lead">
      <p class="eyebrow">For fans</p>
      <h2 class="h2" id="early-title">Get in <em>early.</em></h2>
      <p class="lede">Hear when Modyrn Pulse opens, and be first to follow new creators.</p>
    </div>
    <form class="signup" action="/api/subscribe" method="post" data-ajax novalidate>
      <div class="field"><label for="e-email">Email address</label><input class="input" id="e-email" name="email" type="email" required maxlength="254" autocomplete="email" placeholder="you@example.com"></div>
      <div class="hp" aria-hidden="true"><label for="e-website">Leave this empty</label><input id="e-website" name="website" tabindex="-1" autocomplete="off"></div>
      <input type="hidden" name="source" value="early-access">
      <button class="btn btn-accent" type="submit">Get early access</button>
      <p class="form-msg" role="status" aria-live="polite" data-msg></p>
      <p class="fine">${consent}</p>
    </form>
  </div>
</section>`;
  return page({ path: '/', body, home: true });
}

const thanks = (path, eyebrow, title, text) => page({
  title: eyebrow, path,
  body: `<section class="wrap hero"><div class="hero-main"><p class="eyebrow">${esc(eyebrow)}</p><h1 class="display">${title}</h1><p class="lede">${esc(text)}</p></div><div class="hero-cta"><a class="btn btn-ghost btn-lg" href="/">Back home</a></div></section>`,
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
write('/applied/', thanks('/applied/', 'Application received', 'Thanks, we’ve got<br><em>your application.</em>', 'We’ll email you when creator accounts open on Modyrn Pulse.'));
write('/subscribed/', thanks('/subscribed/', 'Early access', 'You’re on<br><em>the list.</em>', 'We’ll email you when Modyrn Pulse opens.'));
for (const l of legal) {
  const path = `/${l.slug}/`;
  write(path, page({ title: l.title, path, description: `${l.title} for ${site.name}.`, body: `<div class="wrap"><div class="prose"><h1>${esc(l.title)}</h1>${l.html}</div></div>` }));
  urls.push(path);
}
writeFileSync(join(OUT, '404.html'), page({
  title: 'Page not found', path: '/404',
  body: `<section class="wrap hero"><div class="hero-main"><p class="eyebrow">404</p><h1 class="display">This page<br><em>doesn’t exist.</em></h1><p class="lede">It may have moved while Modyrn Pulse gets ready for creators.</p></div><div class="hero-cta"><a class="btn btn-accent btn-lg" href="/">Back home</a></div></section>`,
}));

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
