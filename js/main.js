/* Shared interactions for the public checkauto.lt site. */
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
    var toggle = document.querySelector('.nav-toggle');
    var nav = document.getElementById('mobile-nav');
    if (!toggle || !nav) return;

    var desktopMedia = window.matchMedia('(min-width: 768px)');
    var backgroundState = [];

    function isOpen() {
      return document.body.classList.contains('nav-open');
    }

    function syncLabels() {
      setAriaTranslation(
        toggle,
        isOpen() ? 'a11y.close_menu' : 'a11y.open_menu',
        isOpen() ? 'Uždaryti meniu' : 'Atidaryti meniu'
      );
    }

    function setBackgroundInert(shouldBeInert) {
      if (shouldBeInert) {
        if (backgroundState.length) return;
        document.querySelectorAll('main, .site-footer, .site-header .nav-desktop').forEach(function (element) {
          backgroundState.push({ element: element, inert: Boolean(element.inert) });
          element.inert = true;
        });
        return;
      }

      backgroundState.forEach(function (state) {
        state.element.inert = state.inert;
      });
      backgroundState = [];
    }

    function getFocusableItems() {
      var selector = 'a[href], button:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
      var header = document.querySelectorAll('.site-header .logo, .header-book, .header-call, .nav-toggle');
      return Array.prototype.slice.call(header).concat(Array.prototype.slice.call(nav.querySelectorAll(selector))).filter(function (element) {
        return !element.hidden && !element.closest('[hidden]');
      });
    }

    function openNav() {
      if (desktopMedia.matches || isOpen()) return;
      var cases = window.checkautoPage && window.checkautoPage.sheet;
      if (cases && cases.now) cases.shut();
      nav.hidden = false;
      nav.inert = false;
      nav.setAttribute('aria-hidden', 'false');
      document.body.classList.add('nav-open');
      toggle.setAttribute('aria-expanded', 'true');
      setBackgroundInert(true);
      syncLabels();

      window.requestAnimationFrame(function () {
        var first = nav.querySelector('a[href], select:not([disabled]), button:not([disabled])');
        if (first) first.focus();
      });
    }

    function closeNav(restoreFocus) {
      var wasOpen = isOpen();
      document.body.classList.remove('nav-open');
      toggle.setAttribute('aria-expanded', 'false');
      nav.setAttribute('aria-hidden', 'true');
      nav.inert = true;
      nav.hidden = true;
      setBackgroundInert(false);
      syncLabels();
      if (restoreFocus && wasOpen) toggle.focus();
    }

    toggle.addEventListener('click', function () {
      if (isOpen()) closeNav(true);
      else openNav();
    });

    nav.addEventListener('click', function (event) {
      if (event.target.closest('a[href]:not([data-language-switch])')) closeNav(false);
    });

    document.addEventListener('keydown', function (event) {
      if (!isOpen()) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        closeNav(true);
        return;
      }

      if (event.key !== 'Tab') return;
      var items = getFocusableItems();
      if (!items.length) return;
      var currentIndex = items.indexOf(document.activeElement);
      var nextIndex = event.shiftKey ? currentIndex - 1 : currentIndex + 1;

      if (currentIndex === -1 || nextIndex >= items.length) nextIndex = 0;
      if (nextIndex < 0) nextIndex = items.length - 1;
      if (nextIndex !== currentIndex + (event.shiftKey ? -1 : 1) || currentIndex === -1) {
        event.preventDefault();
        items[nextIndex].focus();
      }
    });

    function closeAtDesktop(event) {
      if (event.matches) closeNav(false);
    }
    desktopMedia.addEventListener('change', closeAtDesktop);

    window.addEventListener('checkauto:languagechange', syncLabels);
    closeNav(false);
  }

  function initLegalLinkTargets() {
    document.querySelectorAll('.legal-document a[href]').forEach(function (link) {
      var rawHref = (link.getAttribute('href') || '').trim();
      var url;
      try {
        url = new URL(rawHref, window.location.href);
      } catch (_) {
        return;
      }

      var isExternalHttp = (url.protocol === 'http:' || url.protocol === 'https:') &&
        url.origin !== window.location.origin;
      if (isExternalHttp) {
        link.setAttribute('target', '_blank');
        var rel = (link.getAttribute('rel') || '').split(/\s+/).filter(Boolean);
        if (rel.indexOf('noopener') === -1) rel.push('noopener');
        if (rel.indexOf('noreferrer') === -1) rel.push('noreferrer');
        link.setAttribute('rel', rel.join(' '));
        return;
      }

      if (link.getAttribute('target') === '_blank') link.removeAttribute('target');
      var internalRel = (link.getAttribute('rel') || '').split(/\s+/).filter(function (value) {
        return value && value !== 'noopener' && value !== 'noreferrer';
      });
      if (internalRel.length) link.setAttribute('rel', internalRel.join(' '));
      else link.removeAttribute('rel');
    });
  }

  /* The header's booking button steps aside while the page shows a booking button of its own. */
  function initHeaderBooking() {
    var button = document.querySelector('[data-header-book]');
    if (!button) return;
    var own = Array.prototype.slice.call(document.querySelectorAll('main a[href*="/kontaktai/"], main a[href*="/en/booking/"]'));
    var onScreen = new Set();
    function update() {
      var covered = document.body.classList.contains('nav-open') || document.body.classList.contains('case-open');
      /* On the services page the first screen fades out while it is still in its place. */
      var isShown = own.some(function (link) { return onScreen.has(link) && !link.closest('[inert], .is-away'); });
      button.classList.toggle('is-visible', covered || !isShown);
    }
    if (own.length && 'IntersectionObserver' in window) {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) onScreen.add(entry.target);
          else onScreen.delete(entry.target);
        });
        update();
      }, { rootMargin: '-56px 0px 0px 0px', threshold: 0.6 });
      own.forEach(function (link) { observer.observe(link); });
      new MutationObserver(update).observe(document.querySelector('main'), { subtree: true, attributes: true, attributeFilter: ['inert', 'class'] });
    } else {
      update();
    }
    new MutationObserver(update).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  /* Two languages need no list: the link names the other one. It leads to the same page in that language, and here the
     texts change on the spot, so nothing that has been filled in is lost. */
  function initLanguageSwitch() {
    var links = document.querySelectorAll('[data-language-switch]');
    function update() {
      var english = document.documentElement.lang === 'en';
      links.forEach(function (link) {
        link.lang = link.hreflang = english ? 'lt' : 'en';
        link.querySelector('[data-language-name]').textContent = english ? 'Lietuviškai' : 'English';
      });
    }
    links.forEach(function (link) {
      link.addEventListener('click', function (event) {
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
    initLegalLinkTargets();
    window.addEventListener('checkauto:languagechange', initLegalLinkTargets);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
