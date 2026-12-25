/* The header and the footer of every page. tools/pages.mjs runs this once and writes the result into the pages, so they are there
   from the first moment and can be read without scripts. After a change here run: node tools/pages.mjs */
(function () {
  'use strict';

  var primaryLinks = [
    { href: '/', i18n: 'nav.home', text: 'Pradžia' },
    { href: '/paslaugos/', i18n: 'nav.services', text: 'Paslaugos' },
    { href: '/galerija/', i18n: 'nav.gallery', text: 'Galerija' },
    { href: '/apie/', i18n: 'nav.about', text: 'Apie' }
  ];
  var bookingLink = {
    href: '/kontaktai/',
    i18n: 'nav.contact',
    text: 'Rezervuoti',
    cta: true
  };
  var faqLink = { href: '/duk/', i18n: 'nav.faq', text: 'D.U.K.' };
  var footerProductLinks = [primaryLinks[1], primaryLinks[2], primaryLinks[3], bookingLink, faqLink];
  var phoneIcon = '<svg class="home-icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5l-2.5 1.5a11 11 0 0 0 5 5l1.5-2.5l5 2v4a2 2 0 0 1-2 2a16 16 0 0 1-15-15a2 2 0 0 1 2-2"/></svg>';
  var legalLinks = [
    { href: '/privatumo-politika/', i18n: 'nav.privacy', text: 'Privatumo politika' },
    { href: '/taisykles-ir-salygos/', i18n: 'nav.terms', text: 'Taisyklės ir sąlygos' },
    { href: '/sutarties-atsisakymas/', i18n: 'nav.withdrawal', text: 'Atsisakyti sutarties' } // the Civil Code wants it on every page
  ];

  var path = location.pathname.replace(/index\.html$/, '');
  if (path !== '/' && path.charAt(path.length - 1) !== '/') path += '/';
  /* The pages under /en/ are written in English. */
  var english = document.documentElement.getAttribute('data-written') === 'en';
  var otherLanguage = window.checkautoI18n ? window.checkautoI18n.address(path, english ? 'lt' : 'en') : path;
  if (!english && otherLanguage === path) otherLanguage = '/en/'; // "Page not found" has no pair

  function isActive(href) {
    return href === '/' ? path === '/' : path.indexOf(href) === 0;
  }

  function linkHTML(link, className) {
    var classes = [];
    if (className) classes.push(className);
    if (link.cta) classes.push('nav-cta');
    var classAttribute = classes.length ? ' class="' + classes.join(' ') + '"' : '';
    var current = isActive(link.href) ? ' aria-current="page"' : '';
    return '<a href="' + link.href + '"' + classAttribute + current +
      ' data-i18n="' + link.i18n + '">' + link.text + '</a>';
  }

  function languageDropdownHTML(id) {
    var menuId = id + '-menu';
    return '<div class="lang-dropdown" data-active-lang="' + (english ? 'en' : 'lt') + '">' +
      '<button id="' + id + '" class="lang-dropdown-toggle" type="button" ' +
        'aria-expanded="false" aria-haspopup="listbox" aria-controls="' + menuId + '" ' +
        'aria-label="Pasirinkti kalbą" data-i18n-aria="a11y.language_select" data-language-toggle>' +
        '<span class="flag-icon flag-lt" aria-hidden="true"></span>' +
        '<span class="flag-icon flag-us" aria-hidden="true"></span>' +
        '<svg class="lang-chevron" width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true"><path d="M1 1l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '</button>' +
      '<ul id="' + menuId + '" class="lang-dropdown-menu" role="listbox" aria-labelledby="' + id + '" data-language-menu>' +
        '<li role="option" aria-selected="' + !english + '" tabindex="-1" data-lang="lt"' + (english ? '' : ' class="active"') + '>' +
          '<span class="flag-icon flag-lt" aria-hidden="true"></span><span>Lietuvių</span>' +
        '</li>' +
        '<li role="option" aria-selected="' + english + '" tabindex="-1" data-lang="en"' + (english ? ' class="active"' : '') + '>' +
          '<span class="flag-icon flag-us" aria-hidden="true"></span><span>English</span>' +
        '</li>' +
      '</ul>' +
    '</div>';
  }

  var desktopItems = primaryLinks.concat([bookingLink]).map(function (link) {
    return '<li>' + linkHTML(link) + '</li>';
  }).join(' ');
  var mobileItems = primaryLinks.concat([faqLink]).map(function (link) {
    return linkHTML(link);
  }).join(' ');

  /* Phones: one booking button for the whole site, always in the same place (js/main.js shows it whenever
     the page itself has none on the screen). On the booking page a call button takes its place. */
  var phoneAction = isActive(bookingLink.href)
    ? '<a href="tel:+37060945238" class="header-call" aria-label="Skambinti +370 609 45 238" data-i18n-aria="a11y.call">' + phoneIcon + '</a>'
    : '<a href="' + bookingLink.href + '" class="header-book" data-i18n="nav.contact" data-header-book>' + bookingLink.text + '</a>';

  var headerHTML =
    '<header class="site-header" role="banner">' +
      '<div class="container header-inner">' +
        '<a href="/" class="logo" aria-label="checkauto.lt pradžia" data-i18n-aria="a11y.home">' +
          'check<span>auto</span>.lt' +
        '</a>' +
        '<nav class="nav-desktop" aria-label="Pagrindinė navigacija" data-i18n-aria="a11y.main_navigation">' +
          '<ul>' + desktopItems + '</ul>' +
          languageDropdownHTML('language-toggle-desktop') +
        '</nav>' +
        phoneAction +
        '<button class="nav-toggle" type="button" aria-label="Atidaryti meniu" ' +
          'data-i18n-aria="a11y.open_menu" aria-expanded="false" aria-controls="mobile-nav">' +
          '<span class="nav-toggle-line"></span>' +
          '<span class="nav-toggle-line"></span>' +
        '</button>' +
      '</div>' +
      '<nav class="nav-mobile" id="mobile-nav" aria-label="Mobilusis meniu" ' +
        'data-i18n-aria="a11y.mobile_navigation" aria-hidden="true" hidden inert>' +
        mobileItems +
        '<div class="nav-mobile-foot">' +
          '<a href="tel:+37060945238" class="nav-mobile-call">' + phoneIcon + '<span>+370 609 45 238</span></a>' +
          '<a href="' + otherLanguage + '" class="nav-mobile-lang" hreflang="' + (english ? 'lt' : 'en') + '" lang="' + (english ? 'lt' : 'en') + '" data-language-switch>' +
            '<span class="flag-icon flag-us" aria-hidden="true"></span><span class="flag-icon flag-lt" aria-hidden="true"></span>' +
            '<span data-language-name>' + (english ? 'Lietuviškai' : 'English') + '</span>' +
          '</a>' +
        '</div>' +
      '</nav>' +
    '</header>';

  var footerLinks = footerProductLinks.concat(legalLinks).map(function (link) {
    var current = isActive(link.href) ? ' aria-current="page"' : '';
    return '<a href="' + link.href + '"' + current + ' data-i18n="' + link.i18n + '">' + link.text + '</a>';
  }).join(' ');

  var footerHTML =
    '<footer class="site-footer" role="contentinfo">' +
      '<div class="container footer-inner">' +
        '<a href="/" class="footer-logo" aria-label="checkauto.lt pradžia" data-i18n-aria="a11y.home">' +
          'check<span>auto</span>.lt' +
        '</a>' +
        '<nav class="footer-links" aria-label="Poraštės navigacija" data-i18n-aria="a11y.footer_navigation">' +
          footerLinks +
          '<button type="button" class="cookie-settings" data-cookie-settings hidden></button>' +
        '</nav>' +
        '<p class="footer-copy" data-i18n="footer.copy">© 2026 checkauto.lt. Visos teisės saugomos.</p>' +
      '</div>' +
    '</footer>';

  var headerEl = document.getElementById('site-header');
  if (headerEl) headerEl.outerHTML = headerHTML;

  var footerEl = document.getElementById('site-footer');
  if (footerEl) footerEl.outerHTML = footerHTML;
})();
