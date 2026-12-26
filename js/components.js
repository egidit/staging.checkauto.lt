// The header and the footer of every page. tools/pages.mjs runs this once and writes the result into the pages, so they
// are there from the first moment and can be read without scripts. After a change here run: node tools/pages.mjs
(function () {
  'use strict';

  const PAGES = [
    { href: '/', i18n: 'nav.home', text: 'Pradžia' },
    { href: '/paslaugos/', i18n: 'nav.services', text: 'Paslaugos' },
    { href: '/galerija/', i18n: 'nav.gallery', text: 'Galerija' },
    { href: '/apie/', i18n: 'nav.about', text: 'Apie' }
  ];
  const BOOKING = { href: '/kontaktai/', i18n: 'nav.contact', text: 'Rezervuoti' };
  const FAQ = { href: '/duk/', i18n: 'nav.faq', text: 'D.U.K.' };
  const LEGAL = [
    { href: '/privatumo-politika/', i18n: 'nav.privacy', text: 'Privatumo politika' },
    { href: '/taisykles-ir-salygos/', i18n: 'nav.terms', text: 'Taisyklės ir sąlygos' },
    { href: '/sutarties-atsisakymas/', i18n: 'nav.withdrawal', text: 'Atsisakyti sutarties' } // the Civil Code wants it on every page
  ];
  const PHONE_ICON =
    '<svg class="home-icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5l-2.5 1.5a11 11 0 0 0 5 5l1.5-2.5l5 2v4a2 2 0 0 1-2 2a16 16 0 0 1-15-15a2 2 0 0 1 2-2"/></svg>';

  let path = location.pathname.replace(/index\.html$/, '');
  if (!path.endsWith('/')) path += '/';
  // The pages under /en/ are written in English.
  const english = document.documentElement.getAttribute('data-written') === 'en';
  const other = english ? 'lt' : 'en';
  let otherAddress = window.checkautoI18n.address(path, other);
  if (!english && otherAddress === path) otherAddress = '/en/'; // "Page not found" has no pair

  const isActive = href => (href === '/' ? path === '/' : path.startsWith(href));

  const link = ({ href, i18n, text }, className) =>
    `<a href="${href}"${className ? ` class="${className}"` : ''}${isActive(href) ? ' aria-current="page"' : ''} data-i18n="${i18n}">${text}</a>`;
  const links = list => list.map(item => link(item)).join(' ');

  const flag = country => `<span class="flag-icon flag-${country}" aria-hidden="true"></span>`;
  const language = (lang, country, name, isChosen) =>
    `<li role="option" aria-selected="${isChosen}" tabindex="-1" data-lang="${lang}"${isChosen ? ' class="active"' : ''}>` +
    `${flag(country)}<span>${name}</span></li>`;

  const languages = `
    <div class="lang-dropdown" data-active-lang="${english ? 'en' : 'lt'}">
      <button id="language-toggle-desktop" class="lang-dropdown-toggle" type="button" aria-expanded="false" aria-haspopup="listbox" aria-controls="language-toggle-desktop-menu" aria-label="Pasirinkti kalbą" data-i18n-aria="a11y.language_select" data-language-toggle>
        ${flag('lt')}
        ${flag('us')}
        <svg class="lang-chevron" width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true"><path d="M1 1l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <ul id="language-toggle-desktop-menu" class="lang-dropdown-menu" role="listbox" aria-labelledby="language-toggle-desktop">
        ${language('lt', 'lt', 'Lietuvių', !english)}
        ${language('en', 'us', 'English', english)}
      </ul>
    </div>`;

  // Phones: one booking button for the whole site, always in the same place (js/main.js shows it whenever the page
  // itself has none on the screen). On the booking page a call button takes its place.
  const phoneAction = isActive(BOOKING.href)
    ? `<a href="tel:+37060945238" class="header-call" aria-label="Skambinti +370 609 45 238" data-i18n-aria="a11y.call">${PHONE_ICON}</a>`
    : `<a href="${BOOKING.href}" class="header-book" data-i18n="nav.contact" data-header-book>${BOOKING.text}</a>`;

  const header = `
    <header class="site-header" role="banner">
      <div class="container header-inner">
        <a href="/" class="logo" aria-label="checkauto.lt pradžia" data-i18n-aria="a11y.home">check<span>auto</span>.lt</a>
        <nav class="nav-desktop" aria-label="Pagrindinė navigacija" data-i18n-aria="a11y.main_navigation">
          <ul>${[...PAGES.map(item => link(item)), link(BOOKING, 'nav-cta')].map(item => `<li>${item}</li>`).join(' ')}</ul>
          ${languages}
        </nav>
        ${phoneAction}
        <button class="nav-toggle" type="button" aria-label="Atidaryti meniu" data-i18n-aria="a11y.open_menu" aria-expanded="false" aria-controls="mobile-nav">
          <span class="nav-toggle-line"></span>
          <span class="nav-toggle-line"></span>
        </button>
      </div>
      <nav class="nav-mobile" id="mobile-nav" aria-label="Mobilusis meniu" data-i18n-aria="a11y.mobile_navigation" aria-hidden="true" hidden inert>
        ${links([...PAGES, FAQ])}
        <div class="nav-mobile-foot">
          <a href="tel:+37060945238" class="nav-mobile-call">${PHONE_ICON}<span>+370 609 45 238</span></a>
          <a href="${otherAddress}" class="nav-mobile-lang" hreflang="${other}" lang="${other}" data-language-switch>
            ${flag('us')}
            ${flag('lt')}
            <span data-language-name>${english ? 'Lietuviškai' : 'English'}</span>
          </a>
        </div>
      </nav>
    </header>`;

  const footer = `
    <footer class="site-footer" role="contentinfo">
      <div class="container footer-inner">
        <a href="/" class="footer-logo" aria-label="checkauto.lt pradžia" data-i18n-aria="a11y.home">check<span>auto</span>.lt</a>
        <nav class="footer-links" aria-label="Poraštės navigacija" data-i18n-aria="a11y.footer_navigation">
          ${links([...PAGES.slice(1), BOOKING, FAQ, ...LEGAL])}
          <button type="button" class="cookie-settings" data-cookie-settings hidden></button>
        </nav>
        <p class="footer-copy" data-i18n="footer.copy">© 2026 checkauto.lt. Visos teisės saugomos.</p>
      </div>
    </footer>`;

  // The layout above is for reading; between the elements there is no space, as the styles expect.
  const inOneLine = html => html.replace(/\n\s*/g, '');
  document.getElementById('site-header').outerHTML = inOneLine(header);
  document.getElementById('site-footer').outerHTML = inOneLine(footer);
})();
