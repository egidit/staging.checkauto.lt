/* A case's own page, /galerija/<car>/, written by tools/pages.mjs. It shows what the gallery's window shows; here the photos and
   the counters come to life, and the words change with the language. */
(function () {
  'use strict';
  const { $, $$, english, speak, cases, heading, photoLabel, photoAlt, talk, pageTitle, sheet, t } = checkautoPage;
  const box = $('.case-page .case-sheet'),
    { id, shown, actual } = box.dataset;
  let written = document.documentElement.dataset.written === 'en';
  speak(async () => {
    if (english() !== written) {
      const c = (await cases().catch(() => [])).find(c => c.id === +id);
      if (c) {
        written = english();
        $('h1', box).innerHTML = heading(c);
        $('.case-sheet-photos', box).setAttribute('aria-label', t('cases.photos', 'Nuotraukos'));
        $$('.case-sheet-photos button', box).forEach(b => {
          b.setAttribute('aria-label', photoLabel(c, +b.dataset.p));
          b.lastElementChild.alt = photoAlt(c, +b.dataset.p);
        });
        $('.case-sheet-text', box).outerHTML = talk(c);
        document.title = pageTitle(c);
      }
    }
    sheet.enliven(box, { odo: actual ? { shown: +shown, actual: +actual } : null });
  });
})();
