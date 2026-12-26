// Withdrawing from a contract within 14 days, as Article 6.228-10 of the Civil Code (parts 11–15) wants it: three
// fields, a separate confirmation, and an acknowledgement by email with the statement, its date and time. The function
// manage-booking of the booking system cancels the visit when the number and the address fit one, tells us, and sends
// the acknowledgement. When it does not answer, the visitor gets a ready email instead, so that nobody is ever left
// unable to withdraw.
(function () {
  'use strict';

  const system = window.checkautoBookingSystem;
  const ADDRESS = 'info@checkauto.lt';
  const page = document.querySelector('[data-withdrawal]');
  if (!page) return;

  const find = selector => page.querySelector(selector);
  const form = find('[data-withdrawal-form]');
  const fields = [form.elements.name, form.elements.booking, form.elements.email];
  const confirmButton = find('[data-withdrawal-confirm]');
  const copyButton = find('[data-withdrawal-copy]');
  let operation = null; // the same statement sent twice stays one statement
  let receivedAt = null;
  let visitAt = null; // the visit that was cancelled with it

  function value(field) {
    return field.value.replace(/\s+/g, ' ').trim();
  }

  function isValid(field) {
    return field.type === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value(field)) : value(field) !== '';
  }

  function check(field) {
    const valid = isValid(field);
    const error = document.getElementById(`${field.id}-error`);
    const help = document.getElementById(`${field.id}-help`);
    if (valid) field.removeAttribute('aria-invalid');
    else field.setAttribute('aria-invalid', 'true');
    error.hidden = valid;
    if (help) help.hidden = !valid; // the error says the same
    if (!valid || help) field.setAttribute('aria-describedby', valid ? help.id : error.id);
    else field.removeAttribute('aria-describedby');
    return valid;
  }

  function show(name) {
    page.querySelectorAll('[data-view]').forEach(view => {
      view.hidden = view.dataset.view !== name;
    });
    scrollTo({ top: 0, behavior: 'instant' });
    if (name === 'form') fields[0].focus({ preventScroll: true });
    else find(`[data-view="${name}"] h2`).focus({ preventScroll: true });
  }

  // The statement as it is sent: the words on the page and what was filled in
  function statement() {
    const box = find('[data-statement]');
    const rows = [...box.querySelectorAll('dl > div')].map(
      row => `${row.querySelector('dt').textContent}: ${row.querySelector('dd').textContent}`
    );
    return [box.querySelector('p').textContent, ...rows].join('\n');
  }

  function language() {
    return window.checkautoI18n ? window.checkautoI18n.getLanguage() : 'lt';
  }

  function draw() {
    if (receivedAt) {
      find('[data-received]').textContent = new Intl.DateTimeFormat(language() === 'en' ? 'en-GB' : 'lt-LT', {
        dateStyle: 'long',
        timeStyle: 'short',
        timeZone: 'Europe/Vilnius'
      }).format(receivedAt);
    }
    find('[data-visit-cancelled]').hidden = !visitAt;
    if (visitAt)
      find('[data-visit-at]').textContent = new Intl.DateTimeFormat(language() === 'en' ? 'en-GB' : 'lt-LT', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Vilnius'
      }).format(visitAt);
    const letter = find('[data-letter]');
    letter.textContent = '';
    [...find('[data-statement]').children].forEach(part => {
      letter.append(part.cloneNode(true));
    });
    find('[data-withdrawal-mail]').href =
      `mailto:${ADDRESS}?subject=${encodeURIComponent(find('[data-withdrawal-subject]').textContent)}&body=${encodeURIComponent(statement())}`;
  }

  function busy(isBusy) {
    confirmButton.disabled = isBusy;
    confirmButton.setAttribute('aria-busy', String(isBusy));
    confirmButton.children[0].hidden = isBusy;
    confirmButton.children[1].hidden = !isBusy;
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const wrong = fields.filter(field => !check(field));
    if (wrong.length) return wrong[0].focus();
    page.querySelectorAll('[data-value]').forEach(place => {
      place.textContent = value(form.elements[place.dataset.value]);
    });
    operation = system.newId();
    draw();
    show('check');
  });

  fields.forEach(field => {
    field.addEventListener('input', () => {
      if (field.hasAttribute('aria-invalid')) check(field);
    });
  });

  find('[data-withdrawal-change]').addEventListener('click', () => {
    show('form');
  });

  confirmButton.addEventListener('click', async () => {
    if (confirmButton.disabled) return;
    busy(true);
    try {
      const response = await fetch(system.address('manage-booking'), {
        method: 'POST',
        headers: system.headers,
        body: JSON.stringify({
          action: 'withdraw',
          operationId: operation,
          name: value(fields[0]),
          booking: value(fields[1]),
          email: value(fields[2]),
          website: form.elements.website.value,
          language: language()
        }),
        signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined
      });
      const answer = await response.json();
      if (!response.ok || !answer.receivedAt) throw new Error(answer.error || response.status);
      receivedAt = new Date(answer.receivedAt);
      visitAt = answer.cancelled && answer.startAt ? new Date(answer.startAt) : null;
      draw();
      show('done');
    } catch {
      show('mail');
    }
    busy(false);
  });

  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(statement());
      copyButton.children[0].hidden = true;
      copyButton.children[1].hidden = false;
      setTimeout(() => {
        copyButton.children[0].hidden = false;
        copyButton.children[1].hidden = true;
      }, 2500);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(find('[data-letter]'));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    }
  });

  window.addEventListener('checkauto:languagechange', draw);

  // Links in our emails bring the number along: /sutarties-atsisakymas/?nr=CA-261225-1A2B3C
  const number = new URLSearchParams(location.search).get('nr');
  if (number && !fields[1].value) fields[1].value = number.slice(0, 200);
})();
