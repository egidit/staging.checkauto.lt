// Writes into the pages what search engines, AI tools and shared links read, because many of them do not run scripts:
// - the header, the footer, the addresses in both languages and the business data of every page;
// - the list of cases in the gallery, and a page of its own for every case, /galerija/<car>/;
// - the English pages, /en/…, from the Lithuanian ones and lang/en/;
// - sitemap.xml and llms.txt;
// - the versions (?v=…) of the styles, scripts and texts, so that browsers never keep an old one.
// Texts, prices, the header and the cards come from the files the site itself uses, so nothing has to be written twice.
// Run it after any change to a page, css/, js/, lang/en/ or data/: node tools/pages.mjs tests/search.mjs says when that
// has been forgotten.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const SITE = 'https://checkauto.lt';
const read = file => fs.readFile(path.join(root, file), 'utf8');
// Keep staging out of search results even before a crawler runs JavaScript.
const staging = (await read('CNAME')).trim() === 'staging.checkauto.lt';
export const fileOf = address => (address.endsWith('/') ? `${address}index.html` : address).slice(1);

// The pages in both languages; main: listed in sitemap.xml (the legal pages can be found, but nobody has to be led
// there)
export const PAGES = [
  { address: '/', words: 'home', main: true },
  { address: '/paslaugos/', words: 'services', main: true },
  { address: '/galerija/', words: 'gallery', main: true },
  { address: '/apie/', words: 'about', main: true },
  { address: '/duk/', words: 'faq', main: true },
  { address: '/kontaktai/', words: 'contact', main: true },
  { address: '/privatumo-politika/', words: 'privacy' },
  { address: '/taisykles-ir-salygos/', words: 'terms' },
  { address: '/sutarties-atsisakymas/', words: 'withdrawal' },
  { address: '/vizitas/', words: 'my-visit', hidden: true } // opened from our emails: nothing for search engines
];
// Pages with one address, whose header, footer and versions are kept up to date all the same
const OTHERS = ['404.html', 'unsubscribe/index.html', 'kainos/index.html'];

// ---------- The site's own scripts, run in one language ----------
const merge = (into, from) => {
  for (const key in from)
    into[key] = into[key] && typeof from[key] === 'object' && !Array.isArray(from[key]) ? merge(into[key], from[key]) : from[key];
  return into;
};
async function site(lang) {
  const words = {};
  const meta = {};
  const slots = {};
  const nothing = () => {};
  for (const { words: name } of [{ words: 'common' }, ...PAGES]) {
    const { meta: own, ...chunk } = JSON.parse(await read(`lang/en/${name}.json`));
    meta[name] = own;
    merge(words, chunk);
  }
  const page = vm.createContext({
    Intl,
    URL,
    console,
    matchMedia: () => ({ matches: false, addEventListener: nothing }),
    addEventListener: nothing,
    dispatchEvent: nothing,
    fetch: async url => ({ ok: true, json: async () => JSON.parse(await read(url.slice(1))) }),
    location: { pathname: '/' },
    document: {
      readyState: 'loading',
      documentElement: { getAttribute: name => (name === 'data-written' && lang === 'en' ? 'en' : null) },
      getElementById: id => (id === 'translations' ? lang === 'en' && { textContent: JSON.stringify(words) } : slots[id]),
      querySelector: () => null,
      addEventListener: nothing
    }
  });
  page.window = page;
  for (const file of ['js/i18n.js', 'js/pricing.js', 'js/cases.js']) vm.runInContext(await read(file), page, { filename: file });
  const components = new vm.Script(await read('js/components.js'), { filename: 'js/components.js' });
  return {
    lang,
    words,
    meta,
    ...page.checkautoPage,
    pricing: page.checkautoPricing,
    // header and footer of the page at the given Lithuanian address
    frame(address) {
      Object.assign(slots, { 'site-header': {}, 'site-footer': {} });
      page.location.pathname = address;
      components.runInContext(page);
      return { header: slots['site-header'].outerHTML, footer: slots['site-footer'].outerHTML };
    }
  };
}

// ---------- HTML ----------
const escape = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const plain = html =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const one = (html, pattern) => (html.match(pattern) || [])[1] || '';

// Every element: its attributes, where its contents begin and end, and whether there are elements among them
function elements(html) {
  const all = [];
  const open = [];
  const tag = /<!--[\s\S]*?-->|<(\/?)([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
  for (let match; (match = tag.exec(html));) {
    const [, closing, name, attributes] = match;
    if (!name) continue;
    if (closing) {
      for (let element; (element = open.pop());) {
        element.end = match.index;
        if (element.name === name) break;
      }
      continue;
    }
    const element = { name, attributes, tag: match.index, start: tag.lastIndex, end: tag.lastIndex, parts: false };
    if (open.length) open.at(-1).parts = true;
    all.push(element);
    if (/^(script|style)$/i.test(name)) {
      element.end = html.indexOf(`</${name}`, tag.lastIndex);
      tag.lastIndex = html.indexOf('>', element.end) + 1;
    } else if (!attributes.endsWith('/') && !/^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i.test(name))
      open.push(element);
  }
  return all;
}
// Changes [from, to, text], in the order of the page; what lies inside a changed part stays as the change made it
function change(html, edits) {
  let out = '';
  let at = 0;
  for (const [from, to, text] of edits) {
    if (from < at) continue;
    out += html.slice(at, from) + text;
    at = to;
  }
  return out + html.slice(at);
}
// New contents for the elements with the given attribute
const fill = (html, attribute, contents) => {
  const found = elements(html).filter(element => `${element.attributes} `.includes(` ${attribute} `));
  if (!found.length) throw new Error(`There is no element with ${attribute} any more`);
  return change(
    html,
    found.map((element, i) => [element.start, element.end, typeof contents === 'function' ? contents(i) : contents])
  );
};
// A part of a page that is made here stands between two comments.
const put = (html, name, contents, file) => {
  const marks = new RegExp(`(<!-- ${name}: tools/pages\\.mjs -->)[\\s\\S]*?(<!-- /${name} -->)`);
  if (!marks.test(html)) throw new Error(`${file} has lost the comments around its ${name}`);
  return html.replace(marks, (_, start, end) => start + contents + end);
};

// ---------- English ----------
// Does to the page's source what js/i18n.js does in the browser.
function translate(html, words) {
  const say = key => {
    const value = key ? key.split('.').reduce((part, name) => part?.[name], words) : null;
    return Array.isArray(value) ? value.join('') : typeof value === 'string' ? value : null;
  };
  const edits = [];
  for (const { name, attributes, tag, start, end, parts } of elements(html)) {
    const key = attribute => one(attributes, new RegExp(`\\s${attribute}="([^"]*)"`));
    let mine = attributes;
    for (const [value, attribute] of [
      [say(key('data-i18n-aria')), name === 'img' ? 'alt' : 'aria-label'],
      [say(key('data-i18n-placeholder')), 'placeholder']
    ]) {
      if (value !== null) mine = mine.replace(new RegExp(`(\\s${attribute}=")[^"]*`), (_, before) => before + escape(value));
    }
    if (mine !== attributes) edits.push([tag + 1 + name.length, start - 1, mine]);
    const block = say(key('data-i18n-html'));
    const text = say(key('data-i18n'));
    if (block !== null) edits.push([start, end, block]);
    else if (text !== null && !parts) edits.push([start, end, escape(text)]);
  }
  return change(html, edits);
}
// Links between our pages lead to the English ones; the language link already leads to the other language.
const englishLinks = (html, link) =>
  html.replace(/<a\b[^>]*>/g, tag =>
    tag.includes('data-language-switch')
      ? tag
      : tag.replace(/(\shref=)(["'])(\/[^"']*)\2/, (_, name, quote, url) => name + quote + link(url) + quote)
  );

const reportExample = ({ reportSample }, items) => `<article class="report-sheet">${reportSample(items)}</article>`;
// The towns to choose from, and what the script would answer for each of them
const towns = ({ pricing }) =>
  pricing
    .towns()
    .map(town => `<option>${town}</option>`)
    .join('');
const fares = ({ lang, pricing, formatMoney }) => {
  const list = CODES.map(
    code =>
      `${SAYS[lang][code][0]}: ${pricing
        .towns()
        .map(
          town =>
            `${town} – ${pricing.visit(code, town).kind === 'about' ? `${SAYS[lang].near} ` : ''}${formatMoney(pricing.visit(code, town).amount)}`
        )
        .join(', ')}.`
  );
  return `<noscript><p class="town-note">${SAYS[lang].fares} ${list.join(' ')}</p></noscript>`;
};

// Texts with a number or a price in them, which the scripts keep up to date: the English page starts with them as the
// scripts write them.
const NUMBERS = {
  home(html, { formatNumber, plural }, count) {
    for (const [name, figure, key] of [
      ['totalLabel', 'all', 'home.tally.total_label'],
      ['notRecommendedLabel', 'no', 'home.tally.not_recommended_label'],
      ['recommendedLabel', 'yes', 'home.tally.recommended_label'],
      ['rollbacksLabel', 'rollbacks', 'home.tally.rollback_label'],
      ['casesLink', 'all', 'home.cases.more']
    ])
      html = fill(
        html,
        `data-gallery-copy="${name}"`,
        escape(plural(count[figure], key, {}).replace('{count}', formatNumber(count[figure])))
      );
    return html
      .replace(/(data-odo="\w+">)([\d ]+)( km<)/g, (_, before, km, after) => before + formatNumber(km.replace(/\D/g, '')) + after)
      .replace(/(data-case="[^>]*>)\+([\d ]+)</g, (_, before, km) => `${before}+${formatNumber(km.replace(/\D/g, ''))}<`);
  },
  services(html, { t, formatMoney, keepTogether, pricing }) {
    for (const code of ['full_inspection', 'computer_diagnostics'])
      html = fill(html, `data-price="${code}"`, `<small>${t('services.town.from')}</small> ${formatMoney(pricing.base(code))}`);
    html = html.replace(
      /(<div class="town-service">.*?<p>)[^<]*(<\/p>.*?\?service=(\w+))/g,
      (_, before, after, code) => before + formatMoney(pricing.base(code)) + after
    );
    return fill(html, 'class="town-note"', escape(keepTogether(t('services.town.free', '', { rate: formatMoney(pricing.perKm(), 2) }))));
  },
  gallery: (html, { t, escapeHtml }, count) =>
    fill(
      html,
      'id="gh"',
      `${escapeHtml(t('gallery.title_inspected', '', { total: count.all }))} <b>${escapeHtml(t('gallery.title_advised', '', { no: count.no }))}</b>`
    ),
  about: (html, { escapeHtml, plural }, count) =>
    ['no', 'yes'].reduce(
      (html, verdict) =>
        html.replace(
          new RegExp(`(<a [^>]*#${verdict === 'no' ? 'nepirkti' : 'pirkti'}"><span>)[\\s\\S]*?(</span><span aria-hidden)`),
          (_, before, after) => before + escapeHtml(plural(count[verdict], `about.scale.${verdict}`, {})) + after
        ),
      html
    )
};

// ---------- What search engines and shared links are told ----------
const SAYS = {
  lt: {
    locale: 'lt_LT',
    country: 'Lietuva',
    home: 'Pradžia',
    services: 'Paslaugos',
    gallery: 'Galerija',
    about: 'Apie',
    faq: 'D.U.K.',
    contact: 'Rezervuoti',
    picture: '/assets/og/automobilio-patikra.jpg',
    pictureText: 'Automobilio patikra prieš pirkimą – checkauto.lt',
    business: 'Automobilio patikra prieš pirkimą ir kompiuterinė diagnostika. Atvykstame ten, kur stovi automobilis, visoje Lietuvoje.',
    from: 'nuo',
    near: 'apie',
    fares: 'Kaina su kelione.',
    offers: 'Automobilio patikros paslaugos',
    book: 'Rezervuoti patikrą',
    price: 'Apytikslė kaina su kelione',
    others: {
      full_inspection: ['Autopatikra', 'Automobilio patikra prieš perkant', 'Naudoto automobilio patikra', 'Pagalba perkant automobilį'],
      computer_diagnostics: ['Autodiagnostika', 'OBD diagnostika', 'Automobilio klaidų nuskaitymas']
    },
    full_inspection: [
      'Išsami patikra prieš pirkimą',
      'Automobilio patikra prieš pirkimą',
      'Kėbulo ir salono, dažų storio, variklio, transmisijos, pakabos, stabdžių, elektronikos ir ridos neatitikimų patikra, bandomasis važiavimas ir ataskaita su nuotraukomis bei aiškia išvada.'
    ],
    computer_diagnostics: [
      'Kompiuterinė diagnostika',
      'Kompiuterinė automobilio diagnostika',
      'Valdymo blokų klaidų nuskaitymas, gyvi duomenys ir trumpas rezultatų paaiškinimas.'
    ],
    galleryPage: 'Patikrinti automobiliai',
    aboutPage: 'Apie checkauto.lt',
    contactPage: 'Patikros rezervacija',
    plate: 'Valstybinis numeris',
    seller: 'Pardavėjas sakė: „{seller}“',
    shown: 'Prietaisų skydelyje {km} km',
    actual: 'tikroji rida {km} km',
    actualAlone: 'Tikroji rida {km} km'
  },
  en: {
    locale: 'en_GB',
    country: 'Lithuania',
    home: 'Home',
    services: 'Services',
    gallery: 'Gallery',
    about: 'About',
    faq: 'FAQ',
    contact: 'Book',
    picture: '/assets/og/car-inspection.jpg',
    pictureText: 'Pre-purchase car inspection – checkauto.lt',
    business: 'Pre-purchase car inspections and computer diagnostics. We come to wherever the car is, anywhere in Lithuania.',
    from: 'from',
    near: 'about',
    fares: 'Prices with travel.',
    offers: 'Car inspection services',
    book: 'Book an inspection',
    price: 'Approximate price, travel included',
    others: {
      full_inspection: ['Used car inspection', 'Car check before buying', 'Help with buying a used car'],
      computer_diagnostics: ['OBD diagnostics', 'Car fault code reading']
    },
    full_inspection: [
      'Full pre-purchase inspection',
      'Pre-purchase car inspection',
      'The body and interior, paint thickness, engine, transmission, suspension, brakes, electronics and mileage discrepancies are checked, with a test drive and a report with photos and a clear verdict.'
    ],
    computer_diagnostics: [
      'Computer diagnostics',
      'Car computer diagnostics',
      'Reading the control units’ fault codes, live data and a short explanation of the results.'
    ],
    galleryPage: 'Inspected cars',
    aboutPage: 'About checkauto.lt',
    contactPage: 'Book an inspection',
    plate: 'Number plate',
    seller: 'The seller said: “{seller}”',
    shown: '{km} km on the dashboard',
    actual: 'real mileage {km} km',
    actualAlone: 'Real mileage {km} km'
  }
};
const MORE = { site: `${SITE}/#website`, business: `${SITE}/#business` };
const PHONE = '+37060945238';
const EMAIL = 'info@checkauto.lt';
const CODES = ['full_inspection', 'computer_diagnostics'];

function head({ lang, address, pair, title, description, type = 'website', picture, pictureSize = [1200, 630], pictureText, hidden }) {
  const say = SAYS[lang];
  const other = SAYS[lang === 'en' ? 'lt' : 'en'];
  const [lt, en] = lang === 'en' ? [pair, address] : [address, pair];
  const name = title.replace(/ \| checkauto\.lt$/, '');
  const lines = [
    `<link rel="canonical" href="${SITE}${address}">`,
    `<link rel="alternate" hreflang="lt" href="${SITE}${lt}">`,
    `<link rel="alternate" hreflang="en" href="${SITE}${en}">`,
    `<link rel="alternate" hreflang="x-default" href="${SITE}${en}">`,
    `<meta name="robots" content="${staging || hidden ? 'noindex' : 'max-snippet:-1, max-image-preview:large'}">`,
    `<meta property="og:type" content="${type}">`,
    '<meta property="og:site_name" content="checkauto.lt">',
    `<meta property="og:locale" content="${say.locale}">`,
    `<meta property="og:locale:alternate" content="${other.locale}">`,
    `<meta property="og:title" content="${escape(name)}">`,
    `<meta property="og:description" content="${escape(description)}">`,
    `<meta property="og:url" content="${SITE}${address}">`,
    `<meta property="og:image" content="${SITE}${picture || say.picture}">`,
    `<meta property="og:image:width" content="${pictureSize[0]}">`,
    `<meta property="og:image:height" content="${pictureSize[1]}">`,
    `<meta property="og:image:alt" content="${escape(pictureText || say.pictureText)}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    // Where the browser knows how: a page is fetched as soon as someone reaches for its link. A car in a list opens a
    // window instead.
    '<script type="speculationrules">{"prefetch":[{"where":{"and":[{"href_matches":"/*"},{"not":{"selector_matches":".gallery-tile, .home-case-open, [data-language-switch]"}}]},"eagerness":"moderate"}]}</script>'
  ];
  return `${lines.map(line => `\n  ${line}`).join('')}\n  `;
}

// The business, its services and the page itself, in the words of schema.org
function data(kind, { lang, address, title, description, html, items, site }) {
  const say = SAYS[lang];
  const url = to => SITE + site.localizeAddress(to);
  const price = (code, town) => site.pricing.visit(code, town).amount;
  const euros = more => ({ '@type': 'PriceSpecification', ...more, priceCurrency: 'EUR' });
  const place = { '@type': 'Country', name: say.country };
  const business = {
    '@type': 'AutomotiveBusiness',
    '@id': MORE.business,
    name: 'checkauto.lt',
    url: `${SITE}/`,
    telephone: PHONE,
    email: EMAIL,
    image: SITE + say.picture,
    address: { '@type': 'PostalAddress', addressLocality: 'Kaunas', addressCountry: 'LT' },
    priceRange: `${say.from} ${site.formatMoney(Math.min(...CODES.map(code => price(code)))).replace(/\u00a0/g, ' ')}`
  };
  const service = code => ({ '@type': 'Service', '@id': `${url('/paslaugos/')}#${code}`, name: say[code][0] });
  const page = (type, name, more) => ({
    '@type': type,
    '@id': `${SITE}${address}#page`,
    url: SITE + address,
    name,
    inLanguage: lang,
    isPartOf: { '@id': MORE.site },
    about: { '@id': MORE.business },
    ...more
  });
  const way = (...steps) => ({
    '@type': 'BreadcrumbList',
    itemListElement: [[say.home, '/'], ...steps].map(([name, to], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url(to) }))
  });
  const graph = {
    home: () => [
      {
        '@type': 'WebSite',
        '@id': MORE.site,
        name: 'checkauto.lt',
        alternateName: 'CheckAuto',
        url: `${SITE}/`,
        inLanguage: ['lt', 'en'],
        publisher: { '@id': MORE.business }
      },
      {
        ...business,
        alternateName: 'CheckAuto',
        description: say.business,
        logo: `${SITE}/assets/images/icon-512.png`,
        foundingDate: '2026',
        areaServed: [place, ...site.pricing.towns().map(name => ({ '@type': 'City', name }))],
        knowsLanguage: ['lt', 'en'],
        contactPoint: {
          '@type': 'ContactPoint',
          contactType: 'customer service',
          telephone: PHONE,
          email: EMAIL,
          areaServed: 'LT',
          availableLanguage: ['lt', 'en']
        },
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: say.offers,
          itemListElement: CODES.map(code => ({
            '@type': 'Offer',
            url: url(`/kontaktai/?service=${code}`),
            priceSpecification: euros({ minPrice: price(code) }),
            itemOffered: service(code)
          }))
        },
        potentialAction: { '@type': 'ReserveAction', name: say.book, target: url('/kontaktai/') }
      }
    ],
    services: () => [
      way([say.services, '/paslaugos/']),
      business,
      ...CODES.map(code => ({
        ...service(code),
        alternateName: say.others[code],
        serviceType: say[code][1],
        description: say[code][2],
        provider: { '@id': MORE.business },
        areaServed: place,
        offers: [
          { '@type': 'Offer', url: url(`/kontaktai/?service=${code}`), priceSpecification: euros({ minPrice: price(code) }) },
          ...site.pricing.towns().map(town => ({
            '@type': 'Offer',
            url: url(`/kontaktai/?service=${code}`),
            areaServed: { '@type': 'City', name: town },
            priceSpecification: euros({
              price: price(code, town),
              ...(site.pricing.visit(code, town).kind === 'about' && { description: say.price })
            })
          }))
        ]
      }))
    ],
    gallery: () => [
      way([say.gallery, '/galerija/']),
      business,
      page('CollectionPage', say.galleryPage, {
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: items.length,
          itemListElement: items.map((item, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: SITE + item.page,
            name: site.pageTitle(item).replace(/ \| checkauto\.lt$/, '')
          }))
        }
      })
    ],
    about: () => [way([say.about, '/apie/']), business, page('AboutPage', say.aboutPage)],
    faq: () => [
      way([say.faq, '/duk/']),
      business,
      page('FAQPage', plain(one(html, /<h1[^>]*>([\s\S]*?)<\/h1>/)), {
        mainEntity: [...html.matchAll(/<summary>([\s\S]*?)<\/summary><div class="faq-answer">([\s\S]*?)<\/div><\/details>/g)].map(
          ([, question, answer]) => ({
            '@type': 'Question',
            name: plain(question),
            acceptedAnswer: { '@type': 'Answer', text: plain(answer.replace(/<a [\s\S]*?<\/a>/g, '')) }
          })
        )
      })
    ],
    contact: () => [way([say.contact, '/kontaktai/']), business, page('ContactPage', say.contactPage)],
    case(item) {
      const [name, ...rest] = item.title.split(', ');
      const year = rest.pop();
      const car = `${SITE}${address}#car`;
      const pictures = item.photos.map((photo, k) => ({
        '@type': 'ImageObject',
        contentUrl: SITE + photo,
        caption: site.photoAlt(item, k) || item.title,
        creditText: 'checkauto.lt',
        copyrightNotice: 'checkauto.lt',
        creator: { '@type': 'Organization', name: 'checkauto.lt' }
      }));
      return [
        way([say.gallery, '/galerija/'], [item.title, item.page]),
        business,
        page('WebPage', title.replace(/ \| checkauto\.lt$/, ''), {
          description,
          primaryImageOfPage: pictures[0],
          about: { '@id': car },
          mainEntity: { '@id': `${SITE}${address}#report` }
        }),
        {
          '@type': 'Vehicle',
          '@id': car,
          name: item.title,
          image: pictures[0]?.contentUrl,
          brand: { '@type': 'Brand', name: item.make },
          model: name.slice(item.make.length + 1),
          vehicleModelDate: year,
          vehicleEngine: { '@type': 'EngineSpecification', name: rest.join(', ') },
          ...(item.odo && { mileageFromOdometer: { '@type': 'QuantitativeValue', value: item.odo.actual, unitCode: 'KMT' } }),
          ...(item.vin && { vehicleIdentificationNumber: item.vin }),
          ...(item.plate && { identifier: { '@type': 'PropertyValue', name: say.plate, value: item.plate } })
        },
        {
          '@type': 'Report',
          '@id': `${SITE}${address}#report`,
          headline: title.replace(/ \| checkauto\.lt$/, ''),
          about: { '@id': car },
          image: pictures,
          inLanguage: lang,
          author: { '@id': MORE.business },
          publisher: { '@id': MORE.business },
          ...(item.company && { mentions: { '@type': 'Organization', name: item.company } }),
          articleSection: item.tag,
          articleBody: [readings(item, lang, site.formatNumber), item.found, `${item.verdict}.`]
            .filter(Boolean)
            .join(' ')
            .replace(/\u00a0/g, ' ')
        }
      ];
    }
  }[kind];
  const list = kind === 'case' ? graph(items) : graph ? graph() : null;
  return list
    ? `\n  <script type="application/ld+json">\n  ${JSON.stringify({ '@context': 'https://schema.org', '@graph': list }, null, 2).replace(/</g, '\\u003c').replace(/\n/g, '\n  ')}\n  </script>\n  `
    : '';
}
// "Prietaisų skydelyje 202 000 km, tikroji rida 328 000 km."
const readings = ({ odo }, lang, formatNumber) => {
  if (!odo) return '';
  const say = (text, km) => text.replace('{km}', formatNumber(km));
  return `${odo.shown ? `${say(SAYS[lang].shown, odo.shown)}, ${say(SAYS[lang].actual, odo.actual)}` : say(SAYS[lang].actualAlone, odo.actual)}.`;
};

// ---------- A case's own page ----------
const shorten = (text, most) => {
  const cut = text.length > most ? text.slice(0, most).replace(/[\s,;:–-]+\S*$/, '') : text;
  return cut === text || cut.endsWith('.') ? cut : `${cut}…`;
};
const slug = name =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function casePage(site, item, items, gallery, size) {
  const { lang, t, escapeHtml, localizeAddress, icon, lighterPhotoAttributes, caseHeading, photoAlbum, conversation, pageTitle } = site;
  const english = lang === 'en';
  const say = SAYS[lang];
  const i = items.indexOf(item);
  const before = items.at(i - 1);
  const after = items[(i + 1) % items.length];
  const title = pageTitle(item);
  const description = shorten(`${say.seller.replace('{seller}', item.seller)} ${item.found} ${item.verdict}.`.replace(/\u00a0/g, ' '), 158);
  const address = item.page;
  const frame = site.frame(english ? item.pair : address);
  const part = (name, text = gallery) => one(text, new RegExp(`(${name})`));
  const asset = file => part(`${file.replace(/[/.]/g, '\\$&')}\\?v=[\\w-]+`) || `${file}?v=0`;
  const picture = lighterPhotoAttributes(item, '(max-width: 759px) 100vw, 640px');
  const step = (to, key, text, d, first) =>
    `<a href="${to}" rel="${first ? 'prev' : 'next'}">${first ? icon(d, 18) : ''}<span data-i18n="${key}">${escapeHtml(t(key, text))}</span>${first ? '' : icon(d, 18)}</a>`;
  return `<!DOCTYPE html>
<!-- Made by tools/pages.mjs from data/gallery.json; changes made here are lost. -->
<html lang="${lang}"${english ? ' data-written="en"' : ''}>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escape(title)}</title>
  <meta name="description" content="${escape(description)}">
  <!-- search: tools/pages.mjs -->${head({ lang, address, pair: item.pair, title, description, type: 'article', picture: item.image, pictureSize: size, pictureText: item.title })}<!-- /search -->

  <link rel="preload" href="/assets/fonts/Inter-lithuanian.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/assets/fonts/Inter-latin.woff2" as="font" type="font/woff2" crossorigin>${
    item.photos.length
      ? `
  <link rel="preload" href="${item.photos[0]}" as="image" type="image/webp"${picture.replace(' srcset', ' imagesrcset').replace(' sizes', ' imagesizes')} fetchpriority="high">`
      : ''
  }
  <!-- scripts: tools/pages.mjs --><!-- /scripts -->
  <link rel="stylesheet" href="${asset('/css/styles.css')}">
  <link rel="stylesheet" href="${asset('/css/menu-pages.css')}">
  <script src="${asset('/js/visit.js')}"></script>
  <script src="${asset('/js/cookie-consent.js')}"></script>
${
  english
    ? ''
    : `
  <script>${one(gallery, /<script>(\s*\(function\(\)\{var l=[\s\S]*?)<\/script>/)}</script>
`
}
  <link rel="apple-touch-icon" href="/assets/images/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="theme-color" content="#0071e3">
  <link rel="icon" type="image/svg+xml" href="/assets/images/favicon.svg">
</head>
<body>

  ${frameParts(frame.header, site)}

  <main class="menu-page case-page">
    <div class="container"><article class="case-sheet" data-id="${item.id}"${item.odo ? `${item.odo.shown ? ` data-shown="${item.odo.shown}"` : ''} data-actual="${item.odo.actual}"` : ''}>
    <header><h1>${caseHeading(item)}</h1></header>
    <div class="case-sheet-body">${photoAlbum(item, 0, k => (k ? 'loading="lazy"' : `fetchpriority="high"${picture}`))}
    ${conversation(item)}</div>
    <footer>${step(before.page, 'cases.previous', 'Ankstesnis', '<path d="m15 5-7 7 7 7"/>', true)}<a class="case-sheet-all" href="${localizeAddress('/galerija/')}"><span data-i18n="cases.all">${escapeHtml(t('cases.all', 'Visos patikros'))}</span></a>${step(after.page, 'cases.next', 'Kitas', '<path d="m9 5 7 7-7 7"/>')}</footer>
    </article></div>

    ${one(gallery, /(<section class="final-cta[\s\S]*?<\/section>)/)}
  </main>

  ${frameParts(frame.footer, site)}
${data('case', { lang, address, title, description, items: item, site })}${english ? carried(site, 'gallery') : ''}
  <script src="${asset('/js/i18n.js')}"></script>
  <script src="${asset('/js/main.js')}"></script>
  <script src="${asset('/js/cases.js')}"></script>
  <script src="${asset('/js/case-sheet.js')}"></script>
  <script src="${asset('/js/case-page.js')}"></script>
</body>
</html>
`;
}

// ---------- Everything together ----------
const frameParts = (html, site) => (site.lang === 'en' ? englishLinks(translate(html, site.words), site.localizeAddress) : html);
// An English page brings the English texts of its scripts along; the long legal documents are in the page itself.
const carried = ({ words, meta }, name) => {
  const part = { gallery: ['cases'], services: ['cases'], about: ['cases'], contact: [] }[name] || [];
  const own = { privacy: [], terms: [] }[name] || [name];
  const texts = Object.fromEntries(['nav', 'a11y', 'footer', 'error', 'final_cta', ...own, ...part].map(key => [key, words[key]]));
  return `\n  <script type="application/json" id="translations">${JSON.stringify({ meta: meta[name], ...texts }).replace(/</g, '\\u003c')}</script>`;
};
const dimensions = async file => {
  const data = await fs.readFile(path.join(root, file)); // the size of a JPEG stands in its frame header
  for (let at = 2; at < data.length; at += 2 + data.readUInt16BE(at + 2))
    if (data[at] === 0xff && data[at + 1] >= 0xc0 && data[at + 1] <= 0xc3) return [data.readUInt16BE(at + 7), data.readUInt16BE(at + 5)];
  throw new Error(`${file} is not a JPEG`);
};

// All files this makes: name → contents. The dates in sitemap.xml are those of the last change.
export async function make() {
  const made = new Map();
  const sites = { lt: await site('lt'), en: await site('en') };

  // The cases. A case keeps its address for good: the card in the gallery remembers it. A new one is called after the
  // car and its year.
  const kept = new Map(
    [...(await read('galerija/index.html')).matchAll(/<a class="gallery-tile" href="\/galerija\/([^"/]+)\/" data-id="(\d+)"/g)].map(
      ([, name, id]) => [Number(id), name]
    )
  );
  const cases = { lt: await sites.lt.loadCases(), en: await sites.en.loadCases() };
  for (const item of [...cases.lt].sort((a, b) => a.id - b.id))
    if (!kept.has(item.id)) {
      const name = slug(item.name);
      const taken = new Set(kept.values());
      for (let i = 1; ; i++)
        if (!taken.has(i > 1 ? `${name}-${i}` : name)) {
          kept.set(item.id, i > 1 ? `${name}-${i}` : name);
          break;
        }
    }
  for (const [i, item] of cases.lt.entries()) {
    const other = cases.en[i];
    item.page = other.pair = `/galerija/${kept.get(item.id)}/`;
    other.page = item.pair = sites.en.localizeAddress(item.page);
  }
  const count = {
    all: cases.lt.length,
    no: cases.lt.filter(item => !item.yes).length,
    yes: cases.lt.filter(item => item.yes).length,
    rollbacks: cases.lt.filter(item => item.cat === 'mileage').length
  };

  // The pages
  const tiles = lang => `\n      ${cases[lang].map(sites[lang].galleryTile).join('\n      ')}\n    `;
  for (const { address, words, hidden } of PAGES) {
    const file = fileOf(address);
    const pair = sites.en.localizeAddress(address);
    const frame = sites.lt.frame(address);
    let html = (await read(file)).replace(/\r\n/g, '\n');
    const title = plain(one(html, /<title>([^<]*)<\/title>/));
    const description = plain(one(html, /<meta name="description" content="([^"]*)"/));
    html = put(html, 'search', head({ lang: 'lt', address, pair, title, description, hidden }), file);
    html = put(html, 'header', frame.header, file);
    html = put(html, 'footer', frame.footer, file);
    if (words === 'gallery') html = put(html, 'cases', tiles('lt'), file);
    if (words === 'services')
      html = put(
        put(put(html, 'towns', towns(sites.lt), file), 'fares', fares(sites.lt), file),
        'report',
        reportExample(sites.lt, cases.lt),
        file
      );
    if (PAGES.find(page => page.address === address).main)
      html = put(html, 'data', data(words, { lang: 'lt', address, title, description, html, items: cases.lt, site: sites.lt }), file);
    made.set(file, html);

    const { en } = sites;
    const told = en.meta[words];
    const englishFrame = en.frame(address);
    let page = put(html, 'header', englishFrame.header, file);
    page = put(page, 'footer', englishFrame.footer, file);
    page = englishLinks(translate(page, en.words), en.localizeAddress);
    if (words === 'gallery') page = put(page, 'cases', tiles('en'), file);
    if (NUMBERS[words]) page = NUMBERS[words](page, en, count);
    if (words === 'services') page = put(put(page, 'fares', fares(en), file), 'report', reportExample(en, cases.en), file);
    page = page
      .replace(
        /<!DOCTYPE html>\s*<html lang="lt">/i,
        `<!DOCTYPE html>\n<!-- Made by tools/pages.mjs from ${file} and lang/en/; changes made here are lost. -->\n<html lang="en" data-written="en">`
      )
      .replace(/<title>[^<]*/, () => `<title>${escape(told.title)}`)
      .replace(/(<meta name="description" content=")[^"]*/, (_, before) => before + escape(told.description))
      .replace(/\n\s*<script>\s*\(function\(\)\{var l=[\s\S]*?<\/script>/, '');
    page = put(page, 'search', head({ lang: 'en', address: pair, pair: address, ...told, hidden }), file);
    if (page.includes('<!-- data: '))
      page = put(page, 'data', data(words, { lang: 'en', address: pair, ...told, html: page, items: cases.en, site: en }), file);
    page = page.replace(/\n\s*<script src="\/js\/i18n\.js/, match => carried(en, words) + match);
    made.set(fileOf(pair), page);
  }
  for (const file of OTHERS) {
    let html = (await read(file)).replace(/\r\n/g, '\n');
    // The old prices redirect has no generated search section.
    if (file === 'kainos/index.html') {
      const tag = '  <meta name="robots" content="noindex">\n';
      html = html.replace(tag, '');
      if (staging) html = html.replace('  <link rel="canonical"', tag + '  <link rel="canonical"');
    }
    const frame = sites.lt.frame(`/${file}`);
    if (html.includes('<!-- header: ')) html = put(put(html, 'header', frame.header, file), 'footer', frame.footer, file);
    made.set(file, html);
  }
  for (const lang of ['lt', 'en'])
    for (const item of cases[lang]) {
      const size = item.image ? await dimensions(item.image.slice(1)) : undefined;
      made.set(
        fileOf(item.page),
        casePage(sites[lang], item, cases[lang], made.get(lang === 'en' ? 'en/gallery/index.html' : 'galerija/index.html'), size)
      );
    }

  // Versions made from the contents: a changed file gets a new address, all others stay in the visitors' browsers.
  const version = text => createHash('sha1').update(text).digest('hex').slice(0, 8);
  const texts = version(
    (await Promise.all(['common', ...PAGES.map(page => page.words)].map(name => read(`lang/en/${name}.json`)))).join('')
  );
  made.set(
    'js/i18n.js',
    (await read('js/i18n.js')).replace(/(\.json\?v=)[\w-]+/, (_, before) => before + texts)
  );
  const versions = new Map();
  for (const [file, html] of made)
    if (file.endsWith('.html')) {
      for (const [, asset] of html.matchAll(/"\/((?:css|js)\/[\w./-]+)\?v=/g))
        if (!versions.has(asset)) versions.set(asset, version(made.get(asset) ?? (await read(asset))));
      const page = html.replace(/("\/((?:css|js)\/[\w./-]+)\?v=)[\w-]+/g, (_, before, asset) => before + versions.get(asset));
      // Where photos stand in the page itself, the scripts at its end are asked for before them.
      const scripts = [...page.slice(page.indexOf('</head>')).matchAll(/<script src="([^"]+)">/g)]
        .map(([, src]) => `\n  <link rel="preload" href="${src}" as="script">`)
        .join('');
      made.set(file, page.includes('<!-- scripts: ') ? put(page, 'scripts', `${scripts}\n  `, file) : page);
    }

  // sitemap.xml and llms.txt
  const old = await read('sitemap.xml').catch(() => '');
  const changed = new Set();
  try {
    const status = execFileSync('git', ['status', '--porcelain', '-uall'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    });
    for (const line of status.split('\n')) changed.add(line.slice(3).replace(/^"|"$/g, ''));
  } catch {} // a copy without its history: the dates stay
  for (const [file, text] of made) if ((await read(file).catch(() => '')) !== text) changed.add(file);
  const today = new Date().toISOString().slice(0, 10);
  const day = address =>
    (!changed.has(fileOf(address)) && one(old, new RegExp(`<loc>${SITE}${address}</loc>\\s*<lastmod>([^<]+)`))) || today;
  const entries = [
    ...PAGES.filter(page => page.main).map(({ address }) => [address, sites.en.localizeAddress(address), []]),
    ...cases.lt.map(item => [item.page, item.pair, item.photos])
  ];
  made.set(
    'sitemap.xml',
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
      ...entries.flatMap(([lt, en, pictures]) =>
        [lt, en].flatMap(address => [
          '  <url>',
          `    <loc>${SITE}${address}</loc>`,
          `    <lastmod>${day(address)}</lastmod>`,
          ...[
            ['lt', lt],
            ['en', en],
            ['x-default', en]
          ].map(([lang, to]) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${SITE}${to}"/>`),
          ...pictures.map(picture => `    <image:image><image:loc>${SITE}${picture}</image:loc></image:image>`),
          '  </url>'
        ])
      ),
      '</urlset>',
      ''
    ].join('\n')
  );
  made.set('llms.txt', summary(sites.en, cases.en, made));
  return made;
}

// A short summary for AI tools, https://llmstxt.org
function summary({ localizeAddress, meta, pricing, formatMoney, formatNumber, words, pageTitle }, items, made) {
  const url = address => SITE + localizeAddress(address);
  const rate = formatMoney(pricing.perKm(), 2);
  const prices = pricing
    .towns()
    .filter(town => pricing.visit(CODES[0], town).kind === 'about')
    .map(town => `${town} about ${formatMoney(pricing.visit(CODES[0], town).amount)}`)
    .join(', ');
  const answers = [
    ...made.get('en/faq/index.html').matchAll(/<summary>([\s\S]*?)<\/summary><div class="faq-answer">([\s\S]*?)<\/div><\/details>/g)
  ].map(([, question, answer]) => `- **${plain(question)}** ${plain(answer.replace(/<a [\s\S]*?<\/a>/g, ''))}`);
  const page = ({ address, words: name }) =>
    `- [${meta[name].title.replace(' | checkauto.lt', '')}](${url(address)}): ${meta[name].description} (Lithuanian: ${SITE}${address})`;
  return `# checkauto.lt

> ${SAYS.en.business} The buyer gets a report with photos and a clear verdict: buy, or do not buy.

- Full pre-purchase inspection: from ${formatMoney(pricing.base(CODES[0]))}. ${SAYS.en.full_inspection[2]}
- Computer diagnostics: from ${formatMoney(pricing.base(CODES[1]))}. ${SAYS.en.computer_diagnostics[2]}
- Travel: free in Kaunas and within 20 km of the city, then ${rate} per km, charged both ways. Full inspection with travel: ${prices}.
- Independence: ${words.about.scale.text}
- Booking: ${url('/kontaktai/')}, +370 609 45 238, ${EMAIL}
- Languages: Lithuanian, English

## Pages

${PAGES.map(page).join('\n')}

## Questions

${answers.join('\n')}

## Inspected cars

What the seller said and what was found, with photos. ${formatNumber(items.length)} published inspections; buying was advised against in ${formatNumber(items.filter(item => !item.yes).length)}.

${items.map(item => `- [${pageTitle(item).replace(' | checkauto.lt', '')}](${SITE}${item.page}): ${[item.verdict, item.plate && `number plate ${item.plate}`, item.vin && `VIN ${item.vin}`].filter(Boolean).join(', ')}`).join('\n')}
`.replace(/\u00a0/g, ' ');
}

// The pages of cases that are no longer in data/gallery.json
export async function leftovers(made) {
  const found = [];
  for (const folder of ['galerija', 'en/gallery'])
    for (const entry of await fs.readdir(path.join(root, folder), { withFileTypes: true }).catch(() => [])) {
      const file = `${folder}/${entry.name}/index.html`;
      if (entry.isDirectory() && !made.has(file) && (await read(file).catch(() => '')).includes('<!-- Made by tools/pages.mjs'))
        found.push(`${folder}/${entry.name}`);
    }
  return found;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const made = await make();
  let written = 0;
  for (const [file, text] of made) {
    if ((await read(file).catch(() => null)) === text) continue;
    await fs.mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await fs.writeFile(path.join(root, file), text);
    written++;
  }
  const old = await leftovers(made);
  console.log(
    `${made.size} files, ${written} written.${old.length ? ` These pages belong to cases that are gone; delete their folders: ${old.join(', ')}` : ''}`
  );
}
