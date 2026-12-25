/* "Mano vizitas": the customer changes the time of a visit or cancels it.
   The link in our emails brings the visit's key along (?v=…); without it the number and the email address find the visit.
   The function manage-booking of the booking system does the work and sends the emails. */
(function () {
  'use strict';

  var ENDPOINT = 'https://ddhhhieitupjixynjrry.supabase.co/functions/v1/manage-booking';
  var MESSAGES = {
    lt: {
      time: 'Laikas', car: 'Automobilis', place: 'Vieta', service: 'Paslauga', number: 'Numeris',
      full_inspection: 'Išsami patikra', computer_diagnostics: 'Kompiuterinė diagnostika',
      confirmed: 'Patvirtintas. Atvyksime nurodytu laiku.',
      pending: 'Laukia patvirtinimo. Atsakysime el. paštu {when}.',
      started: 'Vizito laikas jau prasidėjo. Jei kas pasikeitė, paskambinkite.',
      completed: 'Patikra atlikta.',
      rejected: 'Šio laiko patvirtinti negalėjome.',
      expired: 'Užklausa nebuvo patvirtinta, todėl laikas nebegalioja.',
      moved: 'Laikas pakeistas. Patvirtinimą siunčiame adresu {email}.',
      movedPending: 'Laikas pakeistas. Atsakysime el. paštu {when}.',
      late: 'Iki vizito liko mažiau nei 2 valandos, todėl dėl kito laiko paskambinkite.',
      often: 'Laiką jau keitėte kelis kartus. Dėl kito laiko paskambinkite.',
      cancelContract: 'Priežasties nurodyti nereikia. Atšaukdami vizitą kartu atsisakote ir paslaugų sutarties.',
      cancelRequest: 'Priežasties nurodyti nereikia.',
      paid: 'Sumokėjote {sum}. Pinigus grąžinsime ne vėliau kaip per 14 dienų.',
      refund: 'Sumokėtus {sum} grąžinsime ne vėliau kaip iki {day}.',
      cancelled: 'Vizitas atšauktas',
      cancelledAt: 'Atšaukta {when}. Patvirtinimą siunčiame adresu {email}.',
      cancelledBefore: 'Atšaukta {when}.',
      cancelledByUs: 'Šį vizitą atšaukėme mes. Daugiau rasite mūsų laiške.',
      yours: 'Jūsų vizitas',
      notFound: 'Tokio vizito neradome. Patikrinkite numerį ir el. pašto adresą.',
      badLink: 'Nuoroda neveikia. Įveskite numerį ir el. paštą, ir vizitą rasime.',
      tooMany: 'Per daug bandymų. Pabandykite vėliau arba paskambinkite.',
      connection: 'Nepavyko susisiekti su rezervacijos sistema. Patikrinkite interneto ryšį ir bandykite dar kartą.',
      changed: 'Vizito būsena pasikeitė. Štai kaip yra dabar.'
    },
    en: {
      time: 'Time', car: 'Car', place: 'Place', service: 'Service', number: 'Number',
      full_inspection: 'Full inspection', computer_diagnostics: 'Computer diagnostics',
      confirmed: 'Confirmed. We’ll come at this time.',
      pending: 'Waiting to be confirmed. We’ll answer by email {when}.',
      started: 'The visit has already begun. If anything has changed, call us.',
      completed: 'The inspection is done.',
      rejected: 'We could not confirm this time.',
      expired: 'The request was not confirmed, so the time is no longer valid.',
      moved: 'The time is changed. The confirmation is on its way to {email}.',
      movedPending: 'The time is changed. We’ll answer by email {when}.',
      late: 'Less than 2 hours are left until the visit, so call us about another time.',
      often: 'You have changed the time several times. Call us about another time.',
      cancelContract: 'You don’t have to give a reason. By cancelling the visit you also withdraw from the service contract.',
      cancelRequest: 'You don’t have to give a reason.',
      paid: 'You paid {sum}. We’ll refund it within 14 days at the latest.',
      refund: 'We’ll refund the {sum} you paid by {day} at the latest.',
      cancelled: 'Visit cancelled',
      cancelledAt: 'Cancelled on {when}. The confirmation is on its way to {email}.',
      cancelledBefore: 'Cancelled on {when}.',
      cancelledByUs: 'We cancelled this visit. You will find more in our email.',
      yours: 'Your visit',
      notFound: 'We could not find this visit. Check the number and the email address.',
      badLink: 'The link does not work. Enter the number and your email, and we’ll find the visit.',
      tooMany: 'Too many attempts. Try again later or call us.',
      connection: 'Could not connect to the booking system. Check your internet connection and try again.',
      changed: 'The visit has changed. This is how it is now.'
    }
  };

  var page = document.querySelector('[data-my-visit]');
  if (!page) return;
  var times = window.checkautoCalendar;
  var find = function (selector) { return page.querySelector(selector); };
  var all = function (selector) { return Array.prototype.slice.call(page.querySelectorAll(selector)); };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var form = find('[data-visit-form]');
  var formError = find('[data-visit-error]');
  var moveButton = find('[data-visit-move]');
  var cancelButton = find('[data-visit-cancel-yes]');
  var key = '';
  var visit = null;
  var news = ''; // what has just happened
  var shown = 'find';
  var chosen = null;
  var operation = null; // the same press sent twice stays one
  var loadedAt = 0;

  /* A Lithuanian date ends with a full stop of its own. */
  function message(name, values) {
    return MESSAGES[times.language()][name].replace(/\{(\w+)\}/g, function (_, part) { return values[part]; }).replace(/\.\.$/, '.');
  }

  /* "gruodžio 27 d., sekmadienis, 10:00", inside a sentence */
  function inSentence(value) {
    var text = times.formatVisit(value);
    return times.language() === 'en' ? text : text.charAt(0).toLowerCase() + text.slice(1);
  }

  function money(cents) {
    return new Intl.NumberFormat(times.locale(), { style: 'currency', currency: 'EUR', minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
  }

  /* "gruodžio 29 d., 14:32", inside a sentence */
  function moment(value) {
    return new Intl.DateTimeFormat(times.locale(), { month: 'long', day: 'numeric', timeZone: 'Europe/Vilnius' }).format(new Date(value)) + ', ' + times.formatTime(value);
  }

  function newId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, function (digit) {
      return (digit ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (digit / 4)))).toString(16);
    });
  }

  /* Fails with the code the booking system gives, or without one when there was no answer. */
  async function ask(body) {
    var response = await fetch(ENDPOINT, {
      method: 'POST', headers: times.headers(), cache: 'no-store', body: JSON.stringify(body),
      signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined
    });
    var answer = await response.json().catch(function () { return {}; });
    if (response.ok && answer.visit) return answer;
    throw Object.assign(new Error('booking system'), { code: response.status === 429 ? 'tooMany' : answer.code || '' });
  }

  function busy(button, isBusy) {
    button.disabled = isBusy;
    button.setAttribute('aria-busy', String(isBusy));
    button.children[0].hidden = isBusy;
    button.children[1].hidden = !isBusy;
  }

  /* ---------- What is on the screen ---------- */

  /* Changing and cancelling are places in the browser's history, so that the phone's own Back leads to the visit. */
  function show(name, isFromHistory) {
    if (!isFromHistory && (name === 'change' || name === 'cancel') && shown !== name) {
      try { history[shown === 'visit' ? 'pushState' : 'replaceState']({ view: name }, ''); } catch (_) {}
    }
    shown = name;
    all('[data-view]').forEach(function (view) { view.hidden = view.dataset.view !== name; });
    window.scrollTo({ top: 0, behavior: 'instant' });
    var title = find('[data-view="' + name + '"] h2');
    if (title && name !== 'loading') title.focus({ preventScroll: true });
  }

  /* After the last step the history ends with the visit again: Back leaves the page instead of asking once more. */
  function finish() {
    if (history.state && history.state.view) { ignoreBack = true; history.back(); }
    render();
    show('visit', true);
  }
  var ignoreBack = false;

  function values(list, names) {
    list.textContent = '';
    var texts = {
      time: times.formatVisit(visit.startAt), car: visit.vehicle, place: visit.location,
      service: MESSAGES[times.language()][visit.serviceCode] || '', number: visit.reference
    };
    names.forEach(function (name) {
      if (!texts[name]) return;
      var row = document.createElement('div'), label = document.createElement('dt'), value = document.createElement('dd');
      label.textContent = message(name);
      value.textContent = texts[name];
      row.append(label, value);
      list.append(row);
    });
  }

  function statusText() {
    if (visit.status === 'cancelled') {
      if (!visit.cancelledByCustomer) return message('cancelledByUs');
      return message(news === 'cancelled' ? 'cancelledAt' : 'cancelledBefore', { when: moment(visit.cancelledAt), email: visit.emailHint });
    }
    if ((visit.status === 'confirmed' || visit.status === 'pending') && new Date(visit.startAt) <= Date.now()) return message(visit.status === 'confirmed' ? 'started' : 'expired');
    return message(visit.status, { when: visit.answerBy ? times.formatDeadline(visit.answerBy) : '' });
  }

  function render() {
    if (!visit) return;
    var isActive = visit.canCancel || visit.canChange;
    var isOver = visit.status === 'cancelled' || visit.status === 'rejected' || visit.status === 'expired';
    var newsText = news === 'moved' ? message(visit.status === 'pending' ? 'movedPending' : 'moved', { email: visit.emailHint, when: visit.answerBy ? times.formatDeadline(visit.answerBy) : '' })
      : news === 'changed' ? message('changed') : '';
    find('#visit-title').textContent = message(visit.status === 'cancelled' ? 'cancelled' : 'yours');
    find('[data-visit-news]').hidden = !newsText;
    find('[data-visit-news]').textContent = newsText;
    find('[data-visit-news]').classList.toggle('is-good', news === 'moved');
    var status = find('[data-visit-status]');
    status.textContent = statusText() + (visit.status === 'cancelled' && visit.paidCents ? ' ' + (visit.refundBy
      ? message('refund', { sum: money(visit.paidCents), day: new Intl.DateTimeFormat(times.locale(), { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(visit.refundBy + 'T12:00:00Z')) })
      : message('paid', { sum: money(visit.paidCents) })) : '');
    /* The news already says when we answer. */
    status.hidden = news === 'moved' && visit.status === 'pending';
    values(find('[data-visit-values]'), ['time', 'car', 'place', 'service', 'number']);
    find('[data-visit-card]').classList.toggle('is-over', isOver);
    find('[data-visit-actions]').hidden = !isActive;
    all('[data-visit-change]').forEach(function (button) { button.hidden = !visit.canChange; });
    find('[data-cancel-instead]').hidden = !visit.canChange;
    find('[data-visit-cancel]').hidden = !visit.canCancel;
    var closed = find('[data-visit-closed]');
    closed.hidden = !visit.canCancel || visit.canChange;
    closed.textContent = closed.hidden ? '' : message(new Date(visit.changeUntil) > Date.now() ? 'often' : 'late');
    find('[data-visit-again]').hidden = !isOver;
    find('[data-visit-now]').textContent = inSentence(visit.startAt);
    values(find('[data-cancel-values]'), ['time', 'car']);
    find('[data-cancel-note]').textContent = message(visit.status === 'confirmed' ? 'cancelContract' : 'cancelRequest') + (visit.paidCents ? ' ' + message('paid', { sum: money(visit.paidCents) }) : '');
    renderChoice();
  }

  /* ---------- Finding the visit ---------- */

  function fail(element, name) {
    element.textContent = name ? message(name) : '';
    element.dataset.message = name || '';
    element.hidden = !name;
  }

  async function load(isQuiet) {
    if (!isQuiet) show('loading', true);
    try {
      visit = (await ask({ action: 'visit', key: key })).visit;
      loadedAt = Date.now();
      render();
      if (isQuiet && shown !== 'visit') return;
      if (!isQuiet) show('visit', true);
    } catch (error) {
      if (isQuiet) return;
      if (error.code === 'visit_not_found') {
        fail(formError, 'badLink');
        show('find', true);
      } else show('failed', true);
    }
  }

  function check(field) {
    var isValid = field.type === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(field.value.trim()) : field.value.trim() !== '';
    var error = document.getElementById(field.id + '-error');
    if (isValid) {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    } else {
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', error.id);
    }
    error.hidden = isValid;
    return isValid;
  }

  var fields = [form.elements.reference, form.elements.email];
  fields.forEach(function (field) {
    field.addEventListener('input', function () { if (field.hasAttribute('aria-invalid')) check(field); });
  });

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    var button = find('[data-visit-find]');
    if (button.disabled) return;
    fail(formError, '');
    var wrong = fields.filter(function (field) { return !check(field); });
    if (wrong.length) return wrong[0].focus();
    busy(button, true);
    try {
      var answer = await ask({ action: 'find', reference: fields[0].value.trim(), email: fields[1].value.trim() });
      key = answer.key;
      visit = answer.visit;
      loadedAt = Date.now();
      /* The address now holds the visit, so a reload brings it back. */
      try { history.replaceState(null, '', '?v=' + key); } catch (_) {}
      render();
      show('visit', true);
    } catch (error) {
      fail(formError, error.code === 'visit_not_found' ? 'notFound' : error.code === 'tooMany' ? 'tooMany' : 'connection');
    }
    busy(button, false);
  });

  /* ---------- Another time ---------- */

  var calendar = times.create(find('[data-booking-slots]'), {
    selected: function () { return chosen ? String(chosen.slot_id) : ''; },
    beforeDay: function (day) { if (day !== calendar.view.day) choose(null); },
    onDay: function () {},
    afterDay: function () {}
  });

  function renderChoice() {
    find('[data-visit-choice]').hidden = !chosen;
    find('[data-visit-new]').textContent = chosen ? times.formatVisit(chosen.start_at) : '';
    moveButton.disabled = !chosen || moveButton.getAttribute('aria-busy') === 'true';
  }

  function choose(slot) {
    chosen = slot;
    operation = null;
    all('[data-slot-id]').forEach(function (button) { button.setAttribute('aria-pressed', String(Boolean(slot) && button.dataset.slotId === String(slot.slot_id))); });
    renderChoice();
  }

  async function loadTimes(notice) {
    var view = calendar.view;
    view.status = 'loading';
    view.slots = [];
    view.notice = '';
    calendar.render();
    try {
      view.slots = await times.load(visit.serviceCode);
      view.status = 'ready';
    } catch (error) {
      view.status = error.message === 'availabilityError' ? 'availabilityError' : 'connectionError';
    }
    view.notice = notice || '';
    if (!calendar.slotsOn(view.day).length) view.day = '';
    calendar.render();
  }

  all('[data-visit-change]').forEach(function (button) {
    button.addEventListener('click', function () {
      news = '';
      choose(null);
      calendar.view.day = '';
      show('change');
      loadTimes();
    });
  });

  find('[data-booking-slot-options]').addEventListener('click', function (event) {
    var button = event.target.closest('[data-slot-id]');
    if (!button) return;
    calendar.view.notice = '';
    find('[data-booking-notice]').hidden = true;
    choose(calendar.view.slots.find(function (slot) { return String(slot.slot_id) === button.dataset.slotId; }));
    reveal();
  });

  find('[data-nearest]').addEventListener('click', function (event) {
    var slot = calendar.slotsOn(event.currentTarget.dataset.day)[0];
    calendar.showDay(event.currentTarget.dataset.day);
    choose(slot);
    calendar.render();
    reveal();
  });

  find('[data-booking-slot-retry]').addEventListener('click', function () { loadTimes(); });

  /* On a phone the button lies below the calendar: it comes into sight as soon as there is a time to confirm. */
  function reveal() {
    var hidden = moveButton.getBoundingClientRect().bottom + 16 - window.innerHeight;
    if (hidden > 0) window.scrollBy({ top: hidden, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  }

  moveButton.addEventListener('click', async function () {
    if (moveButton.disabled || !chosen) return;
    busy(moveButton, true);
    operation = operation || newId();
    try {
      visit = (await ask({ action: 'change', key: key, slotId: chosen.slot_id, operationId: operation })).visit;
      loadedAt = Date.now();
      news = 'moved';
      busy(moveButton, false);
      choose(null);
      return finish();
    } catch (error) {
      busy(moveButton, false);
      if (error.code === 'slot_taken') {
        choose(null);
        await loadTimes('slotUnavailable');
      } else if (error.code) {
        await refuse();
      } else {
        calendar.view.notice = 'connectionError';
        calendar.render();
      }
    }
    renderChoice();
  });

  /* The visit is no longer what the page shows: we changed it meanwhile, or its time has come. */
  async function refuse() {
    try {
      visit = (await ask({ action: 'visit', key: key })).visit;
      loadedAt = Date.now();
      news = 'changed';
      finish();
    } catch (_) { load(); }
  }

  /* ---------- Cancelling ---------- */

  find('[data-visit-cancel]').addEventListener('click', function () {
    news = '';
    operation = null;
    fail(find('[data-cancel-error]'), '');
    show('cancel');
  });

  cancelButton.addEventListener('click', async function () {
    if (cancelButton.disabled) return;
    busy(cancelButton, true);
    fail(find('[data-cancel-error]'), '');
    operation = operation || newId();
    try {
      visit = (await ask({ action: 'cancel', key: key, operationId: operation })).visit;
      loadedAt = Date.now();
      news = 'cancelled';
      finish();
    } catch (error) {
      if (error.code) await refuse(); else fail(find('[data-cancel-error]'), 'connection');
    }
    busy(cancelButton, false);
  });

  /* ---------- Getting around ---------- */

  all('[data-visit-back]').forEach(function (button) {
    button.addEventListener('click', function () {
      if (history.state && history.state.view) history.back(); else show('visit', true);
    });
  });

  /* Every view begins at its top. Otherwise the browser would scroll back to where the button was, past "Vizitas atšauktas". */
  try { history.scrollRestoration = 'manual'; } catch (_) {}
  window.addEventListener('popstate', function (event) {
    if (ignoreBack) { ignoreBack = false; return; }
    if (!visit) return;
    var name = event.state && event.state.view;
    /* Forward again, to a step that may no longer be open. */
    if ((name === 'change' && visit.canChange) || (name === 'cancel' && visit.canCancel)) {
      show(name, true);
      if (name === 'change') { choose(null); loadTimes(); }
    } else { render(); show('visit', true); }
  });

  find('[data-visit-retry]').addEventListener('click', function () { load(); });

  window.addEventListener('checkauto:languagechange', function () {
    render();
    if (visit) calendar.render();
    [formError, find('[data-cancel-error]')].forEach(function (element) { if (element.dataset.message) fail(element, element.dataset.message); });
  });

  /* Tabs stay open for days on phones: whoever comes back sees the visit as it is now. */
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && visit && shown === 'visit' && Date.now() - loadedAt > 6e4) { news = ''; load(true); }
  });

  var query = new URLSearchParams(window.location.search);
  key = (query.get('v') || '').trim().toLowerCase();
  if (query.get('nr')) fields[0].value = query.get('nr').slice(0, 40);
  if (history.state && history.state.view) try { history.replaceState(null, ''); } catch (_) {}
  if (key) load();
})();
