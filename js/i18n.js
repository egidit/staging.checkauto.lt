/* ==========================================================================
   i18n.js - Internationalization system for checkauto.lt
   
   Lithuanian (lt) is the default language, hardcoded in HTML.
   English translations are loaded from /lang/en/common.json + per-page JSON.
   Every page also has its own English address under /en/, already written in
   English by tools/pages.mjs. The language can be switched on the spot in both;
   the address, the links and the title follow.
   js/cookie-consent.js decides how long the chosen language is remembered.

   No dependencies. Pure vanilla JS.
   ========================================================================== */

(function () {
  'use strict';

  const DEFAULT_LANG = 'lt';
  const SUPPORTED_LANGS = ['lt', 'en'];
  const TRANSLATION_TIMEOUT_MS = 5000;

  /** Cache for loaded translation chunks */
  const translationCache = {};

  /** Cache for merged per-page translations */
  const translations = {};

  /** The language this page's file is written in; the pages under /en/ carry their scripts' English texts with them */
  const WRITTEN = document.documentElement.getAttribute('data-written') || DEFAULT_LANG;
  const carried = document.getElementById('translations');

  let currentLanguage = WRITTEN;
  let currentTranslationData = carried ? JSON.parse(carried.textContent) : null;
  const writtenData = currentTranslationData;
  let shownLanguage = WRITTEN;
  let languageRequest = 0;

  /** The page's texts as they were written, by language: this page's own, captured once on init, and those of its Lithuanian pair */
  const snapshots = {};

  /**
   * Map URL pathname to the page-specific JSON filename (without extension).
   */
  const PAGE_MAP = {
    '/':            'home',
    '/paslaugos/':  'services',
    '/duk/':        'faq',
    '/apie/':       'about',
    '/kontaktai/':  'contact',
    '/galerija/':   'gallery',
    '/privatumo-politika/': 'privacy',
    '/taisykles-ir-salygos/': 'terms',
    '/sutarties-atsisakymas/': 'withdrawal',
    '/vizitas/': 'my-visit'
  };

  /**
   * The address of every page in English. The inspected cars have their own pages under the gallery.
   */
  const ENGLISH = {
    '/':            '/en/',
    '/paslaugos/':  '/en/services/',
    '/galerija/':   '/en/gallery/',
    '/apie/':       '/en/about/',
    '/duk/':        '/en/faq/',
    '/kontaktai/':  '/en/booking/',
    '/privatumo-politika/': '/en/privacy-policy/',
    '/taisykles-ir-salygos/': '/en/terms/',
    '/sutarties-atsisakymas/': '/en/withdrawal/',
    '/vizitas/': '/en/visit/'
  };

  /**
   * The same place in the given language: ('/paslaugos/?a=1#b', 'en') gives '/en/services/?a=1#b'.
   * An address that has no pair comes back as it is.
   */
  function address(url, lang) {
    const path = url.replace(/[?#][\s\S]*$/, '');
    for (const lithuanian in ENGLISH) {
      const from = lang === 'en' ? lithuanian : ENGLISH[lithuanian];
      const to = lang === 'en' ? ENGLISH[lithuanian] : lithuanian;
      if (path === from || (lithuanian === '/galerija/' && path.indexOf(from) === 0)) return to + url.slice(from.length);
    }
    return url;
  }

  function currentPath() {
    return window.location.pathname.replace(/index\.html$/, '');
  }

  /**
   * The page as it was opened, and its key; the address may change later, when a car is opened in the gallery.
   */
  const OPENED = currentPath();
  const PAGE = (function () {
    const path = address(OPENED, DEFAULT_LANG);
    return PAGE_MAP[path] || (path.indexOf('/galerija/') === 0 ? 'gallery' : 'home');
  })();

  /**
   * Deep-merge source into target (mutates target).
   */
  function deepMerge(target, source) {
    for (const key in source) {
      if (
        source[key] && typeof source[key] === 'object' && !Array.isArray(source[key]) &&
        target[key] && typeof target[key] === 'object' && !Array.isArray(target[key])
      ) {
        deepMerge(target[key], source[key]);
      } else {
        target[key] = source[key];
      }
    }
    return target;
  }

  /**
   * Resolve a dot-notation key against a nested object.
   */
  function resolve(obj, path) {
    return path.split('.').reduce((acc, part) => {
      return acc && acc[part] !== undefined ? acc[part] : null;
    }, obj);
  }

  function getStoredLanguage() {
    return window.checkautoConsent ? window.checkautoConsent.getLanguage() : DEFAULT_LANG;
  }

  function storeLanguage(lang) {
    if (window.checkautoConsent) window.checkautoConsent.rememberLanguage(lang);
  }

  function normalizeTranslation(value) {
    return Array.isArray(value) ? value.join('') : value;
  }

  function accessibleTranslationAttribute(element) {
    return element.tagName === 'IMG' ? 'alt' : 'aria-label';
  }

  /**
   * Take down every text of a page as it is written, so that it can be put back later.
   */
  function capture(root) {
    const words = { texts: {}, markup: {}, blocks: {}, placeholders: {}, labels: {}, title: root.title };
    root.querySelectorAll('[data-i18n-html]').forEach(el => {
      words.blocks[el.getAttribute('data-i18n-html')] = el.innerHTML;
    });

    root.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (el.children.length === 0) words.texts[key] = el.textContent;
      else words.markup[key] = el.innerHTML;
    });

    root.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      words.placeholders[el.getAttribute('data-i18n-placeholder')] = el.getAttribute('placeholder') || '';
    });

    root.querySelectorAll('[data-i18n-aria]').forEach(el => {
      words.labels[el.getAttribute('data-i18n-aria')] = el.getAttribute(accessibleTranslationAttribute(el)) || '';
    });
    return words;
  }

  /**
   * Put the captured texts back.
   */
  function restore(words) {
    document.querySelectorAll('[data-i18n-html]').forEach(el => {
      const block = words.blocks[el.getAttribute('data-i18n-html')];
      if (block !== undefined) el.innerHTML = block;
    });

    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (el.children.length === 0 && words.texts[key] !== undefined) {
        el.textContent = words.texts[key];
      } else if (words.markup[key] !== undefined) {
        el.innerHTML = words.markup[key];
      }
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const value = words.placeholders[el.getAttribute('data-i18n-placeholder')];
      if (value !== undefined) el.setAttribute('placeholder', value);
    });

    document.querySelectorAll('[data-i18n-aria]').forEach(el => {
      const value = words.labels[el.getAttribute('data-i18n-aria')];
      if (value !== undefined) el.setAttribute(accessibleTranslationAttribute(el), value);
    });
  }

  /**
   * Apply translations to all elements with [data-i18n] on the page.
   * Elements with child elements keep their markup (see the wordmark below).
   */
  function applyTranslations(data) {
    if (!data) return;

    // HTML blocks, used for long-form legal documents with inline links.
    document.querySelectorAll('[data-i18n-html]').forEach(el => {
      const key = el.getAttribute('data-i18n-html');
      const value = resolve(data, key);
      if (value !== null) {
        el.innerHTML = normalizeTranslation(value);
      }
    });

    // Standard text content
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      const rawValue = resolve(data, key);
      const value = normalizeTranslation(rawValue);
      if (value !== null) {
        // Only set textContent if element has no child elements to preserve
        if (el.children.length === 0) {
          el.textContent = value;
        } else {
          // "checkauto.lt" set as the logo inside a sentence keeps its markup;
          // the translated text goes on either side of it.
          const mark = el.querySelector('.wordmark');
          const index = value.indexOf('checkauto.lt');
          if (mark && index !== -1) {
            el.replaceChildren(value.slice(0, index), mark, value.slice(index + 'checkauto.lt'.length));
          }
        }
      }
    });

    // Placeholders for inputs/textareas
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      const value = resolve(data, key);
      if (value !== null) el.setAttribute('placeholder', value);
    });

    // Accessible labels (image alternatives use alt; controls and regions use aria-label).
    document.querySelectorAll('[data-i18n-aria]').forEach(el => {
      const key = el.getAttribute('data-i18n-aria');
      const value = resolve(data, key);
      if (value !== null) el.setAttribute(accessibleTranslationAttribute(el), value);
    });
  }

  /**
   * Update the visual state of language dropdown.
   */
  function updateSwitcherUI(lang) {
    document.querySelectorAll('.lang-dropdown').forEach(dropdown => {
      dropdown.setAttribute('data-active-lang', lang);
      dropdown.querySelectorAll('[data-lang]').forEach(option => {
        var isActive = option.getAttribute('data-lang') === lang;
        option.classList.toggle('active', isActive);
        option.setAttribute('aria-selected', String(isActive));
        if (dropdown.classList.contains('open')) {
          option.setAttribute('tabindex', isActive ? '0' : '-1');
        }
      });
    });
  }

  /**
   * Fetch a single JSON chunk and cache it.
   */
  function fetchChunk(lang, name) {
    const cacheKey = lang + '/' + name;
    if (translationCache[cacheKey]) {
      return Promise.resolve(translationCache[cacheKey]);
    }
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timeout = controller
      ? window.setTimeout(function () { controller.abort(); }, TRANSLATION_TIMEOUT_MS)
      : 0;
    return fetch('/lang/' + lang + '/' + name + '.json?v=676e1b0d', controller ? { signal: controller.signal } : undefined)
      .then(function (res) {
        if (!res.ok) throw new Error('Translation request failed: ' + res.status);
        return res.json();
      })
      .then(function (data) {
        translationCache[cacheKey] = data;
        return data;
      }).finally(function () {
        if (timeout) window.clearTimeout(timeout);
      });
  }

  /**
   * Load English translations: common.json + the current page's JSON,
   * merged into a single object.
   */
  function loadTranslations(lang) {
    const page = PAGE;
    const mergeKey = lang + ':' + page;
    if (translations[mergeKey]) {
      return Promise.resolve(translations[mergeKey]);
    }
    return Promise.all([
      fetchChunk(lang, 'common'),
      fetchChunk(lang, page)
    ]).then(function (results) {
      var merged = {};
      deepMerge(merged, results[0]);
      deepMerge(merged, results[1]);
      translations[mergeKey] = merged;
      return merged;
    });
  }

  /**
   * On a page written in English: its Lithuanian texts, from its Lithuanian pair.
   */
  function loadLithuanian() {
    return fetch(address(OPENED, DEFAULT_LANG)).then(function (res) {
      if (!res.ok) throw new Error('Lithuanian page request failed: ' + res.status);
      return res.text();
    }).then(function (html) {
      snapshots[DEFAULT_LANG] = capture(new DOMParser().parseFromString(html, 'text/html'));
    });
  }

  /**
   * The address, the links and the title follow the language, so the page can be shared or loaded again as it is.
   */
  function follow(lang, title) {
    document.querySelectorAll('a[href^="/"]').forEach(link => {
      const other = link.hasAttribute('data-language-switch');
      link.setAttribute('href', address(link.getAttribute('href'), (lang === 'en') === other ? DEFAULT_LANG : 'en'));
    });
    const canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) return; // "Page not found" has no address of its own
    const url = new URL(canonical.href);
    canonical.href = url.origin + address(url.pathname, lang);
    if (title) document.title = title;
    try { history.replaceState(history.state, '', address(currentPath(), lang) + window.location.search + window.location.hash); } catch (_) {}
  }

  function announceLanguageChange(lang, fallback) {
    window.dispatchEvent(new CustomEvent('checkauto:languagechange', {
      detail: { lang: lang, fallback: Boolean(fallback) }
    }));
  }

  /**
   * Show the page in a language whose texts are at hand: written down in a snapshot, or in data from the JSON files.
   */
  function show(lang, data, fallback) {
    if (shownLanguage !== lang) {
      if (snapshots[lang]) restore(snapshots[lang]);
      else applyTranslations(data);
      shownLanguage = lang;
      follow(lang, snapshots[lang] ? snapshots[lang].title : resolve(data, 'meta.title'));
    }
    currentLanguage = lang;
    currentTranslationData = data;
    updateSwitcherUI(lang);
    document.documentElement.setAttribute('lang', lang);
    document.documentElement.classList.remove('i18n-loading');
    announceLanguageChange(lang, fallback);
  }

  /**
   * Set the active language, remember it, and re-render text.
   * The texts a page was written with are at hand; the other language is fetched once:
   * English from /lang/en/, Lithuanian from the page's Lithuanian pair.
   */
  function setLanguage(lang) {
    if (SUPPORTED_LANGS.indexOf(lang) === -1) return Promise.resolve(false);
    const requestId = ++languageRequest;

    if (snapshots[lang]) {
      show(lang, lang === DEFAULT_LANG ? null : writtenData);
      storeLanguage(lang);
      return Promise.resolve(true);
    }

    return (lang === DEFAULT_LANG ? loadLithuanian() : loadTranslations(lang)).then(function (data) {
      if (requestId !== languageRequest) return false;
      show(lang, data || null);
      storeLanguage(lang);
      return true;
    }).catch(function (error) {
      if (requestId !== languageRequest) return false;
      /* What the page was written in stays; without the Lithuanian texts its Lithuanian pair is opened instead. */
      if (lang === DEFAULT_LANG) {
        storeLanguage(lang);
        window.location.assign(address(currentPath(), lang) + window.location.search + window.location.hash);
        return false;
      }
      show(DEFAULT_LANG, null, true);
      if (window.console && typeof window.console.warn === 'function') {
        console.warn('English translations could not be loaded; Lithuanian content remains visible.', error);
      }
      return false;
    });
  }

  function translate(key, fallback) {
    if (currentLanguage !== DEFAULT_LANG && currentTranslationData) {
      const value = normalizeTranslation(resolve(currentTranslationData, key));
      if (typeof value === 'string') return value;
    }
    return fallback === undefined ? '' : fallback;
  }

  /**
   * Initialize the i18n system.
   */
  function init() {
    // Take the page's own texts down before anything changes them
    snapshots[WRITTEN] = capture(document);

    // An English address is always English; elsewhere the language chosen during this visit is kept
    const first = WRITTEN !== DEFAULT_LANG ? WRITTEN : (OPENED.indexOf('/en/') === 0 ? 'en' : getStoredLanguage());
    if (snapshots[first]) show(first, writtenData);
    else {
      document.documentElement.setAttribute('lang', first);
      setLanguage(first);
    }

    function closeDropdown(dropdown, restoreFocus) {
      if (!dropdown) return;
      var toggle = dropdown.querySelector('[data-language-toggle]');
      dropdown.classList.remove('open');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
      dropdown.querySelectorAll('[data-lang]').forEach(function (option) {
        option.setAttribute('tabindex', '-1');
      });
      if (restoreFocus && toggle) toggle.focus();
    }

    function closeOtherDropdowns(current) {
      document.querySelectorAll('.lang-dropdown.open').forEach(function (dropdown) {
        if (dropdown !== current) closeDropdown(dropdown, false);
      });
    }

    document.querySelectorAll('.lang-dropdown').forEach(function (dropdown) {
      var toggle = dropdown.querySelector('[data-language-toggle]');
      var options = Array.prototype.slice.call(dropdown.querySelectorAll('[data-lang]'));
      if (!toggle || !options.length) return;

      function selectedIndex() {
        var activeLang = dropdown.getAttribute('data-active-lang') || DEFAULT_LANG;
        var index = options.findIndex(function (option) {
          return option.getAttribute('data-lang') === activeLang;
        });
        return index < 0 ? 0 : index;
      }

      function focusOption(index) {
        var safeIndex = (index + options.length) % options.length;
        options.forEach(function (option, optionIndex) {
          option.setAttribute('tabindex', optionIndex === safeIndex ? '0' : '-1');
        });
        options[safeIndex].focus();
      }

      function openDropdown(preferredIndex) {
        closeOtherDropdowns(dropdown);
        dropdown.classList.add('open');
        toggle.setAttribute('aria-expanded', 'true');
        focusOption(typeof preferredIndex === 'number' ? preferredIndex : selectedIndex());
      }

      function chooseOption(option) {
        var lang = option && option.getAttribute('data-lang');
        if (lang) setLanguage(lang);
        closeDropdown(dropdown, true);
      }

      toggle.addEventListener('click', function (event) {
        event.stopPropagation();
        if (dropdown.classList.contains('open')) closeDropdown(dropdown, true);
        else openDropdown(selectedIndex());
      });

      toggle.addEventListener('keydown', function (event) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          openDropdown(event.key === 'ArrowUp' ? options.length - 1 : selectedIndex());
        } else if (event.key === 'Escape') {
          event.preventDefault();
          closeDropdown(dropdown, true);
        }
      });

      options.forEach(function (option, index) {
        option.addEventListener('click', function (event) {
          event.stopPropagation();
          chooseOption(option);
        });

        option.addEventListener('keydown', function (event) {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            focusOption(index + 1);
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            focusOption(index - 1);
          } else if (event.key === 'Home') {
            event.preventDefault();
            focusOption(0);
          } else if (event.key === 'End') {
            event.preventDefault();
            focusOption(options.length - 1);
          } else if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            chooseOption(option);
          } else if (event.key === 'Escape' || event.key === 'Tab') {
            closeDropdown(dropdown, event.key === 'Escape');
          }
        });
      });
    });

    document.addEventListener('click', function () {
      document.querySelectorAll('.lang-dropdown.open').forEach(function (dropdown) {
        closeDropdown(dropdown, false);
      });
    });
  }

  // Run on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.checkautoI18n = {
    setLanguage: setLanguage,
    translate: translate,
    getLanguage: function () { return currentLanguage; },
    address: function (url, lang) { return address(url, lang || currentLanguage); }
  };
})();
