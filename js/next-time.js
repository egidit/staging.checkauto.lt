/* The nearest free time, under the homepage's booking button. Without free times, or without an answer
   from the booking system, nothing is shown: no line and no message. */
(function () {
  'use strict';

  var line = document.querySelector('[data-next-time]');
  if (!line) return;
  var ENDPOINT = 'https://ddhhhieitupjixynjrry.supabase.co/functions/v1/public-booking?service=full_inspection';
  var KEY = 'sb_publishable_E-TFw7kuSofnw-xDmBk54w_0Ld0HTyC';
  var nearest = '';
  var askedAt = 0;

  function dayOf(date) {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vilnius' }).format(date);
  }

  /* "rytoj", "pirmadienį" within the coming week, "sausio 5 d." after that. */
  function dayName(date, locale, english) {
    var days = Math.round((Date.parse(dayOf(date)) - Date.parse(dayOf(new Date()))) / 864e5);
    if (days < 2) return days < 1 ? (english ? 'today' : 'šiandien') : (english ? 'tomorrow' : 'rytoj');
    if (days < 7) {
      var weekday = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'Europe/Vilnius' }).format(date);
      return english ? weekday : weekday.replace(/is$/, 'į');
    }
    return new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', timeZone: 'Europe/Vilnius' }).format(date);
  }

  function show() {
    line.hidden = !nearest;
    if (!nearest) return;
    var english = document.documentElement.lang === 'en';
    var locale = english ? 'en-GB' : 'lt-LT';
    var date = new Date(nearest);
    var day = dayName(date, locale, english);
    var time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Vilnius' }).format(date);
    line.querySelector('[data-next-time-value]').textContent = day + ', ' + time;
  }

  function ask() {
    askedAt = Date.now();
    fetch(ENDPOINT, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } })
      .then(function (response) { return response.ok ? response.json() : {}; })
      .catch(function () { return {}; })
      .then(function (data) {
        nearest = (data.slots || []).map(function (slot) { return slot.start_at; }).sort()[0] || '';
        show();
      });
  }

  ask();
  /* Phones keep tabs open for days: someone who comes back sees what is free now. */
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && Date.now() - askedAt > 3e5) ask();
  });
  window.addEventListener('checkauto:languagechange', show);
})();
