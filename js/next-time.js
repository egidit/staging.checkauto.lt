// The nearest free time, under the homepage's booking button. Without free times, or without an answer from the booking
// system, nothing is shown: no line and no message.
(function () {
  'use strict';

  const line = document.querySelector('[data-next-time]');
  if (!line) return;
  const system = window.checkautoBookingSystem;
  let nearest = '';
  let askedAt = 0;

  function dayOf(date) {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vilnius' }).format(date);
  }

  // "rytoj", "pirmadienį" within the coming week, "sausio 5 d." after that.
  function dayName(date, locale, english) {
    const days = Math.round((Date.parse(dayOf(date)) - Date.parse(dayOf(new Date()))) / 864e5);
    if (days < 2) return days < 1 ? (english ? 'today' : 'šiandien') : english ? 'tomorrow' : 'rytoj';
    if (days < 7) {
      const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'Europe/Vilnius' }).format(date);
      return english ? weekday : weekday.replace(/is$/, 'į');
    }
    return new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', timeZone: 'Europe/Vilnius' }).format(date);
  }

  function show() {
    line.hidden = !nearest;
    if (!nearest) return;
    const english = document.documentElement.lang === 'en';
    const locale = english ? 'en-GB' : 'lt-LT';
    const date = new Date(nearest);
    const day = dayName(date, locale, english);
    const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Vilnius' }).format(date);
    line.querySelector('[data-next-time-value]').textContent = `${day}, ${time}`;
  }

  function ask() {
    askedAt = Date.now();
    fetch(`${system.address('public-booking')}?service=full_inspection`, { headers: system.headers })
      .then(response => (response.ok ? response.json() : {}))
      .catch(() => ({}))
      .then(data => {
        nearest = (data.slots || []).map(slot => slot.start_at).sort()[0] || '';
        show();
      });
  }

  ask();
  // Phones keep tabs open for days: someone who comes back sees what is free now.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - askedAt > 3e5) ask();
  });
  window.addEventListener('checkauto:languagechange', show);
})();
