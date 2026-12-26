// The booking form: four steps (service and town, time, car, contact details), a summary with the price next to them, and
// the final page. The free times and the request go to the function public-booking of the booking system.
(function () {
  'use strict';

  const system = window.checkautoBookingSystem;
  const ENDPOINT = system.address('public-booking');
  const TERMS_TEXT_VERSION = 'terms-2026-12-26';
  const PRIVACY_TEXT_VERSION = 'privacy-2026-12-25';
  const MARKETING_CONSENT_TEXT_VERSION = 'booking-form-2026-07-02';
  // The exact words stand in /data/legal-consents.json, as evidence. New words need a new version there and here.
  const EARLY_SERVICE_CONSENT_TEXT_VERSION = 'early-service-consent-2026-10-19';

  const MESSAGES = {
    lt: {
      carOrLink: 'Skelbimas arba automobilis',
      carOnly: 'Automobilis',
      carOrLinkExample: 'autoplius.lt/… arba VW Passat, 2015',
      carOnlyExample: 'Markė, modelis, metai',
      linkAdded: 'Skelbimas iš {host}',
      emailSuggestion: 'Ar turėjote omenyje {email}?',
      noService: 'Čia matysite savo pasirinkimus ir kainą.',
      serviceLabel: 'Patikros tipas',
      timeLabel: 'Laikas',
      carLabel: 'Automobilis',
      placeLabel: 'Vieta',
      priceLabel: 'Kaina',
      priceFrom: 'nuo {price}',
      priceAbout: 'apie {price}',
      travelUnknown: 'Kaune ir iki 20 km nuo miesto kelionė nemokama.',
      withTravel: 'su kelione',
      full_inspection: 'Išsami patikra',
      computer_diagnostics: 'Kompiuterinė diagnostika',
      address: 'Adresas',
      addressIfKnown: '(jei žinote)',
      addressExample: 'Gatvė, aikštelė, salonas',
      townAndAddress: 'Miestas ir adresas',
      townAndAddressExample: 'Pvz., Jonava, Kauno g. 5',
      locationRequired: 'Įrašykite, kur stovi automobilis.',
      travelFree: 'Kelionė Kaune nemokama.',
      travelIncluded: 'Su kelione. Tikslią kainą suderinsime prieš vizitą.',
      travelAgreed: 'Tikslią kainą su kelione suderinsime prieš vizitą.',
      sending: 'Rezervuojama...',
      chooseSlot: 'Pasirinkite vieną iš galimų laikų.',
      chooseLegal: 'Sutikite su taisyklėmis ir privatumo politika.',
      chooseEarlyService: 'Pažymėkite, kad prašote paslaugos pasirinktu laiku.',
      nameRequired: 'Įveskite vardą ir pavardę.',
      phoneRequired: 'Įveskite telefono numerį.',
      phoneInvalid: 'Įveskite tinkamą telefono numerį.',
      emailRequired: 'Įveskite el. pašto adresą.',
      emailInvalid: 'Įveskite tinkamą el. pašto adresą.',
      vehicleRequired: 'Įrašykite, kokį automobilį tikrinsime.',
      townRequired: 'Pasirinkite miestą.',
      duplicateRequest: 'Šiam laikui rezervacijos užklausa jau pateikta. Patikrinkite el. paštą dėl jos numerio.',
      requestRejected: 'Rezervacijos duomenų nepavyko priimti. Patikrinkite laukus ir bandykite dar kartą.',
      successReference: 'Užklausos numeris',
      doneHeld: 'Pasirinktą laiką laikinai užrezervavome jums.',
      doneAnswer: 'Atsakysime el. paštu {when}.',
      doneAnswered: 'Atsakymą rasite savo el. pašte.',
      nextReview: 'Peržiūrėsime užklausą ir patvirtinsime ją el. paštu. Tada rezervacija galios.',
      nextHeld: 'Kol peržiūrime užklausą, laikas rezervuotas jums. Kai patvirtinsime, rezervacija galios.',
      emailWarning:
        'Užklausa išsaugota, tačiau patvirtinimo el. laiško pristatyti nepavyko. Jei jo negaunate, susisiekite ir nurodykite užklausos numerį.',
      rateLimited: 'Išsiųsta per daug užklausų. Bandykite dar kartą vėliau.',
      bookingError: 'Rezervacijos užklausos nepavyko išsiųsti dėl techninės klaidos. Bandykite dar kartą arba rašykite info@checkauto.lt.'
    },
    en: {
      carOrLink: 'Listing or car',
      carOnly: 'Car',
      carOrLinkExample: 'autoplius.lt/… or VW Passat, 2015',
      carOnlyExample: 'Make, model, year',
      linkAdded: 'Listing from {host}',
      emailSuggestion: 'Did you mean {email}?',
      noService: 'Your choices and the price will appear here.',
      serviceLabel: 'Inspection type',
      timeLabel: 'Time',
      carLabel: 'Car',
      placeLabel: 'Place',
      priceLabel: 'Price',
      priceFrom: 'from {price}',
      priceAbout: 'about {price}',
      travelUnknown: 'Travel is free in Kaunas and up to 20 km from the city.',
      withTravel: 'with travel',
      full_inspection: 'Full inspection',
      computer_diagnostics: 'Computer diagnostics',
      address: 'Address',
      addressIfKnown: '(if you know it)',
      addressExample: 'Street, car lot, dealership',
      townAndAddress: 'Town and address',
      townAndAddressExample: 'E.g. Jonava, Kauno g. 5',
      locationRequired: 'Enter where the car is.',
      travelFree: 'Travel is free in Kaunas.',
      travelIncluded: 'Includes travel. We’ll agree the exact price before the visit.',
      travelAgreed: 'We’ll agree the exact price with travel before the visit.',
      sending: 'Reserving...',
      chooseSlot: 'Choose one available time.',
      chooseLegal: 'Accept the Terms and Conditions and acknowledge the Privacy Policy.',
      chooseEarlyService: 'Confirm that you request the service at the selected time.',
      nameRequired: 'Enter your full name.',
      phoneRequired: 'Enter your phone number.',
      phoneInvalid: 'Enter a valid phone number.',
      emailRequired: 'Enter your email address.',
      emailInvalid: 'Enter a valid email address.',
      vehicleRequired: 'Enter which car we should inspect.',
      townRequired: 'Choose a town.',
      duplicateRequest: 'A booking request for this time has already been submitted. Check your email for its reference.',
      requestRejected: 'The booking details could not be accepted. Review the form and try again.',
      successReference: 'Request reference',
      doneHeld: 'We’re holding your chosen time for you.',
      doneAnswer: 'We’ll email our answer {when}.',
      doneAnswered: 'You’ll find our answer in your email.',
      nextReview: 'We’ll review your request and confirm it by email. Your booking is valid from then.',
      nextHeld: 'While we review your request, the time is held for you. Once we confirm it, the booking is valid.',
      emailWarning:
        'Your request was saved, but the confirmation email could not be delivered. If it does not arrive, contact us and quote the request reference.',
      rateLimited: 'Too many requests were sent. Please try again later.',
      bookingError: 'The booking request could not be sent because of a technical error. Please try again or email info@checkauto.lt.'
    }
  };

  const pricing = window.checkautoPricing;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let availabilityController = null;
  // The calendar, its words and its dates: js/calendar.js. The page "Mano vizitas" has the same one.
  const times = window.checkautoCalendar;
  const { language, locale, formatTime, dayOf, formatDay, formatVisit, formatDeadline } = times;

  function message(key) {
    return MESSAGES[language()][key] || MESSAGES.lt[key] || times.message(key);
  }

  function formatMoney(value) {
    return new Intl.NumberFormat(locale(), {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(value);
  }

  // "2015 m." and "2.0 l" stay on one line.
  function keepUnits(text) {
    return String(text || '').replace(/(\d) (m\.|l)(?=[\s,]|$)/g, '$1\u00a0$2');
  }

  // "Savanorių pr. 5": the number never stands alone on the next line.
  function keepNumber(address) {
    return address.replace(/ (?=\d)/g, '\u00a0').replace(/ ((?:g|pr|al|pl)\.)/g, '\u00a0$1');
  }

  function toggleDescription(control, descriptionId, shouldInclude) {
    const ids = String(control.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter(Boolean)
      .filter(id => id !== descriptionId);

    if (shouldInclude) ids.push(descriptionId);

    if (ids.length) {
      control.setAttribute('aria-describedby', ids.join(' '));
    } else {
      control.removeAttribute('aria-describedby');
    }
  }

  // A pasted link, alone or inside the text an app shares with it.
  const LINK = /https?:\/\/\S+|www\.\S+|(?:[a-z0-9-]+\.)+[a-z]{2,}\/\S+/i;
  const MAKES = {
    bmw: 'BMW',
    vw: 'Volkswagen',
    mg: 'MG',
    ds: 'DS',
    byd: 'BYD',
    gmc: 'GMC',
    mini: 'MINI',
    seat: 'SEAT',
    skoda: 'Škoda',
    kia: 'Kia'
  };
  const TWO_WORD_MAKES = {
    'mercedes benz': 'Mercedes-Benz',
    'land rover': 'Land Rover',
    'alfa romeo': 'Alfa Romeo',
    'aston martin': 'Aston Martin',
    'rolls royce': 'Rolls-Royce'
  };
  const LISTING_WORDS =
    /^(m|l|universalas|sedanas|hecbekas|hečbekas|visureigis|krosoveris|vienaturis|kupe|coupe|kabrioletas|limuzinas|pikapas|kombi|dyzelinas|benzinas|elektra|dujos|hibridas|automatas|automatine|mechanine|parduodu|parduodamas|skelbimas|skelbimai)$/;

  // ".../volkswagen-passat-2-0-l-universalas-2015-dyzelinas-8210507.html" is "Volkswagen Passat 2.0 l, 2015 m.". Without
  // a readable address the answer is empty, and the visitor writes the name.
  function carFromLink(link) {
    let part;
    try {
      part = decodeURIComponent(new URL(link).pathname).split('/').filter(Boolean).pop() || '';
    } catch {
      return '';
    }
    let words = part
      .replace(/\.html?$/i, '')
      .toLowerCase()
      .split(/[-_\s]+/)
      .filter(Boolean);
    while (words.length && /^\d{5,}$/.test(words[words.length - 1])) words.pop();
    while (words.length && LISTING_WORDS.test(words[0])) words.shift();
    if (!words.length || !/^[a-zà-ž]{2,}$/.test(words[0])) return '';

    const pair = words.slice(0, 2).join(' ');
    const make = TWO_WORD_MAKES[pair] || MAKES[words[0]] || words[0].charAt(0).toUpperCase() + words[0].slice(1);
    words = words.slice(TWO_WORD_MAKES[pair] ? 2 : 1);
    let year = '';
    let engine = '';
    const model = [];
    for (let index = 0; index < words.length; index++) {
      const word = words[index];
      if (/^(19[89]\d|20[0-4]\d)$/.test(word)) {
        year = word;
        continue;
      }
      if (/^\d$/.test(word) && /^\d$/.test(words[index + 1] || '') && words[index + 2] === 'l') {
        engine = `${word}.${words[index + 1]} l`;
        index += 2;
        continue;
      }
      if (year || engine || LISTING_WORDS.test(word)) continue;
      const shown = word.length <= 3 || /\d/.test(word) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1);
      // "cx-5", "x-trail", "cr-v": a letter or two belong to what follows.
      const last = model[model.length - 1];
      if (last && /^[A-Z]{1,2}$/.test(last)) model[model.length - 1] = `${last}-${shown}`;
      else model.push(shown);
    }
    if (!model.length) return '';
    const name = [make, ...model.slice(0, 4)].join(' ') + (engine ? ` ${engine}` : '');
    return year ? `${name}, ${year}${language() === 'en' ? '' : ' m.'}` : name;
  }

  const MAILBOXES = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'inbox.lt', 'one.lt', 'mail.lt'];

  // One letter wrong, missing, extra or swapped.
  function isSlip(typed, right) {
    if (typed === right || Math.abs(typed.length - right.length) > 1) return false;
    let start = 0;
    while (start < typed.length && typed[start] === right[start]) start++;
    const a = typed.slice(start);
    const b = right.slice(start);
    return (
      a.slice(1) === b || a === b.slice(1) || a.slice(1) === b.slice(1) || (a[0] === b[1] && a[1] === b[0] && a.slice(2) === b.slice(2))
    );
  }

  function correctedEmail(email) {
    const parts = email
      .trim()
      .toLowerCase()
      .match(/^([^@\s]+)@([^@\s]+)$/);
    if (!parts || MAILBOXES.includes(parts[2])) return '';
    const right =
      MAILBOXES.find(box => isSlip(parts[2], box)) || (/^(gmail|icloud)(\.[a-z]*)?$/.test(parts[2]) ? `${parts[2].split('.')[0]}.com` : '');
    return right ? `${parts[1]}@${right}` : '';
  }

  // The price of the visit as it is shown: { text, note }, or null before a service is chosen.
  function describePrice(serviceCode, town) {
    if (!serviceCode) return null;
    const visit = pricing.visit(serviceCode, town);
    const key = { from: 'priceFrom', about: 'priceAbout' }[visit.kind];
    let note = message('travelFree');
    if (!town) note = message('travelUnknown');
    else if (visit.kind === 'from') note = message('travelAgreed');
    else if (visit.kind === 'about') note = message('travelIncluded');
    return {
      text: key ? message(key) : '{price}',
      amount: formatMoney(visit.amount),
      isFrom: visit.kind === 'from',
      withTravel: visit.kind === 'about',
      note
    };
  }

  // "nuo 100 €" sets its "nuo" smaller than the amount; "apie 195 €" reads as one figure.
  function renderPrice(element, price, isOnCard) {
    element.textContent = '';
    if (!price) return;
    if (!price.isFrom && !(isOnCard && price.withTravel)) {
      element.textContent = price.text.replace('{price}', price.amount);
      return;
    }
    const prefix = document.createElement('span');
    prefix.className = 'booking-price-prefix';
    prefix.textContent = price.text.replace('{price}', '').trim();
    element.append(prefix, ` ${price.amount}`);
    // On the cards the town changes the price before one's eyes, so they say what is in it.
    if (!price.withTravel) return;
    const travel = prefix.cloneNode();
    travel.textContent = message('withTravel');
    element.append(' ', travel);
  }

  // The dark summary card, beside the form and on the final page. Rows without a value are left out.
  function renderSummary(element, booking) {
    const previous = {};
    element.querySelectorAll('[data-row]').forEach(row => {
      previous[row.dataset.row] = row.lastElementChild.textContent;
    });
    element.textContent = '';

    const rows = document.createElement('dl');
    [
      ['serviceLabel', booking.service],
      ['timeLabel', booking.startAt ? formatVisit(booking.startAt) : ''],
      ['carLabel', keepUnits(booking.vehicle)],
      ['placeLabel', booking.place]
    ].forEach(item => {
      if (!item[1]) return;
      const row = document.createElement('div');
      const label = document.createElement('dt');
      const value = document.createElement('dd');
      row.dataset.row = item[0];
      if (previous[item[0]] !== item[1]) row.className = 'is-new';
      label.textContent = message(item[0]);
      value.textContent = item[1];
      row.append(label, value);
      rows.append(row);
    });

    if (!rows.childElementCount) {
      const empty = document.createElement('p');
      empty.className = 'booking-summary-empty';
      empty.textContent = message('noService');
      element.append(empty);
    } else {
      element.append(rows);
    }

    const price = describePrice(booking.serviceCode, booking.town);
    if (!price && !booking.reference) return;
    const foot = document.createElement('div');
    foot.className = 'booking-summary-foot';
    if (price) {
      const total = document.createElement('div');
      const totalLabel = document.createElement('span');
      const totalValue = document.createElement('strong');
      const totalNote = document.createElement('small');
      totalLabel.textContent = message('priceLabel');
      renderPrice(totalValue, price);
      totalNote.textContent = price.note;
      total.append(totalLabel, totalValue, totalNote);
      foot.append(total);
    }
    if (booking.reference) {
      const reference = document.createElement('div');
      const referenceLabel = document.createElement('span');
      const referenceValue = document.createElement('b');
      referenceLabel.textContent = message('successReference');
      referenceValue.textContent = booking.reference;
      reference.append(referenceLabel, referenceValue);
      foot.append(reference);
    }
    element.append(foot);
  }

  function initBookingForm() {
    const form = document.querySelector('[data-contact-form]');
    if (!form) return;

    const find = selector => document.querySelector(selector);
    const serviceSelect = find('[data-booking-service]');
    const serviceButtons = [...form.querySelectorAll('[data-service-option]')];
    const selectedSlotInput = find('[data-booking-slot-id]');
    const calendar = find('[data-booking-slots]');
    const slotOptionsEl = find('[data-booking-slot-options]');
    const noticeEl = find('[data-booking-notice]');
    const nearestButton = find('[data-nearest]');
    const retryButton = find('[data-booking-slot-retry]');
    const linkInput = document.getElementById('contact-listing-url');
    const linkLine = find('[data-link]');
    const emailInput = document.getElementById('contact-email');
    const phoneInput = document.getElementById('contact-phone');
    const emailSuggestion = find('[data-email-suggest]');
    const vehicleInput = document.getElementById('contact-vehicle');
    const townSelect = find('[data-booking-town]');
    const addressInput = find('[data-booking-address]');
    const locationInput = find('[data-booking-location]');
    const noteInput = document.getElementById('contact-message');
    const termsConsent = find('[data-terms-consent]');
    const earlyServiceConsent = find('[data-early-service-consent]');
    const submitButton = find('[data-contact-form-submit]');
    const submitLabel = find('[data-contact-submit-label]');
    const statusEl = find('[data-contact-form-status]');
    const bar = find('[data-booking-bar]');
    const formView = find('[data-booking-form-view]');
    const doneView = find('[data-booking-done]');
    const stepsEl = find('[data-steps]');
    const steps = [...form.querySelectorAll('[data-step]')];
    const stepControls = {
      1: [townSelect],
      3: [vehicleInput, addressInput],
      4: [document.getElementById('contact-name'), phoneInput, emailInput, termsConsent, earlyServiceConsent]
    };

    let openStep = 1;
    let isSubmitting = false;
    let observedServiceValue = '';
    let submitted = null;
    let settleTimer = 0;
    const {
      view,
      slotsOn,
      render: renderCalendar,
      showDay
    } = times.create(calendar, {
      selected() {
        return selectedSlotInput.value;
      },
      // Choosing another day also clears the time, so the summary never shows a time from a day that is not on screen.
      beforeDay(day) {
        if (day === view.day || !selectedSlotInput.value) return;
        selectedSlotInput.value = '';
        renderChoices();
      },
      onDay: saveDraft,
      afterDay: showTimes
    });
    const compact = matchMedia('(max-width: 559px)');
    // From here up "Your booking" stands beside the steps and holds every answer.
    const hasCard = matchMedia('(min-width: 940px)');
    // What this browser tab remembers of the visit (js/visit.js).
    const visit = window.checkautoVisit || { get() {}, set() {} };
    const draft = visit.get('booking') || {};
    let isRestoring = true;
    // The same page again: a reload, Back, or a tab the browser had put away.
    const arrival = performance.getEntriesByType('navigation')[0]?.type;
    const isReturn = arrival === 'reload' || arrival === 'back_forward' || Boolean(document.wasDiscarded);

    try {
      // A link may name the service, but on a return the visitor's own later choice counts.
      const requestedService = isReturn && draft.service ? '' : new URL(location.href).searchParams.get('service');
      if (requestedService === 'full_inspection' || requestedService === 'computer_diagnostics') {
        serviceSelect.value = requestedService;
      } else if (draft.service) {
        serviceSelect.value = draft.service;
      }
    } catch {
      // Keep the default selection when the current URL cannot be parsed.
    }
    observedServiceValue = serviceSelect.value;

    // ---------- What has been chosen so far ----------

    function serviceTitle(serviceCode) {
      const button = serviceButtons.find(item => item.dataset.value === serviceCode);
      return button ? button.querySelector('.booking-service-title').textContent : '';
    }

    function selectedSlot() {
      return view.slots.find(slot => String(slot.slot_id || '') === selectedSlotInput.value);
    }

    function town() {
      return townSelect.value === 'other' ? '' : townSelect.value;
    }

    function place() {
      return [town(), addressInput.value.trim()].filter(Boolean).join(', ');
    }

    function currentBooking() {
      const slot = selectedSlotInput.value ? selectedSlot() : null;
      return {
        serviceCode: serviceSelect.value,
        startAt: slot ? slot.start_at : '',
        vehicle: vehicleInput.value.trim(),
        town: townSelect.value,
        place: place()
      };
    }

    function isControlValid(control) {
      if (!control.willValidate) return true;

      if (
        control.required &&
        (control.tagName === 'INPUT' || control.tagName === 'TEXTAREA') &&
        control.type !== 'checkbox' &&
        control.type !== 'radio' &&
        !String(control.value || '').trim()
      ) {
        return false;
      }

      if (control === phoneInput && String(control.value).replace(/\D/g, '').length < 8) return false;
      if (control === emailInput && !/@[^@\s]+\.[^@\s.]{2,}$/.test(control.value.trim())) return false;
      return control.validity.valid;
    }

    function isStepDone(step) {
      if (step === 1) return Boolean(serviceSelect.value) && isControlValid(townSelect);
      if (step === 2) return Boolean(selectedSlotInput.value);
      return stepControls[step].every(isControlValid);
    }

    function nextStep() {
      return [1, 2, 3].find(step => !isStepDone(step)) || 4;
    }

    // ---------- Moving the page ----------

    // Where the page is gliding to. A move that starts before it has arrived continues from there, not from halfway.
    let headingTo = null;
    let headingTimer = 0;

    function moveBy(distance) {
      headingTo = Math.max(0, (headingTo === null ? scrollY : headingTo) + distance);
      scrollTo({ top: headingTo, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      clearTimeout(headingTimer);
      headingTimer = setTimeout(() => {
        headingTo = null;
      }, 800);
    }

    // An element's place on the screen once the page has arrived.
    function placeOf(element) {
      const box = element.getBoundingClientRect();
      const ahead = headingTo === null ? 0 : headingTo - scrollY;
      return { top: box.top - ahead, bottom: box.bottom - ahead };
    }

    // ---------- Steps ----------

    function renderSteps() {
      const booking = currentBooking();
      const answers = {
        1: [
          booking.serviceCode ? message(booking.serviceCode) : '',
          townSelect.value ? townSelect.options[townSelect.selectedIndex].text : ''
        ],
        2: [
          !booking.startAt
            ? ''
            : compact.matches
              ? `${formatDay(dayOf(booking.startAt))}, ${formatTime(booking.startAt)}`
              : formatVisit(booking.startAt)
        ],
        3: [keepUnits(booking.vehicle), keepNumber(addressInput.value.trim())],
        4: ['']
      };

      steps.forEach(element => {
        const step = Number(element.dataset.step);
        const isOpen = step === openStep;
        const isDone = !isOpen && step < 4 && isStepDone(step);
        element.classList.toggle('is-open', isOpen);
        element.classList.toggle('is-done', isDone);
        element.classList.toggle('is-waiting', !isOpen && !isDone);
        if (!isOpen) element.classList.remove('is-settled');
        element.querySelector('[data-step-fold]').inert = !isOpen;
        element.querySelector('h2').hidden = isDone && !hasCard.matches;
        element.querySelector('[data-step-answer]').hidden = !isDone || hasCard.matches;
        element.querySelector('[data-step-edit]').hidden = !isDone;
        element.querySelector('[data-step-value]').textContent = answers[step][0];
        element.querySelector('[data-step-detail]').textContent = answers[step][1] || '';
      });

      serviceButtons.forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.value === serviceSelect.value));
        renderPrice(button.querySelector('[data-service-price]'), describePrice(button.dataset.value, townSelect.value), true);
      });
      stepsEl.classList.toggle('is-closed', view.status === 'ready' && !view.slots.length && !selectedSlotInput.value);
      renderChoices();
    }

    // The summary beside the form, and on phones, where the steps hold the answers, the bar with the price.
    function renderChoices() {
      const booking = currentBooking();
      const price = describePrice(booking.serviceCode, booking.town);
      booking.service = serviceTitle(booking.serviceCode);
      renderSummary(find('[data-booking-summary]'), booking);
      find('[data-bar-label]').textContent = message('priceLabel') + (price && price.withTravel ? ` ${message('withTravel')}` : '');
      renderPrice(find('[data-bar-price]'), price);
      renderBar();
    }

    // Like the homepage booking bar, it makes way for the cookie banner and the open menu.
    function renderBar() {
      const banner = document.querySelector('.cookie-banner');
      const isVisible =
        Boolean(serviceSelect.value) && !formView.hidden && !(banner && !banner.hidden) && !document.body.classList.contains('nav-open');
      bar.classList.toggle('is-visible', isVisible);
    }

    // Open a step, and bring it to the top of the screen unless all of it already shows. The other steps fold at the
    // same time, so the final position is measured first with the animation switched off.
    function goToStep(step, isFromHistory) {
      // Every step is a place in the browser's history, so Back returns to the previous one.
      const entry = history.state || {};
      if (!isFromHistory && entry.bookingStep !== step) {
        try {
          history.pushState({ bookingStep: step, depth: (entry.depth || 0) + 1 }, '');
        } catch {}
      }
      const before = steps.map(element => element.className);
      const target = steps[step - 1];
      openStep = step;
      renderSteps();
      saveDraft();
      const after = steps.map(element => element.className);
      const setClasses = names => {
        steps.forEach((element, index) => {
          element.className = names[index];
        });
        void stepsEl.offsetHeight;
      };
      const gap = document.querySelector('.site-header').offsetHeight + (compact.matches ? 8 : 18);

      stepsEl.classList.add('is-measuring');
      void stepsEl.offsetHeight;
      const place = placeOf(target);
      const visible = innerHeight - bar.offsetHeight - gap;
      const rest =
        step === 2 && compact.matches
          ? Math.min(Math.max(0, place.bottom - place.top - visible), placeOf(calendar).top - place.top - 4)
          : 0;
      setClasses(before);
      stepsEl.classList.remove('is-measuring');
      void stepsEl.offsetHeight;
      setClasses(after);

      target.querySelector('h2').focus({ preventScroll: true });
      if (place.top < gap - 8 || place.bottom > innerHeight - bar.offsetHeight) moveBy(place.top - gap + rest);

      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        if (openStep !== step || formView.hidden) return;
        // On a busy phone the folding may still be on its way. It is finished here, so that everything has its place.
        stepsEl.classList.add('is-measuring');
        void stepsEl.offsetHeight;
        stepsEl.classList.remove('is-measuring');
        // Shadows may leave the fold only once it has stopped moving.
        target.classList.add('is-settled');
        const settledTop = placeOf(target).top;
        if (settledTop < gap - rest - 4 && target.contains(document.activeElement)) moveBy(settledTop - gap + rest);
        showTimes();
      }, 460);
    }

    // ---------- What has been entered stays for the visit: after a reload, the rules page or another app ----------

    function saveDraft() {
      if (isRestoring || submitted) return;
      const slot = selectedSlotInput.value ? selectedSlot() : null;
      visit.set('booking', {
        service: serviceSelect.value,
        slot: slot || null,
        vehicle: vehicleInput.value,
        link: linkInput.value,
        town: townSelect.value,
        address: addressInput.value,
        note: noteInput.value,
        name: document.getElementById('contact-name').value,
        phone: phoneInput.value,
        email: emailInput.value,
        step: openStep
      });
      visit.set('town', townSelect.value === 'other' ? '' : townSelect.value);
    }

    function restoreDraft() {
      const put = (control, value) => {
        if (value && !control.value) control.value = value;
      };
      put(vehicleInput, draft.vehicle);
      put(linkInput, draft.link);
      // The town may have been changed on another page since; then the address belongs to the former one.
      put(townSelect, visit.get('town') || draft.town);
      if (townSelect.value === draft.town) put(addressInput, draft.address);
      put(noteInput, draft.note);
      put(document.getElementById('contact-name'), draft.name);
      put(phoneInput, draft.phone);
      put(emailInput, draft.email);
      if (noteInput.value) showNote();
      syncPlace();
      renderLink();
    }

    // ---------- A request whose reply was lost ----------

    // The booking system may have saved it. Until that is known nothing may lead to a second request: sent again with
    // the same answers it is recognised by this record, and its own time only looks taken.
    function unansweredRequest() {
      try {
        return (JSON.parse(sessionStorage.getItem('checkauto-booking-operation') || 'null') || {}).id || '';
      } catch {
        return '';
      }
    }

    // Asks whether it has arrived after all, and then shows the final page.
    async function recoverRequest() {
      const id = unansweredRequest();
      if (!id) return;
      try {
        const response = await fetch(`${ENDPOINT}?operationId=${encodeURIComponent(id)}`, {
          headers: system.headers,
          cache: 'no-store'
        });
        const result = await response.json();
        if (submitted || isSubmitting || !response.ok || !result.booking || !result.booking.reference) return;
        showDone(result.booking);
        sessionStorage.removeItem('checkauto-booking-operation');
      } catch {
        // The record stays, so that a later attempt can still find the request.
      }
    }

    // ---------- Calendar ----------

    // On phones a long month pushes the times down. The page follows, as far as the month's name stays in sight. While
    // the steps are still folding nothing has its place yet; the step asks again once it has settled.
    function showTimes() {
      if (
        !compact.matches ||
        openStep !== 2 ||
        view.status !== 'ready' ||
        !steps[1].classList.contains('is-settled') ||
        calendar.classList.contains('is-empty')
      )
        return;
      const place = placeOf(calendar);
      const hidden = place.bottom + 6 - (innerHeight - bar.offsetHeight);
      const room = place.top - document.querySelector('.site-header').offsetHeight - 4;
      const distance = Math.min(hidden, room);
      if (distance > 3) moveBy(distance);
    }

    // A refresh asks the same again quietly: what is on the screen stays until the answer, and without one.
    async function loadAvailability(chosen, isRefresh) {
      const serviceCode = serviceSelect.value;
      let isLost = false;
      if (!isRefresh) {
        selectedSlotInput.value = chosen ? chosen.slot_id : '';
        view.slots = chosen ? [chosen] : [];
        if (chosen) view.day = dayOf(chosen.start_at);
      }
      if (availabilityController) availabilityController.abort();

      if (!serviceCode) {
        view.status = 'idle';
        renderCalendar();
        renderSteps();
        return;
      }

      const controller = new AbortController();
      availabilityController = controller;
      if (!isRefresh) {
        view.status = 'loading';
        renderCalendar();
        renderSteps();
      }

      try {
        const slots = await times.load(serviceCode, controller.signal);
        if (isRefresh) chosen = selectedSlot();
        view.slots = slots;
        view.status = 'ready';
        view.loadedAt = Date.now();
        if (chosen) {
          let same = view.slots.find(slot => slot.start_at === chosen.start_at);
          if (!same && (isSubmitting || unansweredRequest())) {
            same = chosen;
            view.slots = times.unique([...view.slots, chosen]);
          }
          selectedSlotInput.value = same ? same.slot_id : '';
          isLost = !same;
        }
        // Stay on the day the visitor was looking at while it still has times.
        if (!slotsOn(view.day).length) view.day = '';
      } catch (error) {
        if (isRefresh || (error && error.name === 'AbortError')) return;
        view.status = error instanceof Error && error.message === 'availabilityError' ? 'availabilityError' : 'connectionError';
      }
      if (availabilityController !== controller) return;
      if (isLost) view.notice = 'slotUnavailable';
      renderCalendar();
      renderSteps();
      if (!isRefresh) showTimes();
      if (isLost && openStep > 2) goToStep(2);
    }

    // ---------- Fields ----------

    // A link goes to the listing's own (hidden) field, and the car's name takes its place where it can be read from the
    // address. The name can still be changed by hand.
    function takeLink() {
      const text = vehicleInput.value;
      const found = text.match(LINK);
      if (!found) {
        // The field has room for a link; a name is as long as the booking system takes it.
        if (text.length > 180) vehicleInput.value = text.slice(0, 180);
        return;
      }
      let link = found[0].replace(/[),.;]+$/, '');
      if (!/^https?:/i.test(link)) link = `https://${link}`;
      const rest = text
        .replace(found[0], ' ')
        .replace(/\s+/g, ' ')
        .replace(/^\s*(žiūrėk|žiūrėkite|skelbimas|nuoroda|link)?\s*[:–-]?\s*/i, '')
        .trim();
      linkInput.value = link.slice(0, 500);
      vehicleInput.value = (carFromLink(link) || (/[a-zà-ž]{2,}/i.test(rest) ? rest : '')).slice(0, 180);
      renderLink();
      renderChoices();
      saveDraft();
      showAction();
    }

    // The line about the listing makes the step taller; the page follows, so its button does not slip under the bar.
    function showAction() {
      const action = steps[openStep - 1].querySelector('.booking-submit');
      if (!action) return;
      const hidden = placeOf(action).bottom + 14 - (innerHeight - bar.offsetHeight);
      if (hidden > 0 && hidden < 120) moveBy(hidden);
    }

    function renderLink() {
      let host = '';
      try {
        host = linkInput.value ? new URL(linkInput.value).hostname.replace(/^(www|m)\./, '') : '';
      } catch {
        linkInput.value = '';
      }
      linkLine.hidden = !host;
      find('[data-link-text]').textContent = host ? message('linkAdded').replace('{host}', host) : '';
      find('[data-car-label]').textContent = message(host ? 'carOnly' : 'carOrLink');
      vehicleInput.placeholder = message(host ? 'carOnlyExample' : 'carOrLinkExample');
    }

    function suggestEmail() {
      const better = correctedEmail(emailInput.value);
      emailSuggestion.hidden = !better;
      emailSuggestion.dataset.email = better;
      emailSuggestion.textContent = better ? message('emailSuggestion').replace('{email}', better) : '';
    }

    function syncPlace() {
      const isOther = townSelect.value === 'other';
      // In a listed town the address can wait; anywhere else we have to know the place.
      addressInput.required = isOther;
      find('[data-address-label]').textContent = message(isOther ? 'townAndAddress' : 'address');
      find('[data-address-hint]').textContent = isOther ? '*' : message('addressIfKnown');
      find('[data-address-hint]').className = isOther ? 'required-mark' : 'booking-field-hint';
      addressInput.placeholder = message(isOther ? 'townAndAddressExample' : 'addressExample');
      locationInput.value = place();
    }

    function controlErrorKey(control) {
      const isEmpty = !String(control.value || '').trim();
      if (control === vehicleInput) return 'vehicleRequired';
      if (control === townSelect) return 'townRequired';
      if (control === addressInput) return 'locationRequired';
      if (control === termsConsent) return 'chooseLegal';
      if (control === earlyServiceConsent) return 'chooseEarlyService';
      if (control.id === 'contact-phone') return isEmpty ? 'phoneRequired' : 'phoneInvalid';
      if (control.id === 'contact-email') return isEmpty ? 'emailRequired' : 'emailInvalid';
      return 'nameRequired';
    }

    function setControlError(control, shouldShow) {
      const isInvalid = shouldShow && !isControlValid(control);
      const errorEl = document.getElementById(`${control.id}-error`);
      if (isInvalid) control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');
      errorEl.hidden = !isInvalid;
      errorEl.textContent = isInvalid ? message(controlErrorKey(control)) : '';
      toggleDescription(control, errorEl.id, isInvalid);
      return !isInvalid;
    }

    // Show what is missing in a step and move to the first such field.
    function validateStep(step) {
      if (step === 3) takeLink();
      const invalid = stepControls[step].filter(control => !setControlError(control, true));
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

    // ---------- The final page ----------

    function renderDone() {
      const warning = find('[data-booking-done-warning]');
      const hasWarning = Boolean(submitted.emailDelivery && submitted.emailDelivery.warning);
      submitted.booking.service = serviceTitle(submitted.booking.serviceCode);
      renderSummary(find('[data-booking-done-summary]'), submitted.booking);

      // The booking system answers with the time by which the request is reviewed. It counts the answer time and the
      // working hours set in the admin panel, and an unanswered request expires at that very moment.
      const intro = find('[data-done-intro]');
      const isWaiting = Boolean(submitted.answerBy) && new Date(submitted.answerBy) > Date.now();
      intro.textContent = '';
      if (isWaiting) {
        const when = document.createElement('strong');
        const parts = message('doneAnswer').split('{when}');
        when.textContent = formatDeadline(submitted.answerBy) + parts[1];
        intro.append(parts[0], when);
      } else {
        intro.textContent = message(submitted.answerBy ? 'doneAnswered' : 'doneHeld');
      }
      find('[data-done-review]').textContent = message(isWaiting ? 'nextHeld' : 'nextReview');
      warning.hidden = !hasWarning;
      warning.textContent = hasWarning ? message('emailWarning') : '';
    }

    // booking is empty when a request sent before a reload is recovered: then only the server's reply is known.
    function showDone(data, booking) {
      submitted = {
        emailDelivery: data.emailDelivery,
        answerBy: data.pendingExpiresAt || '',
        booking: { ...booking, startAt: data.requestedStartAt || (booking && booking.startAt) || '', reference: String(data.reference) }
      };
      visit.set('booking', '');
      visit.set('booked', {
        data: {
          reference: data.reference,
          requestedStartAt: data.requestedStartAt,
          pendingExpiresAt: data.pendingExpiresAt,
          emailDelivery: { warning: Boolean(data.emailDelivery && data.emailDelivery.warning) }
        },
        booking: booking || null
      });
      // Back from here leaves the page instead of walking through the finished steps.
      const depth = (history.state || {}).depth || 0;
      if (depth) {
        try {
          history.go(-depth);
        } catch {}
      }
      renderDone();
      formView.hidden = true;
      doneView.hidden = false;
      renderBar();
      document.getElementById('booking-done-title').focus({ preventScroll: true });
      // For a few frames, because a scroll that is still gliding can move the page once more.
      let frames = 0;
      const holdAtTop = () => {
        scrollTo({ top: 0, behavior: 'instant' });
        frames += 1;
        if (frames < 10) requestAnimationFrame(holdAtTop);
      };
      holdAtTop();
    }

    // ---------- Events ----------

    serviceButtons.forEach(button => {
      button.addEventListener('click', () => {
        if (serviceSelect.value !== button.dataset.value) {
          serviceSelect.value = button.dataset.value;
          observedServiceValue = serviceSelect.value;
          view.notice = '';
          view.day = '';
          loadAvailability();
        }
        // Without a town there is no price yet: the list opens, and the choice then leads on.
        if (!setControlError(townSelect, true)) {
          renderSteps();
          townSelect.focus({ preventScroll: true });
          try {
            townSelect.showPicker();
          } catch {}
          return;
        }
        goToStep(nextStep());
      });
    });

    steps.forEach(element => {
      // The whole finished row opens the step again; "Keisti" in it is its button.
      element.querySelector('.booking-step-head').addEventListener('click', () => {
        if (element.classList.contains('is-done')) goToStep(Number(element.dataset.step));
      });
    });

    // The button names a day and a time, so it books exactly that.
    nearestButton.addEventListener('click', () => {
      const slot = slotsOn(nearestButton.dataset.day)[0];
      showDay(nearestButton.dataset.day);
      chooseTime(String(slot.slot_id));
    });
    retryButton.addEventListener('click', () => {
      loadAvailability(selectedSlot());
    });

    slotOptionsEl.addEventListener('click', event => {
      const button = event.target.closest('[data-slot-id]');
      if (button) chooseTime(button.dataset.slotId);
    });

    function chooseTime(id) {
      selectedSlotInput.value = id;
      view.notice = '';
      noticeEl.hidden = true;
      slotOptionsEl.querySelectorAll('[data-slot-id]').forEach(item => {
        item.setAttribute('aria-pressed', String(item.dataset.slotId === id));
      });
      renderChoices();
      saveDraft();
      setTimeout(
        () => {
          if (openStep === 2 && selectedSlotInput.value) goToStep(nextStep());
        },
        reduceMotion.matches ? 0 : 220
      );
    }

    // What appears when a field is left moves the page down, so it waits until the tap that left the field has landed.
    // Someone who is back in the field by then is still writing.
    function whenLeft(field, action) {
      field.addEventListener('blur', () => {
        setTimeout(() => {
          if (document.activeElement !== field) action();
        }, 300);
      });
    }

    // Pasted, also from a phone keyboard's clipboard, which only looks like fast typing: read at once. Typed: read when
    // the field is left, or half an address would be taken.
    vehicleInput.addEventListener('input', event => {
      const type = event.inputType || '';
      if (/^insert(FromPaste|FromDrop|ReplacementText)$/.test(type) || (type === 'insertText' && (event.data || '').length > 8)) takeLink();
    });
    whenLeft(vehicleInput, takeLink);
    find('[data-link-remove]').addEventListener('click', () => {
      linkInput.value = '';
      renderLink();
      saveDraft();
      vehicleInput.focus();
    });

    // Numbers copied from contacts and web pages can carry invisible marks, special spaces and dashes.
    phoneInput.addEventListener('input', () => {
      const plain = phoneInput.value
        .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
        .replace(/[\u00A0\u2000-\u200A\u202F]/g, ' ')
        .replace(/[\u2010-\u2015\u2212]/g, '-');
      if (plain !== phoneInput.value) phoneInput.value = plain;
    });

    whenLeft(emailInput, suggestEmail);
    emailInput.addEventListener('input', () => {
      emailSuggestion.hidden = true;
    });
    emailSuggestion.addEventListener('click', event => {
      emailInput.value = emailSuggestion.dataset.email;
      // With the keyboard the focus needs a place; after a tap it would only open the phone's keyboard again.
      if (event.detail === 0) emailInput.focus();
      emailSuggestion.hidden = true;
      setControlError(emailInput, true);
      saveDraft();
    });

    // "Next" on the keyboard goes to the next empty field. On the last one it continues, but on a phone the last step's
    // keyboard only closes, because it covers the consents that are still to be read.
    form.addEventListener('keydown', event => {
      const field = event.target;
      if (event.key !== 'Enter' || field.tagName !== 'INPUT' || field.type === 'checkbox') return;
      if (field === vehicleInput) takeLink();
      const fields = stepControls[openStep].filter(item => item.type !== 'checkbox' && !item.disabled);
      const next = fields.slice(fields.indexOf(field) + 1).find(item => !item.value || item === addressInput);
      if (next) {
        event.preventDefault();
        next.focus();
      } else if (openStep === 4 && matchMedia('(pointer: coarse)').matches) {
        event.preventDefault();
        field.blur();
      }
    });

    [compact, hasCard].forEach(query => {
      query.addEventListener('change', renderSteps);
    });

    window.addEventListener('popstate', event => {
      if (submitted || !event.state || !event.state.bookingStep) return;
      goToStep(Math.min(event.state.bookingStep, nextStep()), true);
    });
    // Arrow keys change a closed list at every press, so with the keyboard the step waits for its button.
    let isByKeyboard = false;
    townSelect.addEventListener('keydown', () => {
      isByKeyboard = true;
    });
    townSelect.addEventListener('pointerdown', () => {
      isByKeyboard = false;
    });
    townSelect.addEventListener('change', () => {
      // An address belongs to its town.
      addressInput.value = '';
      syncPlace();
      setControlError(townSelect, true);
      renderSteps();
      if (openStep === 1 && isStepDone(1) && !isByKeyboard) {
        setTimeout(
          () => {
            if (openStep === 1) goToStep(nextStep());
          },
          reduceMotion.matches ? 0 : 450
        );
      }
    });

    find('[data-note-toggle]').addEventListener('click', () => {
      showNote();
      noteInput.focus();
    });

    function showNote() {
      find('[data-note-toggle]').hidden = true;
      find('[data-note-field]').hidden = false;
    }

    ['input', 'change'].forEach(type => {
      form.addEventListener(type, event => {
        syncPlace();
        if (event.target.hasAttribute('aria-invalid')) setControlError(event.target, true);
        if (statusEl.dataset.messageKey) setFormStatus('');
        renderChoices();
        saveDraft();
      });
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (isSubmitting) return;
      syncPlace();

      // Enter in a field sends the form from any step; before the last one it only continues.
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

      const booking = currentBooking();
      setFormStatus('');
      setBookingSubmitting(true);

      try {
        const formData = new FormData(form);
        const termsAccepted = formData.get('termsConsent') === 'on';
        const earlyServiceAccepted = formData.get('earlyServiceConsent') === 'on';
        const marketingAccepted = formData.get('marketingConsent') === 'on';
        const payload = {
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
          pageUrl: location.href,
          language: language(),
          termsAccepted,
          termsTextVersion: TERMS_TEXT_VERSION,
          privacyAccepted: termsAccepted,
          privacyTextVersion: PRIVACY_TEXT_VERSION,
          earlyServiceConsent: earlyServiceAccepted,
          earlyServiceConsentTextVersion: EARLY_SERVICE_CONSENT_TEXT_VERSION,
          marketingConsent: marketingAccepted,
          marketingConsentTextVersion: MARKETING_CONSENT_TEXT_VERSION
        };

        const fingerprint = Array.from(
          new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(payload)))),
          byte => byte.toString(16).padStart(2, '0')
        ).join('');
        let operation = null;
        try {
          operation = JSON.parse(sessionStorage.getItem('checkauto-booking-operation') || 'null');
        } catch {}
        if (!operation || operation.fingerprint !== fingerprint) operation = { id: system.newId(), fingerprint };
        payload.operationId = operation.id;
        try {
          sessionStorage.setItem('checkauto-booking-operation', JSON.stringify(operation));
        } catch {}

        const response = await fetch(ENDPOINT, {
          method: 'POST',
          headers: system.headers,
          body: JSON.stringify(payload)
        });

        const responseBody = await response.json().catch(() => null);

        if (!response.ok) {
          if (response.status === 429) throw new Error('rateLimited');
          if (response.status === 409)
            throw new Error(responseBody?.code === 'duplicate_booking_request' ? 'duplicateRequest' : 'slotUnavailable');
          if (response.status >= 400 && response.status < 500) throw new Error('requestRejected');
          throw new Error('bookingError');
        }

        if (!responseBody?.ok || !responseBody.reference) throw new Error('connectionError');
        try {
          sessionStorage.removeItem('checkauto-booking-operation');
        } catch {}
        showDone(responseBody, booking);
        form.reset();
      } catch (error) {
        const knownErrors = ['rateLimited', 'slotUnavailable', 'duplicateRequest', 'requestRejected', 'bookingError'];
        const key = error instanceof Error && knownErrors.includes(error.message) ? error.message : 'connectionError';

        if (['slotUnavailable', 'requestRejected'].includes(key)) {
          try {
            sessionStorage.removeItem('checkauto-booking-operation');
          } catch {}
        }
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

    // Browsers can put earlier answers back into the fields after the page has loaded.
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

    // Phones keep tabs open for days. Someone who comes back sees the times that are free now, and the answer's "today"
    // and "tomorrow" on the final page stay true.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      if (submitted) renderDone();
      else if (!isSubmitting && view.status === 'ready' && Date.now() - view.loadedAt > 3e5) {
        if (unansweredRequest()) recoverRequest();
        loadAvailability(null, true);
      }
    });
    [100, 500, 1500].forEach(delay => {
      setTimeout(adoptRestoredValues, delay);
    });

    function refreshTexts() {
      renderSteps();
      renderCalendar();
      form.querySelectorAll('[aria-invalid="true"]').forEach(control => {
        setControlError(control, true);
      });
      if (statusEl.dataset.messageKey) setFormStatus(statusEl.dataset.messageKey);
      if (submitted) renderDone();
    }

    window.addEventListener('checkauto:languagechange', () => {
      renderLink();
      syncPlace();
      if (!emailSuggestion.hidden) suggestEmail();
      refreshTexts();
    });
    window.addEventListener('checkauto:pricechange', refreshTexts);

    let watchedBanner = null;
    const bannerObserver = new MutationObserver(renderBar);
    const watchBanner = () => {
      const banner = document.querySelector('.cookie-banner');
      if (banner && banner !== watchedBanner) {
        watchedBanner = banner;
        bannerObserver.observe(banner, { attributes: true, attributeFilter: ['hidden'] });
      }
      renderBar();
    };
    new MutationObserver(watchBanner).observe(document.body, { childList: true, attributes: true, attributeFilter: ['class'] });
    watchBanner();

    // A service in the link skips the first question. The page opens in that state, without animating.
    stepsEl.classList.add('is-measuring');
    restoreDraft();
    const savedSlot = draft.slot && draft.service === serviceSelect.value ? draft.slot : null;
    isRestoring = false;
    loadAvailability(savedSlot);
    // On a return the same step is open; someone who comes from elsewhere goes on with the first unfinished one.
    openStep = isReturn && draft.step ? Math.min(draft.step, nextStep()) : nextStep();
    renderSteps();
    try {
      history.replaceState({ bookingStep: openStep, depth: (history.state || {}).depth || 0 }, '');
    } catch {}
    const booked = visit.get('booked');
    if (booked && isReturn) showDone(booked.data, booked.booking);
    else visit.set('booked', '');
    steps[openStep - 1].classList.add('is-settled');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        stepsEl.classList.remove('is-measuring');
        // A booking that goes on from a later step starts there when all of it does not fit under the finished ones.
        const box = steps[openStep - 1].getBoundingClientRect();
        if (openStep > 1 && !submitted && scrollY < 80 && box.bottom > innerHeight - bar.offsetHeight) {
          scrollTo({ top: box.top + scrollY - document.querySelector('.site-header').offsetHeight - 8, behavior: 'instant' });
        }
      });
    });

    recoverRequest();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBookingForm);
  } else {
    initBookingForm();
  }
})();
