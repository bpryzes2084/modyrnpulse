// Sends the creator application and early-access forms without leaving the page.
(function () {
  document.querySelectorAll('form[data-ajax]').forEach(function (form) {
    var msg = form.querySelector('[data-msg]');
    var btn = form.querySelector('button[type="submit"]');
    function say(text, bad) { msg.textContent = text; msg.classList.toggle('is-error', !!bad); }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      form.querySelectorAll('[aria-invalid]').forEach(function (el) { el.removeAttribute('aria-invalid'); });
      var bad = Array.prototype.filter.call(form.querySelectorAll('input, textarea'), function (el) { return !el.checkValidity(); });
      if (bad.length) {
        bad.forEach(function (el) { el.setAttribute('aria-invalid', 'true'); });
        bad[0].focus();
        say(bad[0].type === 'email' ? 'Please enter a valid email address.' : bad[0].type === 'url' ? 'Please enter a full link, starting with https://' : 'Please fill in the required fields.', true);
        return;
      }
      if (!window.fetch) { form.submit(); return; }
      btn.disabled = true; say('Sending…');
      fetch(form.action, { method: 'POST', body: new FormData(form), headers: { accept: 'application/json' } })
        .then(function (r) { return r.json().catch(function () { return { ok: false, message: 'Something went wrong. Please try again.' }; }); })
        .then(function (d) { say(d.message, !d.ok); if (d.ok) form.reset(); })
        .catch(function () { say('Couldn’t reach the server. Please try again.', true); })
        .then(function () { btn.disabled = false; });
    });
  });
})();

// Verse of the day: the page ships with John 3:16 and swaps in today's verse.
(function () {
  var box = document.querySelector('[data-verse]');
  if (!box || !window.fetch) return;
  var section = box.closest('section');
  section.setAttribute('aria-busy', 'true');
  fetch('/api/verse', { headers: { accept: 'application/json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (!d || !d.text) return;
      box.querySelector('[data-verse-text]').textContent = d.text;
      box.querySelector('[data-verse-ref]').textContent = d.reference;
      box.querySelector('[data-verse-tr]').textContent = d.translation || 'King James Version';
    })
    .catch(function () {})
    .then(function () { section.removeAttribute('aria-busy'); });
})();

// Local weather box (US National Weather Service, via the Worker).
(function () {
  var box = document.querySelector('[data-weather]');
  if (!box || !window.fetch) return;
  var $ = function (s) { return box.querySelector(s); };
  var S = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#1C1633" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  var ICON = {
    sun: '<svg ' + S + '><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon: '<svg ' + S + '><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
    cloud: '<svg ' + S + '><path d="M17.5 19H7a5 5 0 1 1 .9-9.9A6 6 0 0 1 19.5 11 4 4 0 0 1 17.5 19z"/></svg>',
    partly: '<svg ' + S + '><path d="M8 3v1.5M3.5 8H2M4.6 4.6l1 1"/><circle cx="8.5" cy="8.5" r="3"/><path d="M18 20H9a4 4 0 1 1 .8-7.9A5 5 0 0 1 19.6 14 3 3 0 0 1 18 20z"/></svg>',
    rain: '<svg ' + S + '><path d="M17.5 15H7a5 5 0 1 1 .9-9.9A6 6 0 0 1 19.5 7 4 4 0 0 1 17.5 15z"/><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/></svg>',
    snow: '<svg ' + S + '><path d="M17.5 14H7a5 5 0 1 1 .9-9.9A6 6 0 0 1 19.5 6 4 4 0 0 1 17.5 14z"/><path d="M8 18h.01M12 20h.01M16 18h.01M10 22h.01M14 22h.01"/></svg>',
    storm: '<svg ' + S + '><path d="M17.5 14H7a5 5 0 1 1 .9-9.9A6 6 0 0 1 19.5 6 4 4 0 0 1 17.5 14z"/><path d="M13 14l-3 4h4l-3 4"/></svg>',
    fog: '<svg ' + S + '><path d="M4 9h16M3 13h18M5 17h14"/></svg>'
  };
  function pick(p) {
    var s = (p.short || '').toLowerCase();
    if (/thunder|t-storm/.test(s)) return ICON.storm;
    if (/snow|flurr|sleet|ice|blizzard/.test(s)) return ICON.snow;
    if (/rain|shower|drizzle/.test(s)) return ICON.rain;
    if (/fog|haze|smoke|mist/.test(s)) return ICON.fog;
    if (/partly|mostly sunny|mostly clear/.test(s)) return ICON.partly;
    if (/cloud|overcast/.test(s)) return ICON.cloud;
    return p.day === false ? ICON.moon : ICON.sun;
  }
  function deg(p) { return p.temp + '°' + (p.unit || 'F'); }
  fetch('/api/weather', { headers: { accept: 'application/json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (!d || !d.available) {
        $('[data-wx-place]').textContent = d && d.reason === 'outside-us'
          ? 'Local weather is available for US locations only.'
          : 'Weather isn’t available right now. Try again later.';
        return;
      }
      var now = d.periods[0];
      $('[data-wx-place]').textContent = (d.place ? 'Near ' + d.place + ' · ' : '') + now.name;
      $('[data-wx-icon]').innerHTML = pick(now);
      $('[data-wx-temp]').textContent = deg(now);
      $('[data-wx-short]').textContent = now.short + (now.wind ? ' · Wind ' + now.wind : '');
      var list = $('[data-wx-next]');
      d.periods.slice(1).forEach(function (p) {
        var li = document.createElement('li');
        var a = document.createElement('strong'); a.textContent = p.name;
        var b = document.createElement('span'); b.textContent = deg(p) + ' · ' + p.short;
        li.appendChild(a); li.appendChild(b); list.appendChild(li);
      });
      $('[data-wx-now]').hidden = false;
      list.hidden = d.periods.length < 2;
    })
    .catch(function () { $('[data-wx-place]').textContent = 'Weather isn’t available right now. Try again later.'; });
})();

// Keep Verse of the day and Weather the same height on wide screens (they sit side by side at the top).
(function () {
  var a = document.querySelector('#verse');
  var b = document.querySelector('#weather');
  if (!a || !b) return;
  var wide = window.matchMedia('(min-width: 1081px)');
  var busy = false;
  function equalize() {
    if (busy) return;
    busy = true;
    a.style.minHeight = b.style.minHeight = '';
    if (wide.matches) {
      var h = Math.max(a.offsetHeight, b.offsetHeight) + 'px';
      a.style.minHeight = b.style.minHeight = h;
    }
    busy = false;
  }
  var mo = new MutationObserver(function () { window.requestAnimationFrame(equalize); });
  mo.observe(a, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
  mo.observe(b, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('resize', equalize);
  if (wide.addEventListener) wide.addEventListener('change', equalize);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(equalize);
  equalize();
})();

// Scores: league tabs and today's games.
(function () {
  var box = document.querySelector('[data-scores]');
  if (!box || !window.fetch) return;
  var tabs = Array.prototype.slice.call(box.querySelectorAll('[role="tab"]'));
  var panel = box.querySelector('[role="tabpanel"]');
  var status = box.querySelector('[data-scores-status]');
  var list = box.querySelector('[data-games]');
  var cache = {};
  var current = null;
  var MSG = {
    'not-configured': 'Scores are coming soon.',
    unavailable: 'Scores aren’t available right now. Check back shortly.',
    loading: 'Scores are updating. Check back in a minute.'
  };

  function timeOf(ms) {
    try { return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }); }
    catch (e) { return ''; }
  }
  function row(team, other, final) {
    var li = document.createElement('div');
    li.className = 'team';
    var won = final && team.score != null && other.score != null && team.score > other.score;
    if (won) li.className += ' won';
    var n = document.createElement('span'); n.className = 'team-name'; n.textContent = team.name;
    var s = document.createElement('span'); s.className = 'team-score'; s.textContent = team.score == null ? '' : team.score;
    li.appendChild(n); li.appendChild(s);
    return li;
  }
  function render(id, d) {
    if (id !== current) return;
    list.textContent = '';
    if (!d || !d.ok) { status.textContent = MSG[(d && d.reason)] || MSG.unavailable; return; }
    var name = d.label || id.toUpperCase();
    if (!d.games.length) { status.textContent = 'No ' + name + ' games today.'; return; }
    status.textContent = d.games.length + ' ' + name + ' game' + (d.games.length === 1 ? '' : 's') + ' today' + (d.stale ? ' (last update)' : '');
    d.games.forEach(function (g) {
      var li = document.createElement('li');
      li.className = 'game game-' + g.state;
      var top = document.createElement('p');
      top.className = 'game-status';
      top.textContent = g.state === 'pre' ? (g.start ? timeOf(g.start) : 'Scheduled')
        : g.state === 'final' ? (g.detail && !/finished/i.test(g.detail) ? g.detail : 'Final')
        : g.state === 'off' ? (g.detail || 'Postponed')
        : (g.detail || 'Live');
      if (g.state === 'live') { var dot = document.createElement('span'); dot.className = 'live-dot'; dot.setAttribute('aria-hidden', 'true'); top.prepend(dot); }
      li.appendChild(top);
      li.appendChild(row(g.away, g.home, g.state === 'final'));
      li.appendChild(row(g.home, g.away, g.state === 'final'));
      list.appendChild(li);
    });
  }
  function load(id) {
    current = id;
    tabs.forEach(function (t) {
      var on = t.dataset.league === id;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (on) panel.setAttribute('aria-labelledby', t.id);
    });
    if (cache[id] && Date.now() - cache[id].at < 120000) { render(id, cache[id].d); return; }
    list.textContent = '';
    status.textContent = 'Loading scores…';
    fetch('/api/scores?league=' + id, { headers: { accept: 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (d) { cache[id] = { at: Date.now(), d: d }; render(id, d); })
      .catch(function () { render(id, null); });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { load(t.dataset.league); });
    t.addEventListener('keydown', function (e) {
      var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
      if (j === null) return;
      e.preventDefault();
      var next = tabs[(j + tabs.length) % tabs.length];
      next.focus(); next.scrollIntoView({ block: 'nearest', inline: 'nearest' }); load(next.dataset.league);
    });
  });
  load(tabs[0].dataset.league);
  setInterval(function () { if (!document.hidden && current) { delete cache[current]; load(current); } }, 5 * 60000);
})();
