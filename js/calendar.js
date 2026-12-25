/* The calendar of free times, on the booking page and on the page "Mano vizitas" (js/my-visit.js): its words, its dates in Lithuanian
   time, and the free times of the booking system. What a chosen day or time means is up to the page. */
(function () {
  'use strict';

  var ENDPOINT = 'https://ddhhhieitupjixynjrry.supabase.co/functions/v1/public-booking';
  var SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_E-TFw7kuSofnw-xDmBk54w_0Ld0HTyC';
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
      hasTimes: 'yra laisvų laikų',
      loadingSlots: 'Kraunami galimi laikai...',
      availabilityError: 'Laisvų laikų nepavyko įkelti dėl techninės klaidos. Bandykite dar kartą.',
      connectionError: 'Nepavyko susisiekti su rezervacijos sistema. Patikrinkite interneto ryšį ir bandykite dar kartą.',
      slotUnavailable: 'Pasirinktas laikas nebėra prieinamas. Pasirinkite kitą laiką.',
      lastSlotTaken: 'Pasirinktas laikas nebėra prieinamas.'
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
      hasTimes: 'times available',
      loadingSlots: 'Loading available times...',
      availabilityError: 'Available times could not be loaded because of a technical error. Please try again.',
      connectionError: 'Could not connect to the booking system. Check your internet connection and try again.',
      slotUnavailable: 'The selected time is no longer available. Please choose another time.',
      lastSlotTaken: 'The selected time is no longer available.'
    }
  };

  function message(key) {
    return MESSAGES[getActiveLang()][key];
  }

  function getActiveLang() {
    return document.documentElement.lang === 'en' ? 'en' : 'lt';
  }

  function locale() {
    return getActiveLang() === 'en' ? 'en-GB' : 'lt-LT';
  }

  function capitalize(text) {
    return text ? text.charAt(0).toLocaleUpperCase(locale()) + text.slice(1) : '';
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

  /* The free times of a service. Fails with "availabilityError" when the booking system answers with an error. */
  async function load(service, signal) {
    var response = await fetch(ENDPOINT + '?service=' + encodeURIComponent(service), { headers: getHeaders(), signal: signal });
    var data = response.ok ? await response.json() : null;
    if (!data || !Array.isArray(data.slots)) throw new Error('availabilityError');
    return uniqueAvailabilityTimes(data.slots);
  }

  /* calendar: the element .booking-calendar with its parts inside.
     options: selected() is the id of the chosen time; beforeDay(day), onDay() and afterDay() run around the choice of a day. */
  function create(calendar, options) {
    var find = function (selector) { return calendar.querySelector(selector); };
    var daysEl = find('[data-days]');
    var slotOptionsEl = find('[data-booking-slot-options]');
    var noticeEl = find('[data-booking-notice]');
    var previousMonth = find('[data-month-previous]');
    var nextMonth = find('[data-month-next]');
    var nearestButton = find('[data-nearest]');
    var retryButton = find('[data-booking-slot-retry]');
    /* status: idle, loading, ready, availabilityError or connectionError. */
    var view = { status: 'idle', slots: [], day: '', notice: '', loadedAt: 0 };

    function clearElement(element) {
      while (element.firstChild) element.removeChild(element.firstChild);
    }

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
          button.setAttribute('aria-pressed', String(button.dataset.slotId === options.selected()));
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

    function showDay(day, shouldFocus) {
      options.beforeDay(day);
      view.day = day;
      view.notice = '';
      options.onDay();
      renderCalendar();
      if (shouldFocus) daysEl.querySelector('[data-day="' + day + '"]').focus({ preventScroll: true });
      options.afterDay();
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

    previousMonth.addEventListener('click', function () { showMonth(-1); });
    nextMonth.addEventListener('click', function () { showMonth(1); });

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

    return { view: view, slotsOn: slotsOn, render: renderCalendar, showDay: showDay };
  }

  window.checkautoCalendar = {
    create: create, load: load, unique: uniqueAvailabilityTimes, headers: getHeaders, message: message, language: getActiveLang,
    locale: locale, capitalize: capitalize, formatTime: formatTime, dayOf: dayOf, addDays: addDays, formatDay: formatDay, formatFullDay: formatFullDay, formatVisit: formatVisit, formatDeadline: formatDeadline
  };
})();
