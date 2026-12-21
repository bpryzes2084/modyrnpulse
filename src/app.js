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
