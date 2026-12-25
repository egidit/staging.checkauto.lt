/* What search engines and shared links read: titles, descriptions, addresses, the business data, sitemap.xml and robots.txt.
   node tests/search.mjs          checks it
   node tests/search.mjs --write  first writes anew what comes from data/gallery.json: the list of cases for readers without scripts
                                  and sitemap.xml */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => fs.readFile(path.join(root, file), 'utf8');
const exists = file => fs.access(path.join(root, file)).then(() => true, () => false);
const git = (...words) => execFileSync('git', words, { cwd: root, encoding: 'utf8' }).trim();
const SITE = 'https://checkauto.lt';
/* The pages people look for; the legal pages are open to search engines, but nobody has to be led there. */
const MAIN = ['/', '/paslaugos/', '/galerija/', '/apie/', '/duk/', '/kontaktai/'];
const fileOf = address => (address === '/' ? '' : address.slice(1)) + 'index.html';
const escape = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = html => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

const { items } = JSON.parse(await read('data/gallery.json'));
const photos = JSON.parse(await read('data/gallery-photos.json'));
const shown = items.filter(item => item.image && item.imageAvailable !== false && photos[item.image]);

/* ---------- Made from the cases ---------- */
const marks = /(<!-- cases: node tests\/search\.mjs --write -->)[\s\S]*?(\n[ \t]*<!-- \/cases -->)/;
function gallery(html) {
  assert.match(html, marks, 'galerija/index.html has lost the marks around its list of cases');
  const list = items.map(item => {
    const picture = photos[item.image];
    return `      <article><h2>${escape(item.lt.title)}</h2>${picture ? `<img src="${picture[4]}" width="640" height="587" loading="lazy" alt="Patikrintas automobilis: ${escape(item.lt.title)}">` : ''}<p>Pardavėjas: ${escape(item.lt.seller)}</p><p>checkauto.lt: ${escape(item.lt.found)} ${escape(item.lt.verdict)}.</p></article>`;
  });
  const inside = ['    <noscript><style>#wall { display: none; }</style>', ...list, '    </noscript>'];
  return html.replace(marks, (_, start, end) => start + inside.map(line => '\n' + line).join('') + end);
}
function sitemap() {
  const day = files => (git('status', '--porcelain', '--', ...files) ? new Date().toISOString().slice(0, 10) : git('log', '-1', '--format=%cs', '--', ...files));
  const page = address => {
    const files = [fileOf(address), ...(address === '/galerija/' ? ['data/gallery.json'] : [])];
    const pictures = address === '/galerija/' ? shown.flatMap(item => photos[item.image].slice(0, 4)) : [];
    return ['  <url>', `    <loc>${SITE}${address}</loc>`, `    <lastmod>${day(files)}</lastmod>`, ...pictures.map(picture => `    <image:image><image:loc>${SITE}${picture}</image:loc></image:image>`), '  </url>'];
  };
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">', ...MAIN.flatMap(page), '</urlset>', ''].join('\n');
}
if (process.argv.includes('--write')) {
  await fs.writeFile(path.join(root, 'galerija/index.html'), gallery(await read('galerija/index.html')));
  await fs.writeFile(path.join(root, 'sitemap.xml'), sitemap());
}
assert.equal(gallery(await read('galerija/index.html')), await read('galerija/index.html'), 'data/gallery.json has changed: run node tests/search.mjs --write');

/* ---------- Every page ---------- */
const files = git('ls-files', '*.html').split('\n');
const seen = { title: new Map(), description: new Map() };
const schema = {};
for (const file of files) {
  const html = await read(file);
  const all = (pattern) => [...html.matchAll(pattern)].map(match => match[1]);
  const address = '/' + file.replace(/index\.html$/, '');
  const robots = all(/<meta name="robots" content="([^"]*)"/g);
  assert.equal(all(/<title>([^<]*)<\/title>/g).length, 1, `${file}: one title`);
  assert.doesNotMatch(html, /<meta name="keywords"/, `${file}: search engines have ignored keyword lists for years`);
  if (/noindex/.test(robots.join())) continue;
  assert.deepEqual(all(/<link rel="canonical" href="([^"]*)"/g), [SITE + (file === 'kainos/index.html' ? '/paslaugos/' : address)], `${file}: its address`);
  if (file === 'kainos/index.html') {
    assert.match(html, /http-equiv="refresh" content="0; url=\/paslaugos\/"/, 'The old prices page leads to the services');
    continue;
  }
  for (const [name, [value], least, most] of [['title', all(/<title>([^<]*)<\/title>/g), 20, 66], ['description', all(/<meta name="description" content="([^"]*)"/g), 70, 160]]) {
    const words = plain(value);
    assert.ok(words.length >= least && words.length <= most, `${file}: the ${name} has ${words.length} letters (${least}–${most} are shown)`);
    assert.ok(!seen[name].has(words), `${file} and ${seen[name].get(words)} have the same ${name}`);
    seen[name].set(words, file);
  }
  assert.deepEqual(all(/<meta property="og:url" content="([^"]*)"/g), [SITE + address], `${file}: the shared address`);
  const [picture] = all(/<meta property="og:image" content="([^"]*)"/g);
  assert.ok(picture.startsWith(SITE) && (await exists(picture.slice(SITE.length))), `${file}: the shared picture ${picture}`);
  for (const image of html.match(/<img[^>]*>/g) || []) assert.match(image, /\salt="/, `${file}: a picture without alt`);
  schema[address] = all(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g).flatMap(text => JSON.parse(text)['@graph']);
}

/* ---------- The business data says what the site says ---------- */
const pricing = await read('js/pricing.js');
const window = { dispatchEvent() {} };
vm.runInNewContext(pricing, { window, CustomEvent: class {} });
const find = (address, type) => schema[address].filter(node => node['@type'] === type);
const [business] = find('/', 'AutomotiveBusiness');
assert.deepEqual(business.areaServed.slice(1).map(place => place.name), [...window.checkautoPricing.towns()], 'The towns are those of js/pricing.js');
for (const offers of [business.hasOfferCatalog.itemListElement, find('/paslaugos/', 'Service').map(service => service.offers)]) {
  assert.deepEqual(offers.map(offer => offer.priceSpecification.minPrice), ['full_inspection', 'computer_diagnostics'].map(code => window.checkautoPricing.base(code)), 'The prices are those of js/pricing.js');
}
for (const address of ['/', '/paslaugos/']) {
  const [description] = (await read(fileOf(address))).match(/<meta name="description"[^>]*>/);
  for (const price of description.match(/\d+(?= €)/g) || []) assert.ok(['full_inspection', 'computer_diagnostics'].some(code => window.checkautoPricing.base(code) === Number(price)), `${address}: ${price} € in the description is not a price of ours`);
}
for (const [address, nodes] of Object.entries(schema)) for (const node of nodes.filter(node => node['@id'] === business['@id'])) {
  for (const field of ['@type', 'name', 'telephone', 'email']) assert.equal(node[field], business[field], `${address}: the business has another "${field}"`);
}
const questions = [...(await read('duk/index.html')).matchAll(/<summary>([\s\S]*?)<\/summary><div class="faq-answer">([\s\S]*?)<\/div><\/details>/g)].map(([, question, answer]) => [plain(question), plain(answer.replace(/<p[^>]*><a [\s\S]*?<\/p>/g, ''))]);
assert.ok(questions.length > 5);
assert.deepEqual(find('/duk/', 'FAQPage')[0].mainEntity.map(entry => [entry.name, entry.acceptedAnswer.text]), questions, 'The questions are those on the page');

/* ---------- robots.txt, sitemap.xml and the staging copy ---------- */
const robots = await read('robots.txt');
assert.match(robots, new RegExp(`^Sitemap: ${SITE}/sitemap\\.xml$`, 'm'));
assert.doesNotMatch(robots, /^Disallow: \S/m, 'Nothing is closed to search engines');
const map = await read('sitemap.xml');
assert.deepEqual([...map.matchAll(/<loc>([^<]*)<\/loc>/g)].map(match => match[1].slice(SITE.length)), MAIN, 'sitemap.xml lists the main pages');
for (const [, day] of map.matchAll(/<lastmod>([^<]*)<\/lastmod>/g)) assert.match(day, /^20\d\d-\d\d-\d\d$/);
for (const [, picture] of map.matchAll(/<image:loc>([^<]*)<\/image:loc>/g)) assert.ok(await exists(picture.slice(SITE.length)), `sitemap.xml: ${picture} is not there`);
assert.equal([...map.matchAll(/<image:loc>/g)].length, shown.length * 4, 'data/gallery.json has changed: run node tests/search.mjs --write');
for (const [hostname, hidden] of [['checkauto.lt', false], ['www.checkauto.lt', false], ['staging.checkauto.lt', true]]) {
  const added = [];
  const page = { location: { hostname }, sessionStorage: { getItem: () => null, setItem() {} }, document: { createElement: () => ({}), head: { appendChild: tag => added.push(tag) } }, window: {} };
  vm.runInNewContext(await read('js/visit.js'), page);
  assert.equal(added.some(tag => tag.name === 'robots' && tag.content === 'noindex'), hidden, `${hostname} ${hidden ? 'stays out of' : 'is open to'} search engines`);
}
console.log(`Passed: ${seen.title.size} pages with their own titles and descriptions, business data as on the site, ${items.length} cases readable without scripts, sitemap.xml with ${shown.length * 4} pictures, robots.txt, the staging copy.`);
