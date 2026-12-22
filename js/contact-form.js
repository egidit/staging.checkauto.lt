/* ==========================================================================
   contact-form.js - Public booking request flow for checkauto.lt

   Loads admin-defined availability, lets the customer reserve one slot for
   review, and submits the vehicle/contact details to Supabase Edge Functions.
   The page asks for them in four steps and keeps a summary with the price
   (js/pricing.js) next to the form.

   No dependencies. Vanilla JS.
   ========================================================================== */

(function () {
  'use strict';

  var BOOKING_ENDPOINT = 'https://ddhhhieitupjixynjrry.supabase.co/functions/v1/public-booking';
  var SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_E-TFw7kuSofnw-xDmBk54w_0Ld0HTyC';
  var TERMS_TEXT_VERSION = 'terms-2026-10-20.2';
  var PRIVACY_TEXT_VERSION = 'privacy-2026-10-20';
  var MARKETING_CONSENT_TEXT_VERSION = 'booking-form-2026-07-02';

  var MESSAGES = {
    lt: {
      today: 'Šiandien',
      tomorrow: 'Rytoj',
      busyToday: 'Šiandien esame užimti',
      busyTomorrow: 'Rytoj esame užimti',
      busyDay: 'Šią dieną esame užimti',
      arrangeDirectly: 'Suderinkime laiką tiesiogiai.',
      timesUnavailable: 'Nepavyko įkelti laikų',
      hasTimes: 'yra laisvų laikų',
      noService: 'Čia matysite savo pasirinkimus ir kainą.',
      noTime: 'Laikas dar nepasirinktas',
      serviceLabel: 'Patikros tipas',
      timeLabel: 'Laikas',
      carLabel: 'Automobilis',
      placeLabel: 'Vieta',
      priceLabel: 'Kaina',
      priceFrom: 'nuo {price}',
      priceAbout: 'apie {price}',
      travelUnknown: 'Kaune ir iki 20 km nuo miesto kelionė nemokama.',
      travelFree: 'Kelionė Kaune nemokama.',
      travelIncluded: 'Su kelione į {town}. Tikslią kainą suderinsime prieš vizitą.',
      travelAgreed: 'Tikslią kainą su kelione suderinsime prieš vizitą.',
      sending: 'Rezervuojama...',
      loadingSlots: 'Kraunami galimi laikai...',
      chooseSlot: 'Pasirinkite vieną iš galimų laikų.',
      chooseLegal: 'Sutikite su taisyklėmis ir privatumo politika.',
      nameRequired: 'Įveskite vardą ir pavardę.',
      phoneRequired: 'Įveskite telefono numerį.',
      phoneInvalid: 'Įveskite tinkamą telefono numerį.',
      emailRequired: 'Įveskite el. pašto adresą.',
      emailInvalid: 'Įveskite tinkamą el. pašto adresą.',
      vehicleRequired: 'Įrašykite, kokį automobilį tikrinsime.',
      locationRequired: 'Įrašykite, kur stovi automobilis.',
      listingUrlInvalid: 'Patikrinkite nuorodą, pvz., https://autoplius.lt/…',
      townRequired: 'Pasirinkite miestą.',
      otherTownRequired: 'Įrašykite miestą arba gyvenvietę.',
      availabilityError: 'Laisvų laikų nepavyko įkelti dėl techninės klaidos. Bandykite dar kartą.',
      connectionError: 'Nepavyko susisiekti su rezervacijos sistema. Patikrinkite interneto ryšį ir bandykite dar kartą.',
      slotUnavailable: 'Pasirinktas laikas nebėra prieinamas. Pasirinkite kitą laiką.',
      duplicateRequest: 'Šiam laikui rezervacijos užklausa jau pateikta. Patikrinkite el. paštą dėl jos numerio.',
      requestRejected: 'Rezervacijos duomenų nepavyko priimti. Patikrinkite laukus ir bandykite dar kartą.',
      successReference: 'Užklausos numeris',
      emailWarning: 'Užklausa išsaugota, tačiau patvirtinimo el. laiško pristatyti nepavyko. Jei jo negaunate, susisiekite ir nurodykite užklausos numerį.',
      rateLimited: 'Išsiųsta per daug užklausų. Bandykite dar kartą vėliau.',
      bookingError: 'Rezervacijos užklausos nepavyko išsiųsti dėl techninės klaidos. Bandykite dar kartą arba rašykite info@checkauto.lt.'
    },
    en: {
      today: 'Today',
      tomorrow: 'Tomorrow',
      busyToday: 'We’re busy today',
      busyTomorrow: 'We’re busy tomorrow',
      busyDay: 'We’re busy that day',
      arrangeDirectly: 'Let’s arrange a time directly.',
      timesUnavailable: 'The times could not be loaded',
      hasTimes: 'times available',
      noService: 'Your choices and the price will appear here.',
      noTime: 'No time chosen yet',
      serviceLabel: 'Inspection type',
      timeLabel: 'Time',
      carLabel: 'Car',
      placeLabel: 'Place',
      priceLabel: 'Price',
      priceFrom: 'from {price}',
      priceAbout: 'about {price}',
      travelUnknown: 'Travel is free in Kaunas and up to 20 km from the city.',
      travelFree: 'Travel is free in Kaunas.',
      travelIncluded: 'Includes travel to {town}. We’ll agree the exact price before the visit.',
      travelAgreed: 'We’ll agree the exact price with travel before the visit.',
      sending: 'Reserving...',
      loadingSlots: 'Loading available times...',
      chooseSlot: 'Choose one available time.',
      chooseLegal: 'Accept the Terms and Conditions and acknowledge the Privacy Policy.',
      nameRequired: 'Enter your full name.',
      phoneRequired: 'Enter your phone number.',
      phoneInvalid: 'Enter a valid phone number.',
      emailRequired: 'Enter your email address.',
      emailInvalid: 'Enter a valid email address.',
      vehicleRequired: 'Enter which car we should inspect.',
      locationRequired: 'Enter where the car is.',
      listingUrlInvalid: 'Check the link, e.g. https://autoplius.lt/…',
      townRequired: 'Choose a town.',
      otherTownRequired: 'Enter the town or village.',
      availabilityError: 'Available times could not be loaded because of a technical error. Please try again.',
      connectionError: 'Could not connect to the booking system. Check your internet connection and try again.',
      slotUnavailable: 'The selected time is no longer available. Please choose another time.',
      duplicateRequest: 'A booking request for this time has already been submitted. Check your email for its reference.',
      requestRejected: 'The booking details could not be accepted. Review the form and try again.',
      successReference: 'Request reference',
      emailWarning: 'Your request was saved, but the confirmation email could not be delivered. If it does not arrive, contact us and quote the request reference.',
      rateLimited: 'Too many requests were sent. Please try again later.',
      bookingError: 'The booking request could not be sent because of a technical error. Please try again or email info@checkauto.lt.'
    }
  };

  /* "Su kelione į Vilnių": Lithuanian needs the accusative of the listed towns. */
  var TOWNS_TO_LT = {
    'Vilnius': 'Vilnių',
    'Klaipėda': 'Klaipėdą',
    'Šiauliai': 'Šiaulius',
    'Panevėžys': 'Panevėžį',
    'Alytus': 'Alytų',
    'Marijampolė': 'Marijampolę'
  };

  var pricing = window.checkautoPricing;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var availabilityController = null;

  function getActiveLang() {
    return document.documentElement.lang === 'en' ? 'en' : 'lt';
  }

  function message(key) {
    var lang = getActiveLang();
    return MESSAGES[lang][key] || MESSAGES.lt[key];
  }

  function locale() {
    return getActiveLang() === 'en' ? 'en-GB' : 'lt-LT';
  }

  function capitalize(text) {
    return text ? text.charAt(0).toLocaleUpperCase(locale()) + text.slice(1) : '';
  }

  function formatMoney(value) {
    return new Intl.NumberFormat(locale(), {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(value);
  }

  function formatTime(value) {
    return new Intl.DateTimeFormat(getActiveLang() === 'en' ? 'en-GB' : 'lt-LT', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Vilnius'
    }).format(new Date(value));
  }

  /* Calendar days are "YYYY-MM-DD" strings in Lithuanian time, wherever the visitor is. */
  function dayOf(value) {
    var parts = {};
    new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Vilnius' })
      .formatToParts(new Date(value))
      .forEach(function (part) { parts[part.type] = part.value; });
    return parts.year + '-' + parts.month + '-' + parts.day;
  }

  function dayToDate(day) {
    return new Date(day + 'T12:00:00Z');
  }

  function addDays(day, count) {
    var date = dayToDate(day);
    date.setUTCDate(date.getUTCDate() + count);
    return date.toISOString().slice(0, 10);
  }

  function addMonths(month, count) {
    var date = dayToDate(month + '-01');
    date.setUTCMonth(date.getUTCMonth() + count);
    return date.toISOString().slice(0, 7);
  }

  function dayText(day, options) {
    return new Intl.DateTimeFormat(locale(), Object.assign({ timeZone: 'UTC' }, options)).format(dayToDate(day));
  }

  /* "Gruodžio 23 d." and "23 December" */
  function formatDay(day) {
    return capitalize(dayText(day, { month: 'long', day: 'numeric' }));
  }

  /* "Gruodžio 23 d., trečiadienis" and "Wednesday, 23 December" */
  function formatFullDay(day) {
    var weekday = dayText(day, { weekday: 'long' });
    return getActiveLang() === 'en' ? weekday + ', ' + formatDay(day) : formatDay(day) + ', ' + weekday;
  }

  function formatVisit(value) {
    return formatFullDay(dayOf(value)) + ', ' + formatTime(value);
  }

  function clearElement(element) {
    while (element.firstChild) element.removeChild(element.firstChild);
  }

  function toggleDescription(control, descriptionId, shouldInclude) {
    if (!control || !descriptionId) return;

    var ids = String(control.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter(Boolean)
      .filter(function (id) { return id !== descriptionId; });

    if (shouldInclude) ids.push(descriptionId);

    if (ids.length) {
      control.setAttribute('aria-describedby', ids.join(' '));
    } else {
      control.removeAttribute('aria-describedby');
    }
  }

  function getHeaders() {
    return {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: 'Bearer ' + SUPABASE_PUBLISHABLE_KEY
    };
  }

  function uniqueAvailabilityTimes(slots) {
    var byTime = {};
    (Array.isArray(slots) ? slots : []).forEach(function (slot) {
      var key = [
        String(slot.service_code || ''),
        String(slot.start_at || ''),
        String(slot.end_at || '')
      ].join('|');
      var current = byTime[key];
      if (!current || String(slot.slot_id || '').localeCompare(String(current.slot_id || '')) < 0) {
        byTime[key] = slot;
      }
    });
    return Object.keys(byTime).map(function (key) { return byTime[key]; }).sort(function (a, b) {
      return String(a.start_at || '').localeCompare(String(b.start_at || '')) ||
        String(a.end_at || '').localeCompare(String(b.end_at || ''));
    });
  }

  /* The price of the visit as it is shown: { text, note }, or null before a service is chosen. */
  function describePrice(serviceCode, town) {
    if (!serviceCode) return null;
    var visit = pricing.visit(serviceCode, town);
    var key = { from: 'priceFrom', about: 'priceAbout' }[visit.kind];
    var note = message('travelFree');
    if (!town) note = message('travelUnknown');
    else if (visit.kind === 'from') note = message('travelAgreed');
    else if (visit.kind === 'about') {
      note = message('travelIncluded').replace('{town}', getActiveLang() === 'en' ? town : TOWNS_TO_LT[town] || town);
    }
    return { text: (key ? message(key) : '{price}'), amount: formatMoney(visit.amount), isFrom: visit.kind === 'from', note: note };
  }

  /* "nuo 100 €" sets its "nuo" smaller than the amount; "apie 195 €" reads as one figure. */
  function renderPrice(element, price) {
    clearElement(element);
    if (!price) return;
    if (!price.isFrom) {
      element.textContent = price.text.replace('{price}', price.amount);
      return;
    }
    var prefix = document.createElement('span');
    prefix.className = 'booking-price-prefix';
    prefix.textContent = price.text.replace('{price}', '').trim();
    element.append(prefix, ' ' + price.amount);
  }

  /* The dark summary card, beside the form and on the final page. Rows without a value are left out. */
  function renderSummary(element, booking) {
    var previous = {};
    element.querySelectorAll('[data-row]').forEach(function (row) {
      previous[row.dataset.row] = row.lastElementChild.textContent;
    });
    clearElement(element);

    var rows = document.createElement('dl');
    [
      ['serviceLabel', booking.service],
      ['timeLabel', booking.startAt ? formatVisit(booking.startAt) : ''],
      ['carLabel', booking.vehicle],
      ['placeLabel', booking.place]
    ].forEach(function (item) {
      if (!item[1]) return;
      var row = document.createElement('div');
      var label = document.createElement('dt');
      var value = document.createElement('dd');
      row.dataset.row = item[0];
      if (previous[item[0]] !== item[1]) row.className = 'is-new';
      label.textContent = message(item[0]);
      value.textContent = item[1];
      row.append(label, value);
      rows.append(row);
    });

    if (!rows.childElementCount) {
      var empty = document.createElement('p');
      empty.className = 'booking-summary-empty';
      empty.textContent = message('noService');
      element.append(empty);
    } else {
      element.append(rows);
    }

    var price = describePrice(booking.serviceCode, booking.town);
    if (!price && !booking.reference) return;
    var foot = document.createElement('div');
    foot.className = 'booking-summary-foot';
    if (price) {
      var total = document.createElement('div');
      var totalLabel = document.createElement('span');
      var totalValue = document.createElement('strong');
      var totalNote = document.createElement('small');
      totalLabel.textContent = message('priceLabel');
      renderPrice(totalValue, price);
      totalNote.textContent = price.note;
      total.append(totalLabel, totalValue, totalNote);
      foot.append(total);
    }
    if (booking.reference) {
      var reference = document.createElement('div');
      var referenceLabel = document.createElement('span');
      var referenceValue = document.createElement('b');
      referenceLabel.textContent = message('successReference');
      referenceValue.textContent = booking.reference;
      reference.append(referenceLabel, referenceValue);
      foot.append(reference);
    }
    element.append(foot);
  }

  function initBookingForm() {
    var form = document.querySelector('[data-contact-form]');
    if (!form) return;

    var find = function (selector) { return document.querySelector(selector); };
    var serviceSelect = find('[data-booking-service]');
    var serviceButtons = Array.prototype.slice.call(form.querySelectorAll('[data-service-option]'));
    var selectedSlotInput = find('[data-booking-slot-id]');
    var calendar = find('[data-booking-slots]');
    var daysEl = find('[data-days]');
    var slotOptionsEl = find('[data-booking-slot-options]');
    var noticeEl = find('[data-booking-notice]');
    var previousMonth = find('[data-month-previous]');
    var nextMonth = find('[data-month-next]');
    var nearestButton = find('[data-nearest]');
    var retryButton = find('[data-booking-slot-retry]');
    var linkInput = document.getElementById('contact-listing-url');
    var vehicleInput = document.getElementById('contact-vehicle');
    var townSelect = find('[data-booking-town]');
    var otherTownInput = find('[data-booking-other-town]');
    var addressInput = find('[data-booking-address]');
    var locationInput = find('[data-booking-location]');
    var noteInput = document.getElementById('contact-message');
    var termsConsent = find('[data-terms-consent]');
    var submitButton = find('[data-contact-form-submit]');
    var submitLabel = find('[data-contact-submit-label]');
    var statusEl = find('[data-contact-form-status]');
    var bar = find('[data-booking-bar]');
    var formView = find('[data-booking-form-view]');
    var doneView = find('[data-booking-done]');
    var stepsEl = find('[data-steps]');
    var steps = Array.prototype.slice.call(form.querySelectorAll('[data-step]'));
    var stepControls = {
      3: [linkInput, vehicleInput, townSelect, otherTownInput, addressInput],
      4: ['contact-name', 'contact-phone', 'contact-email'].map(function (id) { return document.getElementById(id); }).concat(termsConsent)
    };

    var openStep = 1;
    var isSubmitting = false;
    var observedServiceValue = '';
    var submitted = null;
    var settleTimer = 0;
    /* What the calendar shows. status: idle, loading, ready, availabilityError or connectionError. */
    var view = { status: 'idle', slots: [], day: '', month: '', notice: '' };

    try {
      var requestedService = new URL(window.location.href).searchParams.get('service');
      if (requestedService === 'full_inspection' || requestedService === 'computer_diagnostics') {
        serviceSelect.value = requestedService;
      }
    } catch (_) {
      // Keep the default selection when the current URL cannot be parsed.
    }
    observedServiceValue = serviceSelect.value;

    /* ---------- What has been chosen so far ---------- */

    function serviceTitle(serviceCode) {
      var button = serviceButtons.find(function (item) { return item.dataset.value === serviceCode; });
      return button ? button.querySelector('.booking-service-title').textContent : '';
    }

    function selectedSlot() {
      return view.slots.find(function (slot) { return String(slot.slot_id || '') === selectedSlotInput.value; });
    }

    function town() {
      return townSelect.value === 'other' ? otherTownInput.value.trim() : townSelect.value;
    }

    function place() {
      return [town(), addressInput.value.trim()].filter(Boolean).join(', ');
    }

    function currentBooking() {
      var slot = selectedSlotInput.value ? selectedSlot() : null;
      return {
        serviceCode: serviceSelect.value,
        startAt: slot ? slot.start_at : '',
        vehicle: vehicleInput.value.trim(),
        town: townSelect.value,
        place: place()
      };
    }

    function isControlValid(control) {
      if (!control || !control.willValidate) return true;

      if (
        control.required &&
        (control.tagName === 'INPUT' || control.tagName === 'TEXTAREA') &&
        control.type !== 'checkbox' &&
        control.type !== 'radio' &&
        !String(control.value || '').trim()
      ) {
        return false;
      }

      return control.validity.valid;
    }

    function isStepDone(step) {
      if (step === 1) return Boolean(serviceSelect.value);
      if (step === 2) return Boolean(selectedSlotInput.value);
      return stepControls[step].every(isControlValid);
    }

    function nextStep() {
      return [1, 2, 3].find(function (step) { return !isStepDone(step); }) || 4;
    }

    /* ---------- Steps ---------- */

    function renderSteps() {
      var booking = currentBooking();
      var answers = {
        1: [serviceTitle(booking.serviceCode)],
        2: [booking.startAt ? formatVisit(booking.startAt) : ''],
        3: [booking.vehicle, booking.place],
        4: ['']
      };

      steps.forEach(function (element) {
        var step = Number(element.dataset.step);
        var isOpen = step === openStep;
        var isDone = !isOpen && step < 4 && isStepDone(step);
        element.classList.toggle('is-open', isOpen);
        element.classList.toggle('is-done', isDone);
        element.classList.toggle('is-waiting', !isOpen && !isDone);
        if (!isOpen) element.classList.remove('is-settled');
        element.querySelector('[data-step-fold]').inert = !isOpen;
        element.querySelector('h2').hidden = isDone;
        element.querySelector('[data-step-answer]').hidden = !isDone;
        element.querySelector('[data-step-edit]').hidden = !isDone;
        element.querySelector('[data-step-value]').textContent = answers[step][0];
        element.querySelector('[data-step-detail]').textContent = answers[step][1] || '';
      });

      serviceButtons.forEach(function (button) {
        button.setAttribute('aria-pressed', String(button.dataset.value === serviceSelect.value));
        renderPrice(button.querySelector('[data-service-price]'), {
          text: message('priceFrom'),
          amount: formatMoney(pricing.base(button.dataset.value)),
          isFrom: true
        });
      });
      renderChoices();
    }

    /* The summary beside the form, and the bar that stands in for it on phones. */
    function renderChoices() {
      var booking = currentBooking();
      var price = describePrice(booking.serviceCode, booking.town);
      booking.service = serviceTitle(booking.serviceCode);
      renderSummary(find('[data-booking-summary]'), booking);
      find('[data-bar-service]').textContent = booking.service;
      find('[data-bar-time]').textContent = booking.startAt
        ? formatDay(dayOf(booking.startAt)) + ', ' + formatTime(booking.startAt)
        : message('noTime');
      renderPrice(find('[data-bar-price]'), price);
      renderBar();
    }

    /* Like the homepage booking bar, it makes way for the cookie banner and the open menu. */
    function renderBar() {
      var banner = document.querySelector('.cookie-banner');
      var isVisible = Boolean(serviceSelect.value) && !formView.hidden &&
        !(banner && !banner.hidden) && !document.body.classList.contains('nav-open');
      bar.classList.toggle('is-visible', isVisible);
    }

    /* Open a step, and bring it to the top of the screen unless all of it already shows. The other steps fold
       at the same time, so the final position is measured first with the animation switched off. */
    function goToStep(step) {
      var before = steps.map(function (element) { return element.className; });
      var target = steps[step - 1];
      openStep = step;
      renderSteps();
      var after = steps.map(function (element) { return element.className; });
      var setClasses = function (names) {
        steps.forEach(function (element, index) { element.className = names[index]; });
        void stepsEl.offsetHeight;
      };
      var gap = document.querySelector('.site-header').offsetHeight + 18;
      var scrollBy = function (distance) {
        window.scrollTo({ top: Math.max(0, window.scrollY + distance), behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      };

      stepsEl.classList.add('is-measuring');
      void stepsEl.offsetHeight;
      var top = target.getBoundingClientRect().top;
      var bottom = target.getBoundingClientRect().bottom;
      setClasses(before);
      stepsEl.classList.remove('is-measuring');
      void stepsEl.offsetHeight;
      setClasses(after);

      target.querySelector('h2').focus({ preventScroll: true });
      if (top < gap - 18 || bottom > window.innerHeight - bar.offsetHeight) scrollBy(top - gap);

      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(function () {
        if (openStep !== step || formView.hidden) return;
        /* Shadows may leave the fold only once it has stopped moving. */
        target.classList.add('is-settled');
        var settledTop = target.getBoundingClientRect().top;
        if (settledTop < gap - 4 && target.contains(document.activeElement)) scrollBy(settledTop - gap);
      }, 460);
    }

    /* ---------- Calendar ---------- */

    function slotsOn(day) {
      return view.slots.filter(function (slot) { return dayOf(slot.start_at) === day; });
    }

    /* The first day with free times after the given one, or the first of all. */
    function nearestDay(after) {
      var days = view.slots.map(function (slot) { return dayOf(slot.start_at); });
      return days.find(function (day) { return day > after; }) || days[0] || '';
    }

    function dayName(day, today) {
      if (day === today) return message('today');
      if (day === addDays(today, 1)) return message('tomorrow');
      return capitalize(dayText(day, { weekday: 'long' }));
    }

    /* When the clocks go back, two times can look the same; those also show their offset. */
    function timeLabel(slot, slots) {
      var label = formatTime(slot.start_at);
      var isRepeated = slots.filter(function (other) { return formatTime(other.start_at) === label; }).length > 1;
      if (!isRepeated) return label;
      var offset = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Vilnius', timeZoneName: 'shortOffset' })
        .formatToParts(new Date(slot.start_at))
        .find(function (part) { return part.type === 'timeZoneName'; });
      return label + ' (' + (offset && offset.value || '') + ')';
    }

    function renderDays(today) {
      var isReady = view.status === 'ready';
      var free = {};
      view.slots.forEach(function (slot) { free[dayOf(slot.start_at)] = true; });
      var first = view.month + '-01';
      var firstColumn = (dayToDate(first).getUTCDay() + 6) % 7 + 1;
      var hadFocus = daysEl.contains(document.activeElement);

      clearElement(daysEl);
      for (var day = first; day.slice(0, 7) === view.month; day = addDays(day, 1)) {
        var button = document.createElement('button');
        var isSelected = isReady && day === view.day;
        button.type = 'button';
        button.dataset.day = day;
        button.textContent = Number(day.slice(8));
        button.className = 'booking-day' + (free[day] ? ' has-times' : '') + (day === today ? ' is-today' : '');
        button.disabled = !isReady || (day < today && !free[day]);
        button.tabIndex = isSelected ? 0 : -1;
        button.setAttribute('aria-pressed', String(isSelected));
        button.setAttribute('aria-label', (day === today ? message('today') + ', ' : '') + formatFullDay(day) + (free[day] ? ', ' + message('hasTimes') : ''));
        if (day === first) button.style.gridColumnStart = firstColumn;
        daysEl.append(button);
        if (isSelected && hadFocus) button.focus({ preventScroll: true });
      }
    }

    function renderTimes(today) {
      var title = find('[data-times-title]');
      var text = find('[data-times-text]');
      var direct = find('[data-direct]');
      var slots = view.status === 'ready' ? slotsOn(view.day) : [];
      var nearest = view.status === 'ready' && !slots.length ? nearestDay(view.day) : '';
      var hasFailed = view.status === 'availabilityError' || view.status === 'connectionError';

      clearElement(slotOptionsEl);
      slotOptionsEl.classList.toggle('is-loading', view.status === 'loading');
      noticeEl.hidden = !view.notice;
      noticeEl.textContent = view.notice ? message(view.notice) : '';

      if (view.status === 'loading') {
        title.textContent = '';
        text.textContent = message('loadingSlots');
        for (var index = 0; index < 4; index++) slotOptionsEl.append(document.createElement('span'));
      } else if (hasFailed) {
        title.textContent = message('timesUnavailable');
        text.textContent = message(view.status);
      } else if (slots.length) {
        title.textContent = dayName(view.day, today);
        text.textContent = view.day <= addDays(today, 1) ? formatFullDay(view.day) : formatDay(view.day);
        slots.forEach(function (slot) {
          var button = document.createElement('button');
          button.type = 'button';
          button.className = 'booking-time';
          button.dataset.slotId = String(slot.slot_id || '');
          button.setAttribute('aria-pressed', String(button.dataset.slotId === selectedSlotInput.value));
          button.textContent = timeLabel(slot, slots);
          slotOptionsEl.append(button);
        });
      } else if (view.status === 'ready') {
        title.textContent = message(view.day === today ? 'busyToday' : view.day === addDays(today, 1) ? 'busyTomorrow' : 'busyDay');
        text.textContent = nearest ? formatFullDay(view.day) : message('arrangeDirectly');
      } else {
        title.textContent = '';
        text.textContent = '';
      }

      find('[data-busy]').hidden = !nearest;
      if (nearest) {
        nearestButton.dataset.day = nearest;
        find('[data-nearest-time]').textContent =
          (nearest === today ? message('today') : nearest === addDays(today, 1) ? message('tomorrow') : formatDay(nearest)) +
          ', ' + formatTime(slotsOn(nearest)[0].start_at);
      }

      direct.hidden = !(hasFailed || (view.status === 'ready' && !slots.length && !nearest));
      retryButton.hidden = !hasFailed;
      find('[data-direct-phone]').hidden = hasFailed;
    }

    function renderCalendar() {
      var today = dayOf(Date.now());
      var days = view.slots.map(function (slot) { return dayOf(slot.start_at); });
      if (!view.day || (view.day < today && !slotsOn(view.day).length)) view.day = days[0] || today;
      if (!view.month) view.month = view.day.slice(0, 7);

      var firstMonth = [today].concat(days).sort()[0].slice(0, 7);
      var lastMonth = [addMonths(today.slice(0, 7), 2)].concat(days.map(function (day) { return day.slice(0, 7); })).sort().pop();
      var title = find('[data-month-title]');
      var year = document.createElement('span');
      year.textContent = view.month.slice(0, 4);
      clearElement(title);
      title.append(capitalize(dayText(view.month + '-01', { month: 'long' })) + ' ', year);
      previousMonth.disabled = view.status !== 'ready' || view.month <= firstMonth;
      nextMonth.disabled = view.status !== 'ready' || view.month >= lastMonth;

      var weekdays = find('[data-weekdays]');
      clearElement(weekdays);
      for (var index = 0; index < 7; index++) {
        var weekday = document.createElement('span');
        /* 5 January 2026 is a Monday. */
        weekday.textContent = capitalize(dayText(addDays('2026-01-05', index), { weekday: 'short' }));
        weekdays.append(weekday);
      }

      calendar.setAttribute('aria-busy', String(view.status === 'loading'));
      renderDays(today);
      renderTimes(today);
    }

    /* Choosing another day also clears the time, so the summary never shows a time from a day that is not on screen. */
    function showDay(day, shouldFocus) {
      if (day !== view.day && selectedSlotInput.value) {
        selectedSlotInput.value = '';
        renderChoices();
      }
      view.day = day;
      view.month = day.slice(0, 7);
      view.notice = '';
      renderCalendar();
      if (shouldFocus) daysEl.querySelector('[data-day="' + day + '"]').focus({ preventScroll: true });
    }

    function showMonth(change) {
      var today = dayOf(Date.now());
      var month = addMonths(view.month, change);
      var freeDay = view.slots.map(function (slot) { return dayOf(slot.start_at); })
        .find(function (day) { return day.slice(0, 7) === month; });
      showDay(freeDay || (month === today.slice(0, 7) ? today : month + '-01'));
      var button = change > 0 ? nextMonth : previousMonth;
      (button.disabled ? (change > 0 ? previousMonth : nextMonth) : button).focus({ preventScroll: true });
    }

    async function loadAvailability() {
      var serviceCode = serviceSelect.value;
      selectedSlotInput.value = '';
      view.slots = [];
      if (availabilityController) availabilityController.abort();

      if (!serviceCode) {
        view.status = 'idle';
        renderCalendar();
        renderSteps();
        return;
      }

      var controller = new AbortController();
      availabilityController = controller;
      view.status = 'loading';
      renderCalendar();
      renderSteps();

      try {
        var response = await fetch(BOOKING_ENDPOINT + '?service=' + encodeURIComponent(serviceCode), {
          method: 'GET',
          headers: getHeaders(),
          signal: controller.signal
        });

        if (!response.ok) throw new Error('availabilityError');

        var data = await response.json();
        if (!data || !Array.isArray(data.slots)) throw new Error('availabilityError');
        view.slots = uniqueAvailabilityTimes(data.slots);
        view.status = 'ready';
        /* Stay on the day the visitor was looking at while it still has times. */
        if (!slotsOn(view.day).length) {
          view.day = '';
          view.month = '';
        }
      } catch (error) {
        if (error && error.name === 'AbortError') return;
        view.status = error instanceof Error && error.message === 'availabilityError'
          ? 'availabilityError'
          : 'connectionError';
      }
      if (availabilityController !== controller) return;
      renderCalendar();
    }

    /* ---------- Fields ---------- */

    /* People paste links without the scheme; the booking system expects the whole address. */
    function completeLink() {
      var link = linkInput.value.trim();
      if (link && !/^[a-z][a-z0-9+.-]*:/i.test(link) && /^[^\s/.]+(\.[^\s/.]+)+(\/|$|\?|#)/.test(link)) link = 'https://' + link;
      if (link !== linkInput.value) linkInput.value = link;
    }

    function syncPlace() {
      var isOther = townSelect.value === 'other';
      otherTownInput.disabled = !isOther;
      find('[data-other-town-field]').hidden = !isOther;
      find('[data-address-field]').classList.toggle('booking-field--wide', isOther);
      locationInput.value = place();
    }

    function controlErrorKey(control) {
      var isEmpty = !String(control.value || '').trim();
      if (control === linkInput) return 'listingUrlInvalid';
      if (control === vehicleInput) return 'vehicleRequired';
      if (control === townSelect) return 'townRequired';
      if (control === otherTownInput) return 'otherTownRequired';
      if (control === addressInput) return 'locationRequired';
      if (control === termsConsent) return 'chooseLegal';
      if (control.id === 'contact-phone') return isEmpty ? 'phoneRequired' : 'phoneInvalid';
      if (control.id === 'contact-email') return isEmpty ? 'emailRequired' : 'emailInvalid';
      return 'nameRequired';
    }

    function setControlError(control, shouldShow) {
      var isInvalid = shouldShow && !isControlValid(control);
      var errorEl = document.getElementById(control.id + '-error');
      if (isInvalid) control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');
      errorEl.hidden = !isInvalid;
      errorEl.textContent = isInvalid ? message(controlErrorKey(control)) : '';
      toggleDescription(control, errorEl.id, isInvalid);
      return !isInvalid;
    }

    /* Show what is missing in a step and move to the first such field. */
    function validateStep(step) {
      if (step === 3) completeLink();
      var invalid = stepControls[step].filter(function (control) { return !setControlError(control, true); });
      if (!invalid.length) return true;
      invalid[0].focus({ preventScroll: true });
      invalid[0].scrollIntoView({ block: 'center', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      return false;
    }

    function setFormStatus(key) {
      statusEl.dataset.messageKey = key || '';
      statusEl.textContent = key ? message(key) : '';
      statusEl.hidden = !key;
    }

    function setBookingSubmitting(nextState) {
      isSubmitting = nextState;
      submitButton.disabled = isSubmitting;
      submitButton.setAttribute('aria-busy', String(isSubmitting));
      if (isSubmitting) {
        submitLabel.dataset.idleLabel = submitLabel.textContent;
        submitLabel.textContent = message('sending');
      } else if (submitLabel.dataset.idleLabel) {
        submitLabel.textContent = submitLabel.dataset.idleLabel;
      }
    }

    /* ---------- The final page ---------- */

    function renderDone() {
      var warning = find('[data-booking-done-warning]');
      var hasWarning = Boolean(submitted.emailDelivery && submitted.emailDelivery.warning);
      submitted.booking.service = serviceTitle(submitted.booking.serviceCode);
      renderSummary(find('[data-booking-done-summary]'), submitted.booking);
      warning.hidden = !hasWarning;
      warning.textContent = hasWarning ? message('emailWarning') : '';
    }

    /* booking is empty when a request sent before a reload is recovered: then only the server's reply is known. */
    function showDone(data, booking) {
      submitted = {
        emailDelivery: data.emailDelivery,
        booking: Object.assign({}, booking, {
          startAt: data.requestedStartAt || (booking && booking.startAt) || '',
          reference: String(data.reference)
        })
      };
      renderDone();
      formView.hidden = true;
      doneView.hidden = false;
      renderBar();
      document.getElementById('booking-done-title').focus({ preventScroll: true });
      /* For a few frames, because a scroll that is still gliding can move the page once more. */
      var frames = 0;
      var holdAtTop = function () {
        window.scrollTo({ top: 0, behavior: 'instant' });
        frames += 1;
        if (frames < 10) window.requestAnimationFrame(holdAtTop);
      };
      holdAtTop();
    }

    /* ---------- Events ---------- */

    serviceButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        if (serviceSelect.value !== button.dataset.value) {
          serviceSelect.value = button.dataset.value;
          observedServiceValue = serviceSelect.value;
          view.notice = '';
          view.day = '';
          view.month = '';
          loadAvailability();
        }
        goToStep(nextStep());
      });
    });

    steps.forEach(function (element) {
      element.querySelector('[data-step-edit]').addEventListener('click', function () {
        goToStep(Number(element.dataset.step));
      });
    });

    previousMonth.addEventListener('click', function () { showMonth(-1); });
    nextMonth.addEventListener('click', function () { showMonth(1); });
    nearestButton.addEventListener('click', function () { showDay(nearestButton.dataset.day, true); });
    retryButton.addEventListener('click', function () { loadAvailability(); });

    daysEl.addEventListener('click', function (event) {
      var button = event.target.closest('[data-day]');
      if (button) showDay(button.dataset.day, true);
    });

    daysEl.addEventListener('keydown', function (event) {
      var change = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
      if (!change || !event.target.dataset.day) return;
      event.preventDefault();
      var day = addDays(event.target.dataset.day, change);
      var month = day.slice(0, 7);
      if (day < dayOf(Date.now()) && !slotsOn(day).length) return;
      if ((month < view.month && previousMonth.disabled) || (month > view.month && nextMonth.disabled)) return;
      showDay(day, true);
    });

    slotOptionsEl.addEventListener('click', function (event) {
      var button = event.target.closest('[data-slot-id]');
      if (!button) return;
      selectedSlotInput.value = button.dataset.slotId;
      view.notice = '';
      noticeEl.hidden = true;
      slotOptionsEl.querySelectorAll('[data-slot-id]').forEach(function (item) {
        item.setAttribute('aria-pressed', String(item === button));
      });
      renderChoices();
      window.setTimeout(function () {
        if (openStep === 2 && selectedSlotInput.value) goToStep(nextStep());
      }, reduceMotion.matches ? 0 : 220);
    });

    linkInput.addEventListener('blur', completeLink);
    townSelect.addEventListener('change', function () {
      syncPlace();
      if (townSelect.value === 'other') otherTownInput.focus();
    });

    find('[data-note-toggle]').addEventListener('click', function () {
      showNote();
      noteInput.focus();
    });

    function showNote() {
      find('[data-note-toggle]').hidden = true;
      find('[data-note-field]').hidden = false;
    }

    ['input', 'change'].forEach(function (type) {
      form.addEventListener(type, function (event) {
        syncPlace();
        if (event.target.hasAttribute('aria-invalid')) setControlError(event.target, true);
        if (statusEl.dataset.messageKey) setFormStatus('');
        renderChoices();
      });
    });

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (isSubmitting) return;
      syncPlace();

      /* Enter in a field sends the form from any step; before the last one it only continues. */
      if (openStep !== 4) {
        if (openStep === 3 && validateStep(3)) goToStep(nextStep());
        return;
      }
      if (!validateStep(4)) return;
      if (nextStep() !== 4) {
        if (nextStep() === 2) view.notice = 'chooseSlot';
        renderCalendar();
        goToStep(nextStep());
        return;
      }

      var booking = currentBooking();
      setFormStatus('');
      setBookingSubmitting(true);

      try {
        var formData = new FormData(form);
        var termsAccepted = formData.get('termsConsent') === 'on';
        var marketingAccepted = formData.get('marketingConsent') === 'on';
        var payload = {
          slotId: selectedSlotInput.value,
          serviceCode: String(formData.get('serviceCode') || '').trim(),
          name: String(formData.get('name') || '').trim(),
          email: String(formData.get('email') || '').trim(),
          phone: String(formData.get('phone') || '').trim(),
          vehicle: String(formData.get('vehicle') || '').trim(),
          vehicleLocation: String(formData.get('vehicleLocation') || '').trim(),
          listingUrl: String(formData.get('listingUrl') || '').trim(),
          message: String(formData.get('message') || '').trim(),
          website: String(formData.get('website') || '').trim(),
          pageUrl: window.location.href,
          language: getActiveLang(),
          termsAccepted: termsAccepted,
          termsTextVersion: TERMS_TEXT_VERSION,
          privacyAccepted: termsAccepted,
          privacyTextVersion: PRIVACY_TEXT_VERSION,
          marketingConsent: marketingAccepted,
          marketingConsentTextVersion: MARKETING_CONSENT_TEXT_VERSION
        };

        var fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload)))),function(byte){return byte.toString(16).padStart(2,'0');}).join('');
        var operation=null;
        try {operation=JSON.parse(sessionStorage.getItem('checkauto-booking-operation') || 'null');} catch(_) {}
        if(!operation || operation.fingerprint!==fingerprint) operation={id:crypto.randomUUID(),fingerprint:fingerprint};
        payload.operationId=operation.id;
        try {sessionStorage.setItem('checkauto-booking-operation',JSON.stringify(operation));} catch(_) {}

        var response = await fetch(BOOKING_ENDPOINT, {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify(payload)
        });

        var responseBody = null;
        try {
          responseBody = await response.json();
        } catch (_) {
          responseBody = null;
        }

        if (!response.ok) {
          if (response.status === 429) throw new Error('rateLimited');
          if (response.status === 409) {
            var responseCode = responseBody && typeof responseBody.code === 'string'
              ? responseBody.code
              : '';
            var responseMessage = responseBody && typeof responseBody.error === 'string'
              ? responseBody.error
              : '';
            throw new Error(
              responseCode === 'duplicate_booking_request' ||
              responseCode === 'duplicate_request' ||
              responseMessage === 'A booking request for this time was already submitted. Check your email for its reference.'
              ? 'duplicateRequest'
              : 'slotUnavailable'
            );
          }
          if (response.status >= 400 && response.status < 500) throw new Error('requestRejected');
          throw new Error('bookingError');
        }

        if (!responseBody || responseBody.ok !== true || !responseBody.reference) throw new Error('connectionError');
        try {sessionStorage.removeItem('checkauto-booking-operation');} catch(_) {}
        showDone(responseBody, booking);
        form.reset();
      } catch (error) {
        var knownErrors = [
          'rateLimited',
          'slotUnavailable',
          'duplicateRequest',
          'requestRejected',
          'bookingError'
        ];
        var key = error instanceof Error && knownErrors.indexOf(error.message) !== -1
          ? error.message
          : 'connectionError';

        if (['slotUnavailable','requestRejected'].includes(key)) {try{sessionStorage.removeItem('checkauto-booking-operation');}catch(_){}}
        if (key === 'slotUnavailable') {
          view.notice = 'slotUnavailable';
          loadAvailability();
          goToStep(2);
        } else {
          setFormStatus(key);
          statusEl.focus({ preventScroll: true });
          statusEl.scrollIntoView({ block: 'center', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
        }
      } finally {
        setBookingSubmitting(false);
      }
    });

    /* Browsers can put earlier answers back into the fields after the page has loaded. */
    function adoptRestoredValues() {
      if (doneView.hidden === false) return;
      syncPlace();
      if (noteInput.value) showNote();
      if (serviceSelect.value !== observedServiceValue) {
        observedServiceValue = serviceSelect.value;
        loadAvailability();
      }
      renderSteps();
    }

    window.addEventListener('pageshow', adoptRestoredValues);
    [100, 500, 1500].forEach(function (delay) { setTimeout(adoptRestoredValues, delay); });

    function refreshTexts() {
      renderSteps();
      renderCalendar();
      form.querySelectorAll('[aria-invalid="true"]').forEach(function (control) { setControlError(control, true); });
      if (statusEl.dataset.messageKey) setFormStatus(statusEl.dataset.messageKey);
      if (submitted) renderDone();
    }

    window.addEventListener('checkauto:languagechange', refreshTexts);
    window.addEventListener('checkauto:pricechange', refreshTexts);

    var watchedBanner = null;
    var bannerObserver = new MutationObserver(renderBar);
    var watchBanner = function () {
      var banner = document.querySelector('.cookie-banner');
      if (banner && banner !== watchedBanner) {
        watchedBanner = banner;
        bannerObserver.observe(banner, { attributes: true, attributeFilter: ['hidden'] });
      }
      renderBar();
    };
    new MutationObserver(watchBanner).observe(document.body, { childList: true, attributes: true, attributeFilter: ['class'] });
    watchBanner();

    /* A service in the link skips the first question. The page opens in that state, without animating. */
    stepsEl.classList.add('is-measuring');
    if (serviceSelect.value) openStep = 2;
    syncPlace();
    loadAvailability();
    steps[openStep - 1].classList.add('is-settled');
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () { stepsEl.classList.remove('is-measuring'); });
    });

    (async function(){
      try {
        var operation=JSON.parse(sessionStorage.getItem('checkauto-booking-operation') || 'null');
        if(!operation?.id) return;
        var response=await fetch(BOOKING_ENDPOINT+'?operationId='+encodeURIComponent(operation.id),{headers:getHeaders(),cache:'no-store'});
        var result=await response.json();
        if(response.ok && result.booking?.reference){showDone(result.booking);sessionStorage.removeItem('checkauto-booking-operation');}
      } catch(_) { /* Keep the capability so a later retry can recover the saved request. */ }
    })();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBookingForm);
  } else {
    initBookingForm();
  }
})();
