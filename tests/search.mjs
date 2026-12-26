// What search engines, AI tools and shared links read, without running a script: that tools/pages.mjs has been run after
// the last change, and that what it wrote is complete and true in both languages.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileOf, leftovers, make, PAGES, plain, root, SITE } from '../tools/pages.mjs';

const read = file => fs.readFile(path.join(root, file), 'utf8');
const exists = file =>
  fs.access(path.join(root, file)).then(
    () => true,
    () => false
  );

// Inspect the actual release files, including redirects and pages missing from the sitemap.
const privatePages = new Set(['404.html', 'unsubscribe/index.html', 'vizitas/index.html', 'en/visit/index.html']);
const hostname = (await read('CNAME')).trim();
if (process.argv.includes('--production') || hostname === new URL(SITE).hostname) {
  assert.equal(hostname, 'checkauto.lt', 'A production release needs the production CNAME');
  assert.ok(!(await exists('.nojekyll')), 'The Pages build must run the indexing check');
  assert.match(await read('robots.txt'), /{% include production-indexing\.liquid -%}/);
  assert.ok(await exists('_includes/production-indexing.liquid'), 'Missing Pages indexing check');
  const files = await fs.readdir(root, { recursive: true });
  for (const file of files) {
    if (!/\.html?$/i.test(file) || privatePages.has(file)) continue;
    assert.ok(!/noindex/i.test(await read(file)), `${file} must be indexable in production`);
  }
}

// ---------- Everything that is made is up to date ----------
const made = await make();
const undated = text => text.replace(/<lastmod>[^<]*/g, '<lastmod>');
const old = [];
for (const [file, text] of made) if (undated(await read(file).catch(() => '')) !== undated(text)) old.push(file);
assert.deepEqual(old, [], 'Something has changed since these were written; run: node tools/pages.mjs');
assert.deepEqual(await leftovers(made), [], 'These folders belong to cases that are gone');

// ---------- Every page, in both languages ----------
const { items } = JSON.parse(await read('data/gallery.json'));
const pairs = [
  ...(await read('sitemap.xml')).matchAll(/<loc>([^<]*)<\/loc>[\s\S]*?hreflang="lt" href="([^"]*)"[\s\S]*?hreflang="en" href="([^"]*)"/g)
].map(([, ...addresses]) => addresses.map(address => address.slice(SITE.length)));
const addresses = [
  ...new Set([...PAGES.map(page => page.address), ...pairs.flat(), '/en/privacy-policy/', '/en/terms/', '/en/withdrawal/', '/en/visit/'])
];
assert.equal(addresses.length, 2 * (PAGES.length + items.length), 'Every page and every case has an address in both languages');
const seen = { title: new Map(), description: new Map() };
const schema = {};
const links = new Set();
for (const address of addresses) {
  const file = fileOf(address);
  const html = await read(file);
  const english = address.startsWith('/en/');
  const all = pattern => [...html.matchAll(pattern)].map(match => match[1]);
  assert.match(html, english ? /<html lang="en" data-written="en">/ : /<html lang="lt">/, `${file}: its language`);
  assert.equal(all(/<title>([^<]*)<\/title>/g).length, 1, `${file}: one title`);
  assert.equal(all(/<h1[\s>]([\s\S]*?)<\/h1>/g).length - (/data-booking-done/.test(html) ? 1 : 0), 1, `${file}: one main heading`);
  for (const [name, [value], least, most] of [
    ['title', all(/<title>([^<]*)<\/title>/g), 20, 77],
    ['description', all(/<meta name="description" content="([^"]*)"/g), 70, 160]
  ]) {
    const words = plain(value);
    assert.ok(words.length >= least && words.length <= most, `${file}: the ${name} has ${words.length} letters (${least}–${most})`);
    assert.ok(!seen[name].has(words), `${file} and ${seen[name].get(words)} have the same ${name}`);
    seen[name].set(words, file);
  }

  // The two languages know about each other.
  const [lithuanian, inEnglish, others] = ['lt', 'en', 'x-default'].map(
    lang => all(new RegExp(`<link rel="alternate" hreflang="${lang}" href="([^"]*)"`, 'g'))[0]
  );
  assert.deepEqual(all(/<link rel="canonical" href="([^"]*)"/g), [SITE + address], `${file}: its address`);
  assert.equal(english ? inEnglish : lithuanian, SITE + address);
  assert.equal(others, inEnglish, `${file}: for anyone who does not read Lithuanian`);
  assert.ok(
    (await read(fileOf((english ? lithuanian : inEnglish).slice(SITE.length)))).includes(
      `hreflang="${english ? 'en' : 'lt'}" href="${SITE + address}"`
    ),
    `${file}: its pair points back`
  );
  assert.equal(
    SITE + all(/<a href="([^"]*)" class="nav-mobile-lang"/g)[0],
    english ? lithuanian : inEnglish,
    `${file}: the language link of the menu leads to its pair`
  );
  assert.deepEqual(all(/<meta property="og:url" content="([^"]*)"/g), [SITE + address], `${file}: the shared address`);
  const [picture] = all(/<meta property="og:image" content="([^"]*)"/g);
  assert.ok(picture.startsWith(SITE) && (await exists(picture.slice(SITE.length))), `${file}: the shared picture ${picture}`);

  // Readable without scripts: the menu, the words, the pictures' descriptions; and nothing of the other language.
  const body = html.slice(html.indexOf('<body>')).replace(/<script[\s\S]*?<\/script>/g, '');
  const inside = [...body.matchAll(/<a\b([^>]*)>/g)]
    .filter(([, attributes]) => !attributes.includes('data-language-switch'))
    .map(([, attributes]) => (attributes.match(/href=["'](\/[^"'#?]*)/) || [])[1])
    .filter(Boolean);
  assert.ok(new Set(inside).size > 7, `${file}: the menu and the footer are in the page`);
  assert.deepEqual(
    inside.filter(link => link.startsWith('/en/') !== english),
    [],
    `${file}: links stay in the language`
  );
  for (const link of inside) links.add(link);
  for (const image of html.match(/<img[^>]*>/g) || []) assert.match(image, /\salt="/, `${file}: a picture without alt`);
  if (english) {
    const left = plain(html.replace(/<script(?! type="application\/ld)[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, '')).replace(
      /Klaipėda|Šiauliai|Panevėžys|Marijampolė|Lietuvi\S+/g,
      ''
    );
    assert.doesNotMatch(left, /[ąčęėįšųūž„]/i, `${file}: Lithuanian on an English page`);
  }
  schema[address] = all(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g).flatMap(text => JSON.parse(text)['@graph']);
}
for (const link of links) assert.ok(await exists(fileOf(link)), `A link leads to ${link}, which is not there`);
for (const file of privatePages)
  assert.match(await read(file), /<meta name="robots" content="noindex/, `${file} is not for search engines`);
// A script or style without its version would stay in browsers in an old copy.
for (const file of new Set([
  ...pairs.flat().map(fileOf),
  '404.html',
  'unsubscribe/index.html',
  'vizitas/index.html',
  'en/visit/index.html'
]))
  assert.deepEqual(
    (await read(file)).match(/"\/(?:js|css)\/[\w./-]+\.(?:js|css)"/g),
    null,
    `${file}: every script and style has a version`
  );

assert.match(
  await read('kainos/index.html'),
  /http-equiv="refresh" content="0; url=\/paslaugos\/"/,
  'The old prices page leads to the services'
);

// ---------- The gallery and the cases say in plain text what a visitor sees ----------
for (const lang of ['lt', 'en']) {
  const gallery = await read(lang === 'en' ? 'en/gallery/index.html' : 'galerija/index.html');
  const cards = [...gallery.matchAll(/<a class="gallery-tile" href="([^"]*)" data-id="(\d+)">([\s\S]*?)<\/a>/g)];
  assert.deepEqual(
    cards.map(card => Number(card[2])),
    items.map(item => item.id),
    'Every case is in the list'
  );
  assert.equal(new Set(cards.map(card => card[1])).size, items.length, 'Every case has its own address');
  for (const [i, [, address, , card]] of cards.entries()) {
    const words = plain(await read(fileOf(address)));
    const item = items[i];
    const text = item[lang];
    const number = km => km.toLocaleString(lang === 'en' ? 'en-GB' : 'lt-LT').replace(/\s/g, ' ');
    assert.ok(plain(card).includes(text.title.split(', ')[0]), `${address}: the card names the car`);
    for (const part of [text.seller, text.found, text.verdict])
      assert.ok(words.includes(part.replace(/\u00a0/g, ' ')), `${address}: "${part}" is in the page`);
    if (item.odometer)
      for (const km of [item.odometer.shown, item.odometer.actual].filter(Boolean))
        assert.ok(
          words.includes(`${number(km)} km`) && plain(card).includes(`${number(km)} km`),
          `${address}: ${km} km is in the page and on the card`
        );
    assert.ok(
      schema[address].some(node => node['@type'] === 'Vehicle' && node.name === text.title),
      `${address}: the car in the data`
    );
  }
}

// ---------- The business data says what the site says ----------
const window = { dispatchEvent() {} };
vm.runInNewContext(await read('js/pricing.js'), { window, CustomEvent: class {} });
const { base, towns, visit } = window.checkautoPricing;
const codes = ['full_inspection', 'computer_diagnostics'];
const find = (address, type) => schema[address].filter(node => node['@type'] === type);
for (const [home, services, faq] of [
  ['/', '/paslaugos/', '/duk/'],
  ['/en/', '/en/services/', '/en/faq/']
]) {
  const [business] = find(home, 'AutomotiveBusiness');
  assert.deepEqual(
    business.areaServed.slice(1).map(place => place.name),
    [...towns()],
    'The towns are those of js/pricing.js'
  );
  assert.deepEqual(
    business.hasOfferCatalog.itemListElement.map(offer => offer.priceSpecification.minPrice),
    codes.map(base),
    'So are the prices'
  );
  for (const [i, service] of find(services, 'Service').entries())
    for (const { areaServed, priceSpecification } of service.offers.slice(1))
      assert.equal(priceSpecification.price, visit(codes[i], areaServed.name).amount, `${areaServed.name}: the price of a visit`);
  for (const address of [home, services]) {
    const [description] = (await read(fileOf(address))).match(/<meta name="description"[^>]*>/);
    const cases = { Kaune: 'Kaunas', Vilniuje: 'Vilnius', Klaipėdoje: 'Klaipėda' };
    for (const [, town, near, price] of description.matchAll(/(\S+)? ?(apie|about|nuo|from)? ?(?:(?=€)|(?=\d+ €))€?(\d+)/gi)) {
      const visited = visit(codes[0], cases[town] || town);
      const listed = towns().includes(cases[town] || town);
      assert.ok(
        listed
          ? visited.amount === Number(price) && (visited.kind === 'about') === /apie|about/.test(near)
          : codes.some(code => base(code) === Number(price)),
        `${address}: "${town} ${near || ''} ${price} €" in the description is not a price of ours`
      );
    }
  }
  const page = await read(fileOf(services));
  const asked = one => [...one.matchAll(/<option(?: value="([^"]*)")?>([^<]*)<\/option>/g)].map(([, value, name]) => value ?? name);
  assert.deepEqual(asked(page), [...towns()], 'The towns to choose from are those of js/pricing.js');
  for (const town of towns())
    for (const code of codes)
      assert.ok(
        plain(page).includes(
          `${town} – ${visit(code, town).kind === 'about' ? (services === '/paslaugos/' ? 'apie ' : 'about ') : ''}${services === '/paslaugos/' ? `${visit(code, town).amount} €` : `€${visit(code, town).amount}`}`
        ),
        `${services}: ${code} in ${town}`
      );
  const answers = [
    ...(await read(fileOf(faq))).matchAll(/<summary>([\s\S]*?)<\/summary><div class="faq-answer">([\s\S]*?)<\/div><\/details>/g)
  ].map(([, question, answer]) => [plain(question), plain(answer.replace(/<a [\s\S]*?<\/a>/g, ''))]);
  assert.ok(answers.length > 5);
  assert.deepEqual(
    find(faq, 'FAQPage')[0].mainEntity.map(entry => [entry.name, entry.acceptedAnswer.text]),
    answers,
    'The questions are those on the page'
  );
}
for (const [address, nodes] of Object.entries(schema))
  for (const node of nodes.filter(node => node['@type'] === 'AutomotiveBusiness')) {
    assert.deepEqual(
      [node['@id'], node.name, node.telephone, node.email],
      [`${SITE}/#business`, 'checkauto.lt', '+37060945238', 'info@checkauto.lt'],
      `${address}: one and the same business`
    );
  }
const summary = await read('llms.txt');
for (const words of [
  `from €${base(codes[0])}`,
  `from €${base(codes[1])}`,
  ...towns()
    .filter(town => visit(codes[0], town).kind === 'about')
    .map(town => `${town} about €${visit(codes[0], town).amount}`)
])
  assert.ok(summary.includes(words), `llms.txt: ${words}`);

// ---------- robots.txt, sitemap.xml and the staging copy ----------
const [, key] = (await read('tools/notify.mjs')).match(/const KEY = '([0-9a-f]{32})'/);
assert.equal(await read(`${key}.txt`), key, 'The key that tools/notify.mjs shows to the search engines');
const robots = await read('robots.txt');
assert.match(robots, new RegExp(`^Sitemap: ${SITE}/sitemap\\.xml$`, 'm'));
assert.doesNotMatch(robots, /^Disallow: \S/m, 'Nothing is closed to search engines');
const map = await read('sitemap.xml');
const today = new Date().toISOString().slice(0, 10);
assert.equal(pairs.length, 2 * (PAGES.filter(page => page.main).length + items.length), 'sitemap.xml lists the main pages and every case');
for (const [, day] of map.matchAll(/<lastmod>([^<]*)<\/lastmod>/g))
  assert.ok(/^20\d\d-\d\d-\d\d$/.test(day) && day <= today, `sitemap.xml: ${day}`);
for (const [, picture] of map.matchAll(/<image:loc>([^<]*)<\/image:loc>/g))
  assert.ok(await exists(picture.slice(SITE.length)), `sitemap.xml: ${picture} is not there`);
for (const [hostname, hidden] of [
  ['checkauto.lt', false],
  ['www.checkauto.lt', false],
  ['staging.checkauto.lt', true]
]) {
  const added = [];
  const page = {
    location: { hostname },
    sessionStorage: { getItem: () => null, setItem() {} },
    document: { createElement: () => ({}), head: { appendChild: tag => added.push(tag) } },
    window: {}
  };
  vm.runInNewContext(await read('js/visit.js'), page);
  assert.equal(
    added.some(tag => tag.name === 'robots' && tag.content === 'noindex'),
    hidden,
    `${hostname} ${hidden ? 'stays out of' : 'is open to'} search engines`
  );
}
console.log(
  `Passed: ${addresses.length} pages in two languages that can be read without scripts, ${items.length} cases with their own pages, business data as on the site, sitemap.xml, robots.txt, llms.txt, the staging copy.`
);
