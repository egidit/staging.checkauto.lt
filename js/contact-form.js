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
  var TERMS_TEXT_VERSION = 'terms-2026-12-25';
  var PRIVACY_TEXT_VERSION = 'privacy-2026-12-25';
  var MARKETING_CONSENT_TEXT_VERSION = 'booking-form-2026-07-02';
  /* The exact words stand in /data/legal-consents.json, as evidence. New words need a new version there and here. */
  var EARLY_SERVICE_CONSENT_TEXT_VERSION = 'early-service-consent-2026-10-19';

  var MESSAGES = {
    lt: {
      today: 'Šiandien',
      tomorrow: 'Rytoj',
      busyToday: 'Šiandien esame užimti',
      busyTomorrow: 'Rytoj esame užimti',
      busyDay: 'Šią dieną esame užimti',
      arrangeDirectly: 'Paskambinkite arba parašykite, rasime jums tinkamą laiką.',
      timesUnavailable: 'Nepavyko įkelti laikų',
      noTimes: 'Suderinkime laiką tiesiogiai',
      carOrLink: 'Skelbimas arba automobilis',
      carOnly: 'Automobilis',
      carOrLinkExample: 'autoplius.lt/… arba VW Passat, 2015',
      carOnlyExample: 'Markė, modelis, metai',
      linkAdded: 'Skelbimas iš {host}',
      emailSuggestion: 'Ar turėjote omenyje {email}?',
      hasTimes: 'yra laisvų laikų',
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
      loadingSlots: 'Kraunami galimi laikai...',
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
      availabilityError: 'Laisvų laikų nepavyko įkelti dėl techninės klaidos. Bandykite dar kartą.',
      connectionError: 'Nepavyko susisiekti su rezervacijos sistema. Patikrinkite interneto ryšį ir bandykite dar kartą.',
      slotUnavailable: 'Pasirinktas laikas nebėra prieinamas. Pasirinkite kitą laiką.',
      lastSlotTaken: 'Pasirinktas laikas nebėra prieinamas.',
      duplicateRequest: 'Šiam laikui rezervacijos užklausa jau pateikta. Patikrinkite el. paštą dėl jos numerio.',
      requestRejected: 'Rezervacijos duomenų nepavyko priimti. Patikrinkite laukus ir bandykite dar kartą.',
      successReference: 'Užklausos numeris',
      doneHeld: 'Pasirinktą laiką laikinai užrezervavome jums.',
      doneAnswer: 'Atsakysime el. paštu {when}.',
      doneAnswered: 'Atsakymą rasite savo el. pašte.',
      nextReview: 'Peržiūrėsime užklausą ir patvirtinsime ją el. paštu. Tada rezervacija galios.',
      nextHeld: 'Kol peržiūrime užklausą, laikas rezervuotas jums. Kai patvirtinsime, rezervacija galios.',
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
      arrangeDirectly: 'Call or write to us, and we’ll find a time that suits you.',
      timesUnavailable: 'The times could not be loaded',
      noTimes: 'Let’s arrange a time directly',
      carOrLink: 'Listing or car',
      carOnly: 'Car',
      carOrLinkExample: 'autoplius.lt/… or VW Passat, 2015',
      carOnlyExample: 'Make, model, year',
      linkAdded: 'Listing from {host}',
      emailSuggestion: 'Did you mean {email}?',
      hasTimes: 'times available',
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
      loadingSlots: 'Loading available times...',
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
      availabilityError: 'Available times could not be loaded because of a technical error. Please try again.',
      connectionError: 'Could not connect to the booking system. Check your internet connection and try again.',
      slotUnavailable: 'The selected time is no longer available. Please choose another time.',
      lastSlotTaken: 'The selected time is no longer available.',
      duplicateRequest: 'A booking request for this time has already been submitted. Check your email for its reference.',
      requestRejected: 'The booking details could not be accepted. Review the form and try again.',
      successReference: 'Request reference',
      doneHeld: 'We’re holding your chosen time for you.',
      doneAnswer: 'We’ll email our answer {when}.',
      doneAnswered: 'You’ll find our answer in your email.',
      nextReview: 'We’ll review your request and confirm it by email. Your booking is valid from then.',
      nextHeld: 'While we review your request, the time is held for you. Once we confirm it, the booking is valid.',
      emailWarning: 'Your request was saved, but the confirmation email could not be delivered. If it does not arrive, contact us and quote the request reference.',
      rateLimited: 'Too many requests were sent. Please try again later.',
      bookingError: 'The booking request could not be sent because of a technical error. Please try again or email info@checkauto.lt.'
    }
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

  /* A deadline, because the answer can come any time before it: "šiandien iki 12:30", "iki rytojaus 11:20",
     "iki pirmadienio 11:00", "iki sausio 12 d. 11:00". */
  function formatDeadline(value) {
    var day = dayOf(value);
    var time = formatTime(value);
    var days = Math.round((dayToDate(day) - dayToDate(dayOf(Date.now()))) / 864e5);
    var english = getActiveLang() === 'en';
    if (days < 1) return english ? 'by ' + time + ' today' : 'šiandien iki ' + time;
    var name = days < 2 ? (english ? 'tomorrow' : 'rytojaus')
      : days < 7 ? dayText(day, { weekday: 'long' }).replace(/is$/, 'io')
        : dayText(day, { month: 'long', day: 'numeric' });
    return english ? 'by ' + name + ', ' + time : 'iki ' + name + ' ' + time;
  }

  /* "2015 m." and "2.0 l" stay on one line. */
  function keepUnits(text) {
    return String(text || '').replace(/(\d) (m\.|l)(?=[\s,]|$)/g, '$1\u00a0$2');
  }

  /* "Savanorių pr. 5": the number never stands alone on the next line. */
  function keepNumber(address) {
    return address.replace(/ (?=\d)/g, '\u00a0').replace(/ ((?:g|pr|al|pl)\.)/g, '\u00a0$1');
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

  /* A pasted link, alone or inside the text an app shares with it. */
  var LINK = /https?:\/\/\S+|www\.\S+|(?:[a-z0-9-]+\.)+[a-z]{2,}\/\S+/i;
  var MAKES = { bmw: 'BMW', vw: 'Volkswagen', mg: 'MG', ds: 'DS', byd: 'BYD', gmc: 'GMC', mini: 'MINI', seat: 'SEAT', skoda: 'Škoda', kia: 'Kia' };
  var TWO_WORD_MAKES = { 'mercedes benz': 'Mercedes-Benz', 'land rover': 'Land Rover', 'alfa romeo': 'Alfa Romeo', 'aston martin': 'Aston Martin', 'rolls royce': 'Rolls-Royce' };
  var LISTING_WORDS = /^(m|l|universalas|sedanas|hecbekas|hečbekas|visureigis|krosoveris|vienaturis|kupe|coupe|kabrioletas|limuzinas|pikapas|kombi|dyzelinas|benzinas|elektra|dujos|hibridas|automatas|automatine|mechanine|parduodu|parduodamas|skelbimas|skelbimai)$/;

  /* ".../volkswagen-passat-2-0-l-universalas-2015-dyzelinas-8210507.html" is "Volkswagen Passat 2.0 l, 2015 m.".
     Without a readable address the answer is empty, and the visitor writes the name. */
  function carFromLink(link) {
    var part;
    try { part = decodeURIComponent(new URL(link).pathname).split('/').filter(Boolean).pop() || ''; } catch (_) { return ''; }
    var words = part.replace(/\.html?$/i, '').toLowerCase().split(/[-_\s]+/).filter(Boolean);
    while (words.length && /^\d{5,}$/.test(words[words.length - 1])) words.pop();
    while (words.length && LISTING_WORDS.test(words[0])) words.shift();
    if (!words.length || !/^[a-zà-ž]{2,}$/.test(words[0])) return '';

    var pair = words.slice(0, 2).join(' ');
    var make = TWO_WORD_MAKES[pair] || MAKES[words[0]] || words[0].charAt(0).toUpperCase() + words[0].slice(1);
    words = words.slice(TWO_WORD_MAKES[pair] ? 2 : 1);
    var year = '';
    var engine = '';
    var model = [];
    for (var index = 0; index < words.length; index++) {
      var word = words[index];
      if (/^(19[89]\d|20[0-4]\d)$/.test(word)) { year = word; continue; }
      if (/^\d$/.test(word) && /^\d$/.test(words[index + 1] || '') && words[index + 2] === 'l') { engine = word + '.' + words[index + 1] + ' l'; index += 2; continue; }
      if (year || engine || LISTING_WORDS.test(word)) continue;
      var shown = word.length <= 3 || /\d/.test(word) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1);
      /* "cx-5", "x-trail", "cr-v": a letter or two belong to what follows. */
      var last = model[model.length - 1];
      if (last && /^[A-Z]{1,2}$/.test(last)) model[model.length - 1] = last + '-' + shown;
      else model.push(shown);
    }
    if (!model.length) return '';
    var name = [make].concat(model.slice(0, 4)).join(' ') + (engine ? ' ' + engine : '');
    return year ? name + ', ' + year + (getActiveLang() === 'en' ? '' : ' m.') : name;
  }

  var MAILBOXES = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'inbox.lt', 'one.lt', 'mail.lt'];

  /* One letter wrong, missing, extra or swapped. */
  function isSlip(typed, right) {
    if (typed === right || Math.abs(typed.length - right.length) > 1) return false;
    var start = 0;
    while (start < typed.length && typed[start] === right[start]) start++;
    var a = typed.slice(start);
    var b = right.slice(start);
    return a.slice(1) === b || a === b.slice(1) || a.slice(1) === b.slice(1) || (a[0] === b[1] && a[1] === b[0] && a.slice(2) === b.slice(2));
  }

  function correctedEmail(email) {
    var parts = email.trim().toLowerCase().match(/^([^@\s]+)@([^@\s]+)$/);
    if (!parts || MAILBOXES.indexOf(parts[2]) !== -1) return '';
    var right = MAILBOXES.find(function (box) { return isSlip(parts[2], box); }) ||
      (/^(gmail|icloud)(\.[a-z]*)?$/.test(parts[2]) ? parts[2].split('.')[0] + '.com' : '');
    return right ? parts[1] + '@' + right : '';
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
    else if (visit.kind === 'about') note = message('travelIncluded');
    return { text: (key ? message(key) : '{price}'), amount: formatMoney(visit.amount), isFrom: visit.kind === 'from', withTravel: visit.kind === 'about', note: note };
  }

  /* "nuo 100 €" sets its "nuo" smaller than the amount; "apie 195 €" reads as one figure. */
  function renderPrice(element, price, isOnCard) {
    clearElement(element);
    if (!price) return;
    if (!price.isFrom && !(isOnCard && price.withTravel)) {
      element.textContent = price.text.replace('{price}', price.amount);
      return;
    }
    var prefix = document.createElement('span');
    prefix.className = 'booking-price-prefix';
    prefix.textContent = price.text.replace('{price}', '').trim();
    element.append(prefix, ' ' + price.amount);
    /* On the cards the town changes the price before one's eyes, so they say what is in it. */
    if (!price.withTravel) return;
    var travel = prefix.cloneNode();
    travel.textContent = message('withTravel');
    element.append(' ', travel);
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
      ['carLabel', keepUnits(booking.vehicle)],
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
    var linkLine = find('[data-link]');
    var emailInput = document.getElementById('contact-email');
    var phoneInput = document.getElementById('contact-phone');
    var emailSuggestion = find('[data-email-suggest]');
    var vehicleInput = document.getElementById('contact-vehicle');
    var townSelect = find('[data-booking-town]');
    var addressInput = find('[data-booking-address]');
    var locationInput = find('[data-booking-location]');
    var noteInput = document.getElementById('contact-message');
    var termsConsent = find('[data-terms-consent]');
    var earlyServiceConsent = find('[data-early-service-consent]');
    var submitButton = find('[data-contact-form-submit]');
    var submitLabel = find('[data-contact-submit-label]');
    var statusEl = find('[data-contact-form-status]');
    var bar = find('[data-booking-bar]');
    var formView = find('[data-booking-form-view]');
    var doneView = find('[data-booking-done]');
    var stepsEl = find('[data-steps]');
    var steps = Array.prototype.slice.call(form.querySelectorAll('[data-step]'));
    var stepControls = {
      1: [townSelect],
      3: [vehicleInput, addressInput],
      4: ['contact-name', 'contact-phone', 'contact-email'].map(function (id) { return document.getElementById(id); }).concat(termsConsent, earlyServiceConsent)
    };

    var openStep = 1;
    var isSubmitting = false;
    var observedServiceValue = '';
    var submitted = null;
    var settleTimer = 0;
    /* What the calendar shows. status: idle, loading, ready, availabilityError or connectionError. */
    var view = { status: 'idle', slots: [], day: '', notice: '', loadedAt: 0 };
    var compact = window.matchMedia('(max-width: 559px)');
    /* From here up "Your booking" stands beside the steps and holds every answer. */
    var hasCard = window.matchMedia('(min-width: 940px)');
    /* What this browser tab remembers of the visit (js/visit.js). */
    var visit = window.checkautoVisit || { get: function () {}, set: function () {} };
    var draft = visit.get('booking') || {};
    var isRestoring = true;
    /* The same page again: a reload, Back, or a tab the browser had put away. */
    var arrival = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0] || {}).type;
    var isReturn = arrival === 'reload' || arrival === 'back_forward' || Boolean(document.wasDiscarded);

    try {
      /* A link may name the service, but on a return the visitor's own later choice counts. */
      var requestedService = isReturn && draft.service ? '' : new URL(window.location.href).searchParams.get('service');
      if (requestedService === 'full_inspection' || requestedService === 'computer_diagnostics') {
        serviceSelect.value = requestedService;
      } else if (draft.service) {
        serviceSelect.value = draft.service;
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
      return townSelect.value === 'other' ? '' : townSelect.value;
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
      return [1, 2, 3].find(function (step) { return !isStepDone(step); }) || 4;
    }

    /* ---------- Moving the page ---------- */

    /* Where the page is gliding to. A move that starts before it has arrived continues from there, not from halfway. */
    var headingTo = null;
    var headingTimer = 0;

    function moveBy(distance) {
      headingTo = Math.max(0, (headingTo === null ? window.scrollY : headingTo) + distance);
      window.scrollTo({ top: headingTo, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      window.clearTimeout(headingTimer);
      headingTimer = window.setTimeout(function () { headingTo = null; }, 800);
    }

    /* An element's place on the screen once the page has arrived. */
    function placeOf(element) {
      var box = element.getBoundingClientRect();
      var ahead = headingTo === null ? 0 : headingTo - window.scrollY;
      return { top: box.top - ahead, bottom: box.bottom - ahead };
    }

    /* ---------- Steps ---------- */

    function renderSteps() {
      var booking = currentBooking();
      var answers = {
        1: [booking.serviceCode ? message(booking.serviceCode) : '', townSelect.value ? townSelect.options[townSelect.selectedIndex].text : ''],
        2: [!booking.startAt ? '' : compact.matches ? formatDay(dayOf(booking.startAt)) + ', ' + formatTime(booking.startAt) : formatVisit(booking.startAt)],
        3: [keepUnits(booking.vehicle), keepNumber(addressInput.value.trim())],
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
        element.querySelector('h2').hidden = isDone && !hasCard.matches;
        element.querySelector('[data-step-answer]').hidden = !isDone || hasCard.matches;
        element.querySelector('[data-step-edit]').hidden = !isDone;
        element.querySelector('[data-step-value]').textContent = answers[step][0];
        element.querySelector('[data-step-detail]').textContent = answers[step][1] || '';
      });

      serviceButtons.forEach(function (button) {
        button.setAttribute('aria-pressed', String(button.dataset.value === serviceSelect.value));
        renderPrice(button.querySelector('[data-service-price]'), describePrice(button.dataset.value, townSelect.value), true);
      });
      stepsEl.classList.toggle('is-closed', view.status === 'ready' && !view.slots.length && !selectedSlotInput.value);
      renderChoices();
    }

    /* The summary beside the form, and on phones, where the steps hold the answers, the bar with the price. */
    function renderChoices() {
      var booking = currentBooking();
      var price = describePrice(booking.serviceCode, booking.town);
      booking.service = serviceTitle(booking.serviceCode);
      renderSummary(find('[data-booking-summary]'), booking);
      find('[data-bar-label]').textContent = message('priceLabel') + (price && price.withTravel ? ' ' + message('withTravel') : '');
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
    function goToStep(step, isFromHistory) {
      /* Every step is a place in the browser's history, so Back returns to the previous one. */
      var entry = history.state || {};
      if (!isFromHistory && entry.bookingStep !== step) {
        try { history.pushState({ bookingStep: step, depth: (entry.depth || 0) + 1 }, ''); } catch (_) {}
      }
      var before = steps.map(function (element) { return element.className; });
      var target = steps[step - 1];
      openStep = step;
      renderSteps();
      saveDraft();
      var after = steps.map(function (element) { return element.className; });
      var setClasses = function (names) {
        steps.forEach(function (element, index) { element.className = names[index]; });
        void stepsEl.offsetHeight;
      };
      var gap = document.querySelector('.site-header').offsetHeight + (compact.matches ? 8 : 18);

      stepsEl.classList.add('is-measuring');
      void stepsEl.offsetHeight;
      var place = placeOf(target);
      var visible = window.innerHeight - bar.offsetHeight - gap;
      var rest = step === 2 && compact.matches ? Math.min(Math.max(0, place.bottom - place.top - visible), placeOf(calendar).top - place.top - 4) : 0;
      setClasses(before);
      stepsEl.classList.remove('is-measuring');
      void stepsEl.offsetHeight;
      setClasses(after);

      target.querySelector('h2').focus({ preventScroll: true });
      if (place.top < gap - 8 || place.bottom > window.innerHeight - bar.offsetHeight) moveBy(place.top - gap + rest);

      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(function () {
        if (openStep !== step || formView.hidden) return;
        /* On a busy phone the folding may still be on its way. It is finished here, so that everything has its place. */
        stepsEl.classList.add('is-measuring');
        void stepsEl.offsetHeight;
        stepsEl.classList.remove('is-measuring');
        /* Shadows may leave the fold only once it has stopped moving. */
        target.classList.add('is-settled');
        var settledTop = placeOf(target).top;
        if (settledTop < gap - rest - 4 && target.contains(document.activeElement)) moveBy(settledTop - gap + rest);
        showTimes();
      }, 460);
    }

    /* ---------- What has been entered stays for the visit: after a reload, the rules page or another app ---------- */

    function saveDraft() {
      if (isRestoring || submitted) return;
      var slot = selectedSlotInput.value ? selectedSlot() : null;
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
      var put = function (control, value) { if (value && !control.value) control.value = value; };
      put(vehicleInput, draft.vehicle);
      put(linkInput, draft.link);
      /* The town may have been changed on another page since; then the address belongs to the former one. */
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

    /* ---------- A request whose reply was lost ---------- */

    /* The booking system may have saved it. Until that is known nothing may lead to a second request:
       sent again with the same answers it is recognised by this record, and its own time only looks taken. */
    function unansweredRequest() {
      try { return (JSON.parse(sessionStorage.getItem('checkauto-booking-operation') || 'null') || {}).id || ''; } catch (_) { return ''; }
    }

    /* Asks whether it has arrived after all, and then shows the final page. */
    async function recoverRequest() {
      var id = unansweredRequest();
      if (!id) return;
      try {
        var response = await fetch(BOOKING_ENDPOINT + '?operationId=' + encodeURIComponent(id), { headers: getHeaders(), cache: 'no-store' });
        var result = await response.json();
        if (submitted || isSubmitting || !response.ok || !result.booking || !result.booking.reference) return;
        showDone(result.booking);
        sessionStorage.removeItem('checkauto-booking-operation');
      } catch (_) { /* The record stays, so that a later attempt can still find the request. */ }
    }

    /* The record is a version 4 UUID, also where the browser cannot make one by itself (iOS before 15.4). */
    function newRequestId() {
      if (crypto.randomUUID) return crypto.randomUUID();
      return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, function (digit) {
        return (digit ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (digit / 4)))).toString(16);
      });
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

    function mondayOf(day) {
      return addDays(day, -((dayToDate(day).getUTCDay() + 6) % 7));
    }

    /* The weeks of a month that are not over yet. Days of the neighbouring months complete the first and the last week,
       and a month that is almost over still shows two weeks. */
    function weeksOf(month, today) {
      var first = mondayOf(month + '-01');
      if (first < mondayOf(today)) first = mondayOf(today);
      var last = addDays(mondayOf(addDays(addMonths(month, 1) + '-01', -1)), 6);
      return { first: first, last: last > addDays(first, 13) ? last : addDays(first, 13) };
    }

    /* The tab is the chosen day's month, so a tap on a paler day of the next month turns to that month. */
    function renderDays(today, lastMonth) {
      var isReady = view.status === 'ready';
      var month = view.day.slice(0, 7);
      var weeks = weeksOf(month, today);
      var free = {};
      view.slots.forEach(function (slot) { free[dayOf(slot.start_at)] = true; });
      var hadFocus = daysEl.contains(document.activeElement);

      clearElement(daysEl);
      for (var day = weeks.first; day <= weeks.last; day = addDays(day, 1)) {
        var button = document.createElement('button');
        var isSelected = isReady && day === view.day;
        button.type = 'button';
        button.dataset.day = day;
        button.textContent = Number(day.slice(8));
        button.className = 'booking-day' + (free[day] ? ' has-times' : '') + (day === today ? ' is-today' : '') +
          (day.slice(0, 7) === month ? '' : ' is-other-month');
        button.disabled = !isReady || (day < today && !free[day]) || day.slice(0, 7) > lastMonth;
        button.tabIndex = isSelected ? 0 : -1;
        button.setAttribute('aria-pressed', String(isSelected));
        button.setAttribute('aria-label', (day === today ? message('today') + ', ' : '') + formatFullDay(day) + (free[day] ? ', ' + message('hasTimes') : ''));
        daysEl.append(button);
        if (isSelected && hadFocus) button.focus({ preventScroll: true });
      }

      /* The month slides in from the side it lies on. */
      var before = daysEl.dataset.month;
      daysEl.dataset.month = month;
      daysEl.classList.remove('is-next', 'is-previous');
      if (isReady && before && before !== month && calendar.getAttribute('aria-busy') !== 'true') {
        void daysEl.offsetWidth;
        daysEl.classList.add(month > before ? 'is-next' : 'is-previous');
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
      slotOptionsEl.dataset.columns = view.status === 'loading' || slots.length === 4 || slots.length > 6 ? 4 : slots.length < 3 ? 2 : 3;
      /* With nothing left to choose from, the notice only says what happened. */
      var notice = view.notice;
      if (view.status === 'ready' && !view.slots.length) notice = notice === 'slotUnavailable' ? 'lastSlotTaken' : '';
      noticeEl.hidden = !notice;
      noticeEl.textContent = notice ? message(notice) : '';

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
        title.textContent = message(!view.slots.length ? 'noTimes' : view.day === today ? 'busyToday' : view.day === addDays(today, 1) ? 'busyTomorrow' : 'busyDay');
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
      /* Without any times the calendar has nothing to say, and only the ways to reach us are left. */
      calendar.classList.toggle('is-empty', !direct.hidden);
      retryButton.hidden = !hasFailed;
      find('[data-direct-phone]').hidden = hasFailed;
    }

    function renderCalendar() {
      var today = dayOf(Date.now());
      var days = view.slots.map(function (slot) { return dayOf(slot.start_at); });
      if (!view.day || (view.day < today && !slotsOn(view.day).length)) view.day = days[0] || today;

      var month = view.day.slice(0, 7);
      var thisMonth = today.slice(0, 7);
      var lastMonth = [addMonths(thisMonth, 1)].concat(days.map(function (day) { return day.slice(0, 7); })).sort().pop();
      var year = document.createElement('span');
      year.textContent = month.slice(0, 4);
      find('[data-month-title]').replaceChildren(capitalize(dayText(month + '-01', { month: 'long' })) + ' ', year);
      previousMonth.disabled = view.status !== 'ready' || month <= thisMonth;
      nextMonth.disabled = view.status !== 'ready' || month >= lastMonth;

      var weekdays = find('[data-weekdays]');
      clearElement(weekdays);
      for (var index = 0; index < 7; index++) {
        var weekday = document.createElement('span');
        /* 5 January 2026 is a Monday. */
        weekday.textContent = capitalize(dayText(addDays('2026-01-05', index), { weekday: 'short' }));
        weekdays.append(weekday);
      }

      renderDays(today, lastMonth);
      calendar.setAttribute('aria-busy', String(view.status === 'loading'));
      renderTimes(today);
    }

    /* On phones a long month pushes the times down. The page follows, as far as the month's name stays in sight.
       While the steps are still folding nothing has its place yet; the step asks again once it has settled. */
    function showTimes() {
      if (!compact.matches || openStep !== 2 || view.status !== 'ready' || !steps[1].classList.contains('is-settled') || calendar.classList.contains('is-empty')) return;
      var place = placeOf(calendar);
      var hidden = place.bottom + 6 - (window.innerHeight - bar.offsetHeight);
      var room = place.top - document.querySelector('.site-header').offsetHeight - 4;
      var distance = Math.min(hidden, room);
      if (distance > 3) moveBy(distance);
    }

    /* Choosing another day also clears the time, so the summary never shows a time from a day that is not on screen. */
    function showDay(day, shouldFocus) {
      if (day !== view.day && selectedSlotInput.value) {
        selectedSlotInput.value = '';
        renderChoices();
      }
      view.day = day;
      view.notice = '';
      saveDraft();
      renderCalendar();
      if (shouldFocus) daysEl.querySelector('[data-day="' + day + '"]').focus({ preventScroll: true });
      showTimes();
    }

    function showMonth(change) {
      var today = dayOf(Date.now());
      var month = addMonths(view.day.slice(0, 7), change);
      var freeDay = view.slots.map(function (slot) { return dayOf(slot.start_at); })
        .find(function (day) { return day.slice(0, 7) === month; });
      showDay(freeDay || (month === today.slice(0, 7) ? today : month + '-01'));
      var button = change > 0 ? nextMonth : previousMonth;
      (button.disabled ? (change > 0 ? previousMonth : nextMonth) : button).focus({ preventScroll: true });
    }

    /* A refresh asks the same again quietly: what is on the screen stays until the answer, and without one. */
    async function loadAvailability(chosen, isRefresh) {
      var serviceCode = serviceSelect.value;
      var isLost = false;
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

      var controller = new AbortController();
      availabilityController = controller;
      if (!isRefresh) {
        view.status = 'loading';
        renderCalendar();
        renderSteps();
      }

      try {
        var response = await fetch(BOOKING_ENDPOINT + '?service=' + encodeURIComponent(serviceCode), {
          method: 'GET',
          headers: getHeaders(),
          signal: controller.signal
        });

        if (!response.ok) throw new Error('availabilityError');

        var data = await response.json();
        if (!data || !Array.isArray(data.slots)) throw new Error('availabilityError');
        if (isRefresh) chosen = selectedSlot();
        view.slots = uniqueAvailabilityTimes(data.slots);
        view.status = 'ready';
        view.loadedAt = Date.now();
        if (chosen) {
          var same = view.slots.find(function (slot) { return slot.start_at === chosen.start_at; });
          if (!same && (isSubmitting || unansweredRequest())) {
            same = chosen;
            view.slots = uniqueAvailabilityTimes(view.slots.concat(chosen));
          }
          selectedSlotInput.value = same ? same.slot_id : '';
          isLost = !same;
        }
        /* Stay on the day the visitor was looking at while it still has times. */
        if (!slotsOn(view.day).length) view.day = '';
      } catch (error) {
        if (isRefresh || (error && error.name === 'AbortError')) return;
        view.status = error instanceof Error && error.message === 'availabilityError'
          ? 'availabilityError'
          : 'connectionError';
      }
      if (availabilityController !== controller) return;
      if (isLost) view.notice = 'slotUnavailable';
      renderCalendar();
      renderSteps();
      if (!isRefresh) showTimes();
      if (isLost && openStep > 2) goToStep(2);
    }

    /* ---------- Fields ---------- */

    /* A link goes to the listing's own (hidden) field, and the car's name takes its place where it can be read
       from the address. The name can still be changed by hand. */
    function takeLink() {
      var text = vehicleInput.value;
      var found = text.match(LINK);
      if (!found) {
        /* The field has room for a link; a name is as long as the booking system takes it. */
        if (text.length > 180) vehicleInput.value = text.slice(0, 180);
        return;
      }
      var link = found[0].replace(/[),.;]+$/, '');
      if (!/^https?:/i.test(link)) link = 'https://' + link;
      var rest = text.replace(found[0], ' ').replace(/\s+/g, ' ').replace(/^\s*(žiūrėk|žiūrėkite|skelbimas|nuoroda|link)?\s*[:–-]?\s*/i, '').trim();
      linkInput.value = link.slice(0, 500);
      vehicleInput.value = (carFromLink(link) || (/[a-zà-ž]{2,}/i.test(rest) ? rest : '')).slice(0, 180);
      renderLink();
      renderChoices();
      saveDraft();
      showAction();
    }

    /* The line about the listing makes the step taller; the page follows, so its button does not slip under the bar. */
    function showAction() {
      var action = steps[openStep - 1].querySelector('.booking-submit');
      if (!action) return;
      var hidden = placeOf(action).bottom + 14 - (window.innerHeight - bar.offsetHeight);
      if (hidden > 0 && hidden < 120) moveBy(hidden);
    }

    function renderLink() {
      var host = '';
      try { host = linkInput.value ? new URL(linkInput.value).hostname.replace(/^(www|m)\./, '') : ''; } catch (_) { linkInput.value = ''; }
      linkLine.hidden = !host;
      find('[data-link-text]').textContent = host ? message('linkAdded').replace('{host}', host) : '';
      find('[data-car-label]').textContent = message(host ? 'carOnly' : 'carOrLink');
      vehicleInput.placeholder = message(host ? 'carOnlyExample' : 'carOrLinkExample');
    }

    function suggestEmail() {
      var better = correctedEmail(emailInput.value);
      emailSuggestion.hidden = !better;
      emailSuggestion.dataset.email = better;
      emailSuggestion.textContent = better ? message('emailSuggestion').replace('{email}', better) : '';
    }

    function syncPlace() {
      var isOther = townSelect.value === 'other';
      /* In a listed town the address can wait; anywhere else we have to know the place. */
      addressInput.required = isOther;
      find('[data-address-label]').textContent = message(isOther ? 'townAndAddress' : 'address');
      find('[data-address-hint]').textContent = isOther ? '*' : message('addressIfKnown');
      find('[data-address-hint]').className = isOther ? 'required-mark' : 'booking-field-hint';
      addressInput.placeholder = message(isOther ? 'townAndAddressExample' : 'addressExample');
      locationInput.value = place();
    }

    function controlErrorKey(control) {
      var isEmpty = !String(control.value || '').trim();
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
      if (step === 3) takeLink();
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

      /* The booking system answers with the time by which the request is reviewed. It counts the answer time and
         the working hours set in the admin panel, and an unanswered request expires at that very moment. */
      var intro = find('[data-done-intro]');
      var isWaiting = Boolean(submitted.answerBy) && new Date(submitted.answerBy) > Date.now();
      clearElement(intro);
      if (isWaiting) {
        var when = document.createElement('strong');
        var parts = message('doneAnswer').split('{when}');
        when.textContent = formatDeadline(submitted.answerBy) + parts[1];
        intro.append(parts[0], when);
      } else {
        intro.textContent = message(submitted.answerBy ? 'doneAnswered' : 'doneHeld');
      }
      find('[data-done-review]').textContent = message(isWaiting ? 'nextHeld' : 'nextReview');
      warning.hidden = !hasWarning;
      warning.textContent = hasWarning ? message('emailWarning') : '';
    }

    /* booking is empty when a request sent before a reload is recovered: then only the server's reply is known. */
    function showDone(data, booking) {
      submitted = {
        emailDelivery: data.emailDelivery,
        answerBy: data.pendingExpiresAt || '',
        booking: Object.assign({}, booking, {
          startAt: data.requestedStartAt || (booking && booking.startAt) || '',
          reference: String(data.reference)
        })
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
      /* Back from here leaves the page instead of walking through the finished steps. */
      var depth = (history.state || {}).depth || 0;
      if (depth) { try { history.go(-depth); } catch (_) {} }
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
          loadAvailability();
        }
        /* Without a town there is no price yet: the list opens, and the choice then leads on. */
        if (!setControlError(townSelect, true)) {
          renderSteps();
          townSelect.focus({ preventScroll: true });
          try { townSelect.showPicker(); } catch (_) {}
          return;
        }
        goToStep(nextStep());
      });
    });

    steps.forEach(function (element) {
      /* The whole finished row opens the step again; "Keisti" in it is its button. */
      element.querySelector('.booking-step-head').addEventListener('click', function () {
        if (element.classList.contains('is-done')) goToStep(Number(element.dataset.step));
      });
    });

    previousMonth.addEventListener('click', function () { showMonth(-1); });
    nextMonth.addEventListener('click', function () { showMonth(1); });
    /* The button names a day and a time, so it books exactly that. */
    nearestButton.addEventListener('click', function () {
      var slot = slotsOn(nearestButton.dataset.day)[0];
      showDay(nearestButton.dataset.day);
      chooseTime(String(slot.slot_id));
    });
    retryButton.addEventListener('click', function () { loadAvailability(selectedSlot()); });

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
      if ((month < view.day.slice(0, 7) && previousMonth.disabled) || (month > view.day.slice(0, 7) && nextMonth.disabled)) return;
      showDay(day, true);
    });

    slotOptionsEl.addEventListener('click', function (event) {
      var button = event.target.closest('[data-slot-id]');
      if (button) chooseTime(button.dataset.slotId);
    });

    function chooseTime(id) {
      selectedSlotInput.value = id;
      view.notice = '';
      noticeEl.hidden = true;
      slotOptionsEl.querySelectorAll('[data-slot-id]').forEach(function (item) {
        item.setAttribute('aria-pressed', String(item.dataset.slotId === id));
      });
      renderChoices();
      saveDraft();
      window.setTimeout(function () {
        if (openStep === 2 && selectedSlotInput.value) goToStep(nextStep());
      }, reduceMotion.matches ? 0 : 220);
    }

    /* What appears when a field is left moves the page down, so it waits until the tap that left the field has landed.
       Someone who is back in the field by then is still writing. */
    function whenLeft(field, action) {
      field.addEventListener('blur', function () {
        window.setTimeout(function () { if (document.activeElement !== field) action(); }, 300);
      });
    }

    /* Pasted, also from a phone keyboard's clipboard, which only looks like fast typing: read at once.
       Typed: read when the field is left, or half an address would be taken. */
    vehicleInput.addEventListener('input', function (event) {
      var type = event.inputType || '';
      if (/^insert(FromPaste|FromDrop|ReplacementText)$/.test(type) || (type === 'insertText' && (event.data || '').length > 8)) takeLink();
    });
    whenLeft(vehicleInput, takeLink);
    find('[data-link-remove]').addEventListener('click', function () {
      linkInput.value = '';
      renderLink();
      saveDraft();
      vehicleInput.focus();
    });

    /* Numbers copied from contacts and web pages can carry invisible marks, special spaces and dashes. */
    phoneInput.addEventListener('input', function () {
      var plain = phoneInput.value
        .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
        .replace(/[\u00A0\u2000-\u200A\u202F]/g, ' ')
        .replace(/[\u2010-\u2015\u2212]/g, '-');
      if (plain !== phoneInput.value) phoneInput.value = plain;
    });

    whenLeft(emailInput, suggestEmail);
    emailInput.addEventListener('input', function () { emailSuggestion.hidden = true; });
    emailSuggestion.addEventListener('click', function (event) {
      emailInput.value = emailSuggestion.dataset.email;
      /* With the keyboard the focus needs a place; after a tap it would only open the phone's keyboard again. */
      if (event.detail === 0) emailInput.focus();
      emailSuggestion.hidden = true;
      setControlError(emailInput, true);
      saveDraft();
    });

    /* "Next" on the keyboard goes to the next empty field. On the last one it continues, but on a phone the last step's
       keyboard only closes, because it covers the consents that are still to be read. */
    form.addEventListener('keydown', function (event) {
      var field = event.target;
      if (event.key !== 'Enter' || field.tagName !== 'INPUT' || field.type === 'checkbox') return;
      if (field === vehicleInput) takeLink();
      var fields = stepControls[openStep].filter(function (item) {
        return item && item.type !== 'checkbox' && !item.disabled;
      });
      var next = fields.slice(fields.indexOf(field) + 1).find(function (item) { return !item.value || item === addressInput; });
      if (next) {
        event.preventDefault();
        next.focus();
      } else if (openStep === 4 && window.matchMedia('(pointer: coarse)').matches) {
        event.preventDefault();
        field.blur();
      }
    });

    /* A swipe over the days turns the month, like in the phone's own calendar. */
    var swipeStart = null;
    calendar.querySelector('.booking-month').addEventListener('touchstart', function (event) {
      swipeStart = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    calendar.querySelector('.booking-month').addEventListener('touchend', function (event) {
      if (!swipeStart) return;
      var x = event.changedTouches[0].clientX - swipeStart.clientX;
      var y = event.changedTouches[0].clientY - swipeStart.clientY;
      swipeStart = null;
      if (Math.abs(x) < 48 || Math.abs(x) < Math.abs(y) * 1.5) return;
      var button = x < 0 ? nextMonth : previousMonth;
      if (!button.disabled) button.click();
    });
    [compact, hasCard].forEach(function (query) {
      if (query.addEventListener) query.addEventListener('change', renderSteps);
    });

    window.addEventListener('popstate', function (event) {
      if (submitted || !event.state || !event.state.bookingStep) return;
      goToStep(Math.min(event.state.bookingStep, nextStep()), true);
    });
    /* Arrow keys change a closed list at every press, so with the keyboard the step waits for its button. */
    var isByKeyboard = false;
    townSelect.addEventListener('keydown', function () { isByKeyboard = true; });
    townSelect.addEventListener('pointerdown', function () { isByKeyboard = false; });
    townSelect.addEventListener('change', function () {
      /* An address belongs to its town. */
      addressInput.value = '';
      syncPlace();
      setControlError(townSelect, true);
      renderSteps();
      if (openStep === 1 && isStepDone(1) && !isByKeyboard) {
        window.setTimeout(function () { if (openStep === 1) goToStep(nextStep()); }, reduceMotion.matches ? 0 : 450);
      }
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
        saveDraft();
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
        var earlyServiceAccepted = formData.get('earlyServiceConsent') === 'on';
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
          earlyServiceConsent: earlyServiceAccepted,
          earlyServiceConsentTextVersion: EARLY_SERVICE_CONSENT_TEXT_VERSION,
          marketingConsent: marketingAccepted,
          marketingConsentTextVersion: MARKETING_CONSENT_TEXT_VERSION
        };

        var fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload)))),function(byte){return byte.toString(16).padStart(2,'0');}).join('');
        var operation=null;
        try {operation=JSON.parse(sessionStorage.getItem('checkauto-booking-operation') || 'null');} catch(_) {}
        if(!operation || operation.fingerprint!==fingerprint) operation={id:newRequestId(),fingerprint:fingerprint};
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

    /* Phones keep tabs open for days. Someone who comes back sees the times that are free now,
       and the answer's "today" and "tomorrow" on the final page stay true. */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      if (submitted) renderDone();
      else if (!isSubmitting && view.status === 'ready' && Date.now() - view.loadedAt > 3e5) {
        if (unansweredRequest()) recoverRequest();
        loadAvailability(null, true);
      }
    });
    [100, 500, 1500].forEach(function (delay) { setTimeout(adoptRestoredValues, delay); });

    function refreshTexts() {
      renderSteps();
      renderCalendar();
      form.querySelectorAll('[aria-invalid="true"]').forEach(function (control) { setControlError(control, true); });
      if (statusEl.dataset.messageKey) setFormStatus(statusEl.dataset.messageKey);
      if (submitted) renderDone();
    }

    window.addEventListener('checkauto:languagechange', function () {
      renderLink();
      syncPlace();
      if (!emailSuggestion.hidden) suggestEmail();
      refreshTexts();
    });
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
    restoreDraft();
    var savedSlot = draft.slot && draft.service === serviceSelect.value ? draft.slot : null;
    isRestoring = false;
    loadAvailability(savedSlot);
    /* On a return the same step is open; someone who comes from elsewhere goes on with the first unfinished one. */
    openStep = isReturn && draft.step ? Math.min(draft.step, nextStep()) : nextStep();
    renderSteps();
    try { history.replaceState({ bookingStep: openStep, depth: (history.state || {}).depth || 0 }, ''); } catch (_) {}
    var booked = visit.get('booked');
    if (booked && isReturn) showDone(booked.data, booked.booking);
    else visit.set('booked', '');
    steps[openStep - 1].classList.add('is-settled');
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        stepsEl.classList.remove('is-measuring');
        /* A booking that goes on from a later step starts there when all of it does not fit under the finished ones. */
        var box = steps[openStep - 1].getBoundingClientRect();
        if (openStep > 1 && !submitted && window.scrollY < 80 && box.bottom > window.innerHeight - bar.offsetHeight) {
          window.scrollTo({ top: box.top + window.scrollY - document.querySelector('.site-header').offsetHeight - 8, behavior: 'instant' });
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
