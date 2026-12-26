// What every page has: the phone menu, the header's booking button and the link to the other language.
(function () {
  'use strict';

  function t(key, fallback) {
    return window.checkautoI18n ? window.checkautoI18n.translate(key, fallback) : fallback;
  }

  function setAriaTranslation(element, key, fallback) {
    element.setAttribute('data-i18n-aria', key);
    element.setAttribute('aria-label', t(key, fallback));
  }

  function initMobileNav() {
    const toggle = document.querySelector('.nav-toggle');
    const nav = document.getElementById('mobile-nav');
    if (!toggle || !nav) return;

    const desktopMedia = matchMedia('(min-width: 768px)');
    let backgroundState = [];

    function isOpen() {
      return document.body.classList.contains('nav-open');
    }

    function syncLabels() {
      setAriaTranslation(toggle, isOpen() ? 'a11y.close_menu' : 'a11y.open_menu', isOpen() ? 'Uždaryti meniu' : 'Atidaryti meniu');
    }

    function setBackgroundInert(shouldBeInert) {
      if (shouldBeInert) {
        if (backgroundState.length) return;
        document.querySelectorAll('main, .site-footer, .site-header .nav-desktop').forEach(element => {
          backgroundState.push({ element, inert: Boolean(element.inert) });
          element.inert = true;
        });
        return;
      }

      backgroundState.forEach(state => {
        state.element.inert = state.inert;
      });
      backgroundState = [];
    }

    function getFocusableItems() {
      const selector = 'a[href], button:not([disabled])';
      const header = document.querySelectorAll('.site-header .logo, .header-book, .header-call, .nav-toggle');
      return [...header, ...nav.querySelectorAll(selector)].filter(element => !element.hidden && !element.closest('[hidden]'));
    }

    function openNav() {
      if (desktopMedia.matches || isOpen()) return;
      const cases = window.checkautoPage && window.checkautoPage.sheet;
      if (cases && cases.now) cases.shut();
      nav.hidden = false;
      nav.inert = false;
      nav.setAttribute('aria-hidden', 'false');
      document.body.classList.add('nav-open');
      toggle.setAttribute('aria-expanded', 'true');
      setBackgroundInert(true);
      syncLabels();

      requestAnimationFrame(() => nav.querySelector('a[href], button:not([disabled])').focus());
    }

    function closeNav(restoreFocus) {
      const wasOpen = isOpen();
      document.body.classList.remove('nav-open');
      toggle.setAttribute('aria-expanded', 'false');
      nav.setAttribute('aria-hidden', 'true');
      nav.inert = true;
      nav.hidden = true;
      setBackgroundInert(false);
      syncLabels();
      if (restoreFocus && wasOpen) toggle.focus();
    }

    toggle.addEventListener('click', () => {
      if (isOpen()) closeNav(true);
      else openNav();
    });

    nav.addEventListener('click', event => {
      if (event.target.closest('a[href]:not([data-language-switch])')) closeNav(false);
    });

    document.addEventListener('keydown', event => {
      if (!isOpen()) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        closeNav(true);
        return;
      }

      if (event.key !== 'Tab') return;
      const items = getFocusableItems();
      const currentIndex = items.indexOf(document.activeElement);
      let nextIndex = event.shiftKey ? currentIndex - 1 : currentIndex + 1;

      // Only the ends need help: the focus goes round inside the menu instead of leaving it.
      if (currentIndex === -1 || nextIndex >= items.length) nextIndex = 0;
      else if (nextIndex < 0) nextIndex = items.length - 1;
      else return;
      event.preventDefault();
      items[nextIndex].focus();
    });

    desktopMedia.addEventListener('change', event => {
      if (event.matches) closeNav(false);
    });

    window.addEventListener('checkauto:languagechange', syncLabels);
    closeNav(false);
  }

  // The header's booking button steps aside while the page shows a booking button of its own.
  function initHeaderBooking() {
    const button = document.querySelector('[data-header-book]');
    if (!button) return;
    const own = [...document.querySelectorAll('main a[href*="/kontaktai/"], main a[href*="/en/booking/"]')];
    const onScreen = new Set();
    function update() {
      const covered = document.body.classList.contains('nav-open') || document.body.classList.contains('case-open');
      // On the services page the first screen fades out while it is still in its place.
      const isShown = own.some(link => onScreen.has(link) && !link.closest('[inert], .is-away'));
      button.classList.toggle('is-visible', covered || !isShown);
    }
    if (own.length) {
      const observer = new IntersectionObserver(
        entries => {
          entries.forEach(entry => {
            if (entry.isIntersecting) onScreen.add(entry.target);
            else onScreen.delete(entry.target);
          });
          update();
        },
        { rootMargin: '-56px 0px 0px 0px', threshold: 0.6 }
      );
      own.forEach(link => {
        observer.observe(link);
      });
      new MutationObserver(update).observe(document.querySelector('main'), {
        subtree: true,
        attributes: true,
        attributeFilter: ['inert', 'class']
      });
    } else {
      update();
    }
    new MutationObserver(update).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  // Two languages need no list: the link names the other one. It leads to the same page in that language, and here the
  // texts change on the spot, so nothing that has been filled in is lost.
  function initLanguageSwitch() {
    const links = document.querySelectorAll('[data-language-switch]');
    function update() {
      const english = document.documentElement.lang === 'en';
      links.forEach(link => {
        link.lang = link.hreflang = english ? 'lt' : 'en';
        link.querySelector('[data-language-name]').textContent = english ? 'Lietuviškai' : 'English';
      });
    }
    links.forEach(link => {
      link.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        window.checkautoI18n.setLanguage(link.hreflang);
      });
    });
    window.addEventListener('checkauto:languagechange', update);
    update();
  }

  function init() {
    initMobileNav();
    initHeaderBooking();
    initLanguageSwitch();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
