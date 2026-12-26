// Two languages. Every page is written in Lithuanian and has its own address in English under /en/, already in English
// (tools/pages.mjs). Here the language changes on the spot: the texts come from /lang/en/common.json and the page's own
// file, or from the page's Lithuanian pair, and the address, the links and the title follow.
// js/cookie-consent.js decides how long the choice is remembered.
(function () {
  'use strict';

  const TIMEOUT_MS = 5000;

  // The page's texts in /lang/en/
  const TEXTS = {
    '/': 'home',
    '/paslaugos/': 'services',
    '/duk/': 'faq',
    '/apie/': 'about',
    '/kontaktai/': 'contact',
    '/galerija/': 'gallery',
    '/privatumo-politika/': 'privacy',
    '/taisykles-ir-salygos/': 'terms',
    '/sutarties-atsisakymas/': 'withdrawal',
    '/vizitas/': 'my-visit'
  };

  // The address of every page in English. The inspected cars have their own pages under the gallery.
  const ENGLISH = {
    '/': '/en/',
    '/paslaugos/': '/en/services/',
    '/galerija/': '/en/gallery/',
    '/apie/': '/en/about/',
    '/duk/': '/en/faq/',
    '/kontaktai/': '/en/booking/',
    '/privatumo-politika/': '/en/privacy-policy/',
    '/taisykles-ir-salygos/': '/en/terms/',
    '/sutarties-atsisakymas/': '/en/withdrawal/',
    '/vizitas/': '/en/visit/'
  };

  // What is translated in an element that carries a key: how its text is read and how it is written.
  const labelOf = element => (element.tagName === 'IMG' ? 'alt' : 'aria-label');
  const PARTS = [
    [
      'data-i18n-html',
      element => element.innerHTML,
      (element, text) => {
        element.innerHTML = text;
      }
    ],
    [
      'data-i18n',
      element => element.textContent,
      (element, text) => {
        element.textContent = text;
      }
    ],
    ['data-i18n-placeholder', element => element.placeholder, (element, text) => element.setAttribute('placeholder', text)],
    [
      'data-i18n-aria',
      element => element.getAttribute(labelOf(element)) ?? '',
      (element, text) => element.setAttribute(labelOf(element), text)
    ]
  ];

  // The language this page's file is written in; the pages under /en/ carry the English texts of their scripts.
  const WRITTEN = document.documentElement.getAttribute('data-written') || 'lt';
  const carried = document.getElementById('translations');
  const carriedTexts = carried ? JSON.parse(carried.textContent) : null;

  let language = WRITTEN;
  let texts = carriedTexts;
  let shown = WRITTEN;
  let english = null;
  let request = 0;

  // The page's texts as they were written: this page's own, taken down at the start, and those of its Lithuanian pair.
  const snapshots = {};

  // The same place in the given language: ('/paslaugos/?a=1#b', 'en') gives '/en/services/?a=1#b'. An address that has
  // no pair comes back as it is.
  function address(url, lang) {
    const path = url.replace(/[?#][\s\S]*$/, '');
    for (const lithuanian in ENGLISH) {
      const from = lang === 'en' ? lithuanian : ENGLISH[lithuanian];
      const to = lang === 'en' ? ENGLISH[lithuanian] : lithuanian;
      if (path === from || (lithuanian === '/galerija/' && path.startsWith(from))) return to + url.slice(from.length);
    }
    return url;
  }

  function currentPath() {
    return location.pathname.replace(/index\.html$/, '');
  }

  // As the page was opened; the address may change later, when a car is opened in the gallery.
  const OPENED = currentPath();

  function lookUp(data, key) {
    return key.split('.').reduce((part, name) => part?.[name], data);
  }

  function capture(root) {
    const words = { title: root.title };
    PARTS.forEach(([attribute, read]) => {
      words[attribute] = {};
      root.querySelectorAll(`[${attribute}]`).forEach(element => {
        words[attribute][element.getAttribute(attribute)] = read(element);
      });
    });
    return words;
  }

  function write(textOf) {
    PARTS.forEach(([attribute, , put]) => {
      document.querySelectorAll(`[${attribute}]`).forEach(element => {
        const text = textOf(attribute, element.getAttribute(attribute));
        // The legal documents are kept line by line.
        if (text !== undefined) put(element, Array.isArray(text) ? text.join('') : text);
      });
    });
  }

  async function fetchTexts(name) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(`/lang/en/${name}.json?v=78386103`, { signal: controller.signal });
      if (!response.ok) throw new Error(`Translation request failed: ${response.status}`);
      return await response.json();
    } finally {
      clearTimeout(timeout);
    }
  }

  async function loadEnglish() {
    if (!english) {
      const path = address(OPENED, 'lt');
      const own = TEXTS[path] || (path.startsWith('/galerija/') ? 'gallery' : 'home');
      const [common, page] = await Promise.all([fetchTexts('common'), fetchTexts(own)]);
      english = { ...common, ...page };
    }
    return english;
  }

  // On a page written in English: its Lithuanian texts, from its Lithuanian pair.
  async function loadLithuanian() {
    const response = await fetch(address(OPENED, 'lt'));
    if (!response.ok) throw new Error(`Lithuanian page request failed: ${response.status}`);
    snapshots.lt = capture(new DOMParser().parseFromString(await response.text(), 'text/html'));
    return null;
  }

  // The address, the links and the title follow the language, so the page can be shared or loaded again as it is.
  function follow(lang, title) {
    document.querySelectorAll('a[href^="/"]').forEach(link => {
      const other = link.hasAttribute('data-language-switch');
      link.setAttribute('href', address(link.getAttribute('href'), (lang === 'en') === other ? 'lt' : 'en'));
    });
    const canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) return; // "Page not found" has no address of its own
    const url = new URL(canonical.href);
    canonical.href = url.origin + address(url.pathname, lang);
    if (title) document.title = title;
    try {
      history.replaceState(history.state, '', address(currentPath(), lang) + location.search + location.hash);
    } catch {}
  }

  // Shows the page in a language whose texts are at hand: in a snapshot, or in data from the files.
  function show(lang, data) {
    const snapshot = snapshots[lang];
    if (shown !== lang) {
      write(snapshot ? (attribute, key) => snapshot[attribute][key] : (attribute, key) => lookUp(data, key));
      shown = lang;
      follow(lang, snapshot ? snapshot.title : lookUp(data, 'meta.title'));
    }
    language = lang;
    texts = data;
    markChosen(lang);
    document.documentElement.setAttribute('lang', lang);
    document.documentElement.classList.remove('i18n-loading');
    window.dispatchEvent(new CustomEvent('checkauto:languagechange'));
  }

  // The texts a page was written with are at hand; the other language is fetched once.
  async function setLanguage(lang) {
    if (lang !== 'lt' && lang !== 'en') return false;
    const own = ++request;
    let data = lang === 'en' ? carriedTexts : null;
    if (!snapshots[lang]) {
      try {
        data = lang === 'en' ? await loadEnglish() : await loadLithuanian();
        if (own !== request) return false;
      } catch (error) {
        if (own !== request) return false;
        // What the page was written in stays; without the Lithuanian texts its Lithuanian pair is opened instead.
        if (lang === 'lt') {
          remember(lang);
          location.assign(address(currentPath(), lang) + location.search + location.hash);
          return false;
        }
        show('lt', null);
        console.warn('English translations could not be loaded; Lithuanian content remains visible.', error);
        return false;
      }
    }
    show(lang, data);
    remember(lang);
    return true;
  }

  function remember(lang) {
    window.checkautoConsent?.rememberLanguage(lang);
  }

  function translate(key, fallback = '') {
    const text = language === 'en' && texts ? lookUp(texts, key) : null;
    return typeof text === 'string' ? text : fallback;
  }

  // ---------- The list of languages in the header ----------

  function markChosen(lang) {
    const dropdown = document.querySelector('.lang-dropdown');
    if (!dropdown) return;
    dropdown.setAttribute('data-active-lang', lang);
    dropdown.querySelectorAll('[data-lang]').forEach(option => {
      const isActive = option.dataset.lang === lang;
      option.classList.toggle('active', isActive);
      option.setAttribute('aria-selected', String(isActive));
    });
  }

  function initDropdown() {
    const dropdown = document.querySelector('.lang-dropdown');
    if (!dropdown) return;
    const toggle = dropdown.querySelector('[data-language-toggle]');
    const options = [...dropdown.querySelectorAll('[data-lang]')];

    const isOpen = () => dropdown.classList.contains('open');
    const chosen = () => options.findIndex(option => option.dataset.lang === dropdown.dataset.activeLang);

    function focusOption(index) {
      const next = (index + options.length) % options.length;
      options.forEach((option, order) => {
        option.setAttribute('tabindex', order === next ? '0' : '-1');
      });
      options[next].focus();
    }

    function open(index) {
      dropdown.classList.add('open');
      toggle.setAttribute('aria-expanded', 'true');
      focusOption(index);
    }

    function close(restoreFocus) {
      dropdown.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      options.forEach(option => {
        option.setAttribute('tabindex', '-1');
      });
      if (restoreFocus) toggle.focus();
    }

    function choose(option) {
      setLanguage(option.dataset.lang);
      close(true);
    }

    toggle.addEventListener('click', event => {
      event.stopPropagation();
      if (isOpen()) close(true);
      else open(chosen());
    });

    toggle.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        open(event.key === 'ArrowUp' ? options.length - 1 : chosen());
      } else if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
      }
    });

    options.forEach((option, index) => {
      option.addEventListener('click', event => {
        event.stopPropagation();
        choose(option);
      });

      option.addEventListener('keydown', event => {
        const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: options.length - 1 }[event.key];
        if (next !== undefined) {
          event.preventDefault();
          focusOption(next);
        } else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          choose(option);
        } else if (event.key === 'Escape' || event.key === 'Tab') {
          close(event.key === 'Escape');
        }
      });
    });

    document.addEventListener('click', () => {
      if (isOpen()) close(false);
    });
  }

  function init() {
    // Before anything changes them
    snapshots[WRITTEN] = capture(document);

    // An English address is always English; elsewhere the language chosen during this visit is kept.
    let first = WRITTEN;
    if (first === 'lt') first = OPENED.startsWith('/en/') ? 'en' : window.checkautoConsent?.getLanguage() || 'lt';
    if (snapshots[first]) show(first, carriedTexts);
    else {
      document.documentElement.setAttribute('lang', first);
      setLanguage(first);
    }
    initDropdown();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.checkautoI18n = {
    setLanguage,
    translate,
    getLanguage: () => language,
    address: (url, lang = language) => address(url, lang)
  };
})();
