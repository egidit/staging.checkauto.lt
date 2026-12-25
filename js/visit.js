/* What a visitor has chosen during this visit: the language, the town and an unfinished booking.
   It is kept in this browser tab only and disappears with it, so nothing has to be asked first.
   The privacy policy describes it in section 8. Loaded in the head, before anything reads the language. */
(function () {
  'use strict';

  var KEY = 'checkauto-visit';
  var memory = {};

  function read() {
    try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (_) { return memory; }
  }

  window.checkautoVisit = {
    get: function (name) {
      return read()[name];
    },
    /* An empty value forgets the entry. */
    set: function (name, value) {
      var all = read();
      if (value === undefined || value === null || value === '') delete all[name];
      else all[name] = value;
      memory = all;
      try { sessionStorage.setItem(KEY, JSON.stringify(all)); } catch (_) {}
    }
  };

  /* The staging copy asks search engines to leave it out. The real address never gets this. */
  if (/^staging\./.test(location.hostname)) {
    var robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex';
    document.head.appendChild(robots);
  }
})();
