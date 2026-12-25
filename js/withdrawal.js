/* Withdrawing from a contract within 14 days, as Article 6.228-10 of the Civil Code (parts 11–15) wants it: three fields, a separate
   confirmation, and an acknowledgement by email with the statement, its date and time.
   The function manage-booking of the booking system cancels the visit when the number and the address fit one, tells us, and sends the
   acknowledgement. When it does not answer, the visitor gets a ready email instead, so that nobody is ever left unable to withdraw. */
(function () {
  'use strict';

  var ENDPOINT = 'https://ddhhhieitupjixynjrry.supabase.co/functions/v1/manage-booking';
  var SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_E-TFw7kuSofnw-xDmBk54w_0Ld0HTyC';
  var ADDRESS = 'info@checkauto.lt';
  var page = document.querySelector('[data-withdrawal]');
  if (!page) return;

  var find = function (selector) { return page.querySelector(selector); };
  var form = find('[data-withdrawal-form]');
  var fields = [form.elements.name, form.elements.booking, form.elements.email];
  var confirmButton = find('[data-withdrawal-confirm]');
  var copyButton = find('[data-withdrawal-copy]');
  var operation = null; // the same statement sent twice stays one statement
  var receivedAt = null;
  var visitAt = null; // the visit that was cancelled with it

  function value(field) { return field.value.replace(/\s+/g, ' ').trim(); }

  function isValid(field) {
    return field.type === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value(field)) : value(field) !== '';
  }

  function check(field) {
    var valid = isValid(field), error = document.getElementById(field.id + '-error'), help = document.getElementById(field.id + '-help');
    if (valid) field.removeAttribute('aria-invalid'); else field.setAttribute('aria-invalid', 'true');
    error.hidden = valid;
    if (help) help.hidden = !valid; // the error says the same
    if (!valid || help) field.setAttribute('aria-describedby', valid ? help.id : error.id); else field.removeAttribute('aria-describedby');
    return valid;
  }

  function show(name) {
    page.querySelectorAll('[data-view]').forEach(function (view) { view.hidden = view.dataset.view !== name; });
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (name === 'form') fields[0].focus({ preventScroll: true });
    else find('[data-view="' + name + '"] h2').focus({ preventScroll: true });
  }

  /* The statement as it is sent: the words on the page and what was filled in */
  function statement() {
    var box = find('[data-statement]');
    return [box.querySelector('p').textContent].concat(Array.prototype.map.call(box.querySelectorAll('dl > div'), function (row) {
      return row.querySelector('dt').textContent + ': ' + row.querySelector('dd').textContent;
    })).join('\n');
  }

  function language() { return window.checkautoI18n ? window.checkautoI18n.getLanguage() : 'lt'; }

  function draw() {
    if (receivedAt) {
      find('[data-received]').textContent = new Intl.DateTimeFormat(language() === 'en' ? 'en-GB' : 'lt-LT', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Vilnius' }).format(receivedAt);
    }
    find('[data-visit-cancelled]').hidden = !visitAt;
    if (visitAt) find('[data-visit-at]').textContent = new Intl.DateTimeFormat(language() === 'en' ? 'en-GB' : 'lt-LT', { weekday: 'long', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Vilnius' }).format(visitAt);
    var letter = find('[data-letter]');
    letter.textContent = '';
    Array.prototype.forEach.call(find('[data-statement]').children, function (part) { letter.appendChild(part.cloneNode(true)); });
    find('[data-withdrawal-mail]').href = 'mailto:' + ADDRESS + '?subject=' + encodeURIComponent(find('[data-withdrawal-subject]').textContent) + '&body=' + encodeURIComponent(statement());
  }

  function busy(isBusy) {
    confirmButton.disabled = isBusy;
    confirmButton.setAttribute('aria-busy', String(isBusy));
    confirmButton.children[0].hidden = isBusy;
    confirmButton.children[1].hidden = !isBusy;
  }

  function newId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, function (c) {
      return (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16);
    });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var wrong = fields.filter(function (field) { return !check(field); });
    if (wrong.length) return wrong[0].focus();
    page.querySelectorAll('[data-value]').forEach(function (place) { place.textContent = value(form.elements[place.dataset.value]); });
    operation = newId();
    draw();
    show('check');
  });

  fields.forEach(function (field) {
    field.addEventListener('input', function () { if (field.hasAttribute('aria-invalid')) check(field); });
  });

  find('[data-withdrawal-change]').addEventListener('click', function () { show('form'); });

  confirmButton.addEventListener('click', async function () {
    if (confirmButton.disabled) return;
    busy(true);
    try {
      var response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'withdraw', operationId: operation, name: value(fields[0]), booking: value(fields[1]), email: value(fields[2]),
          website: form.elements.website.value, language: language()
        }),
        signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined
      });
      var answer = await response.json();
      if (!response.ok || !answer.receivedAt) throw Error(answer.error || response.status);
      receivedAt = new Date(answer.receivedAt);
      visitAt = answer.cancelled && answer.startAt ? new Date(answer.startAt) : null;
      draw();
      show('done');
    } catch (_) {
      show('mail');
    }
    busy(false);
  });

  copyButton.addEventListener('click', async function () {
    try {
      await navigator.clipboard.writeText(statement());
      copyButton.children[0].hidden = true;
      copyButton.children[1].hidden = false;
      setTimeout(function () { copyButton.children[0].hidden = false; copyButton.children[1].hidden = true; }, 2500);
    } catch (_) {
      var range = document.createRange();
      range.selectNodeContents(find('[data-letter]'));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    }
  });

  window.addEventListener('checkauto:languagechange', draw);

  /* Links in our emails bring the number along: /sutarties-atsisakymas/?nr=CA-261225-1A2B3C */
  var number = new URLSearchParams(window.location.search).get('nr');
  if (number && !fields[1].value) fields[1].value = number.slice(0, 200);
})();
