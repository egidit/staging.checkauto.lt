// A case's own page, /galerija/<car>/, written by tools/pages.mjs with the contents of the gallery's window. This
// script brings the photos and the counters to life and changes the words with the language.
(function () {
  'use strict';
  const { $, $$, isEnglish, onLanguage, loadCases, caseHeading, photoLabel, photoAlt, conversation, pageTitle, sheet, t } = checkautoPage;
  const box = $('.case-page .case-sheet');
  const { id, shown, actual } = box.dataset;
  let isWrittenInEnglish = document.documentElement.dataset.written === 'en';
  onLanguage(async () => {
    if (isEnglish() !== isWrittenInEnglish) {
      const item = (await loadCases().catch(() => [])).find(candidate => candidate.id === +id);
      if (item) {
        isWrittenInEnglish = isEnglish();
        $('h1', box).innerHTML = caseHeading(item);
        $('.case-sheet-photos', box).setAttribute('aria-label', t('cases.photos', 'Nuotraukos'));
        $$('.case-sheet-photos button', box).forEach(button => {
          button.setAttribute('aria-label', photoLabel(item, +button.dataset.p));
          button.lastElementChild.alt = photoAlt(item, +button.dataset.p);
        });
        $('.case-sheet-text', box).outerHTML = conversation(item);
        document.title = pageTitle(item);
      }
    }
    sheet.enliven(box, { odo: actual ? { shown: +shown, actual: +actual } : null });
  });
})();
