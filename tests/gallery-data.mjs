import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const data = JSON.parse(await fs.readFile(path.join(root, 'data/gallery.json'), 'utf8'));
const html = await fs.readFile(path.join(root, 'index.html'), 'utf8');
const aboutHtml = await fs.readFile(path.join(root, 'apie/index.html'), 'utf8');
const galleryHtml = await fs.readFile(path.join(root, 'galerija/index.html'), 'utf8');
const photos = JSON.parse(await fs.readFile(path.join(root, 'data/gallery-photos.json'), 'utf8'));
const exists = file =>
  fs.access(path.join(root, file)).then(
    () => true,
    () => false
  );

const CATEGORIES = ['body', 'engine', 'mileage', 'electrical'];
const TEXT_FIELDS = ['tag', 'title', 'seller', 'found', 'verdict'];
const SPOTS = ['paint', 'brakes', 'mileage', 'dash', 'radar', 'battery'];
const isDetail = value => [1, 2, 3].includes(value);
const isText = value => typeof value === 'string' && value.trim() !== '';
const isKilometres = value => Number.isInteger(value) && value > 0;

assert.ok(Array.isArray(data.items) && data.items.length, 'gallery.json has no "items" list');

const errors = [];
const ids = new Set();
for (const [index, item] of data.items.entries()) {
  const name = `Entry ${index + 1} (id ${item.id})`;
  if (!Number.isInteger(item.id)) errors.push(`${name}: "id" must be a whole number without quotes`);
  else if (ids.has(item.id)) errors.push(`${name}: "id" ${item.id} is used more than once`);
  ids.add(item.id);
  if (!CATEGORIES.includes(item.category)) errors.push(`${name}: "category" must be one of ${CATEGORIES.join(', ')}`);
  if (typeof item.recommended !== 'boolean') errors.push(`${name}: "recommended" must be true or false without quotes`);
  for (const lang of ['lt', 'en']) {
    for (const field of TEXT_FIELDS) {
      if (typeof item[lang]?.[field] !== 'string' || !item[lang][field].trim()) errors.push(`${name}: "${lang}.${field}" is missing`);
    }
  }

  if (item.imageAvailable !== false && !(item.image && (await exists(item.image))))
    errors.push(`${name}: the picture ${item.image} is not in the repository (or set "imageAvailable": false)`);

  // Optional fields
  if ('plate' in item && !/^[A-Z0-9]+([ -][A-Z0-9]+)*$/.test(item.plate))
    errors.push(`${name}: "plate" is written in capital letters and digits, like "ABC 123"`);
  if ('vin' in item && !/^[A-HJ-NPR-Z0-9]{17}$/.test(item.vin)) errors.push(`${name}: "vin" has 17 letters and digits, without I, O and Q`);
  if ('company' in item && !isText(item.company)) errors.push(`${name}: "company" is empty`);
  if ('key' in item && !isDetail(item.key)) errors.push(`${name}: "key" must be 1, 2 or 3`);
  if ('featured' in item && typeof item.featured !== 'boolean') errors.push(`${name}: "featured" must be true or false without quotes`);
  if ('spot' in item && !(SPOTS.includes(item.spot?.at) && isDetail(item.spot.photo) && isText(item.spot.lt) && isText(item.spot.en))) {
    errors.push(`${name}: "spot" needs "at" (${SPOTS.join(', ')}), "photo" (1, 2 or 3), "lt" and "en"`);
  }
  for (const field of ['headline', 'report', 'photos']) {
    if (field in item.lt !== field in item.en) errors.push(`${name}: "${field}" must be given in both languages, or in neither`);
  }
  for (const lang of ['lt', 'en']) {
    if ('headline' in item[lang] && !isText(item[lang].headline)) errors.push(`${name}: "${lang}.headline" is empty`);
    if ('photos' in item[lang] && !(Array.isArray(item[lang].photos) && item[lang].photos.length === 3 && item[lang].photos.every(isText)))
      errors.push(`${name}: "${lang}.photos" must describe all three detail photos`);
    const report = item[lang].report;
    if (
      report &&
      !(
        Array.isArray(report) &&
        report.length &&
        report.every(row => Array.isArray(row) && isDetail(row[0]) && isText(row[1]) && isText(row[2]))
      )
    )
      errors.push(`${name}: "${lang}.report" must be a list of [photo, "title", "text"]`);
  }

  const odometer = item.odometer;
  if (item.category === 'mileage' && !odometer) {
    errors.push(
      `${name}: mileage cases need "odometer": { "shown": …, "actual": … } (use "shown": null if the dashboard reading is unknown)`
    );
  }
  if (odometer) {
    if (item.category !== 'mileage') errors.push(`${name}: "odometer" belongs only on "mileage" cases`);
    if (!Object.hasOwn(odometer, 'shown'))
      errors.push(`${name}: "odometer.shown" is missing; write "shown": null if the dashboard reading is unknown`);
    else if (odometer.shown !== null && !isKilometres(odometer.shown))
      errors.push(`${name}: "odometer.shown" must be a whole number of km without quotes or spaces, or null`);
    // The odometer stands right above our message.
    for (const lang of ['lt', 'en'])
      for (const reading of [odometer.shown, odometer.actual].filter(isKilometres)) {
        const number = reading.toLocaleString('en').replaceAll(',', lang === 'lt' ? ' ' : ',');
        if (item[lang]?.found?.replaceAll('\u00a0', ' ').includes(number))
          errors.push(`${name}: "${lang}.found" repeats ${number}, which the odometer shows already`);
      }
    if (!isKilometres(odometer.actual)) errors.push(`${name}: "odometer.actual" must be a whole number of km without quotes or spaces`);
    if (isKilometres(odometer.shown) && isKilometres(odometer.actual) && odometer.actual <= odometer.shown) {
      errors.push(`${name}: "odometer.actual" (${odometer.actual}) must be larger than "odometer.shown" (${odometer.shown})`);
    }
  }
}
for (const [collage, parts] of Object.entries(photos)) {
  if (!Array.isArray(parts) || parts.length !== 5)
    errors.push(`gallery-photos.json: ${collage} needs five pictures: the car, three details and a small one of the car`);
  else for (const part of parts) if (!(await exists(part))) errors.push(`gallery-photos.json: ${part} does not exist`);
}
assert.deepEqual(errors, [], `gallery.json has errors:\n  ${errors.join('\n  ')}`);

// The same figures js/home.js computes; index.html keeps them as the no-JavaScript fallback.
const rollbacks = data.items.filter(item => item.category === 'mileage');
const measured = rollbacks
  .filter(item => isKilometres(item.odometer.shown))
  .map(item => ({
    id: item.id,
    shown: item.odometer.shown,
    actual: item.odometer.actual,
    hidden: item.odometer.actual - item.odometer.shown
  }))
  .sort((a, b) => b.hidden - a.hidden || a.id - b.id);
const expected = {
  total: data.items.length,
  notRecommended: data.items.filter(item => item.recommended === false).length,
  recommended: data.items.filter(item => item.recommended === true).length,
  rollbacks: rollbacks.length
};

const fallback = Object.fromEntries(
  [...html.matchAll(/data-gallery-figure="(\w+)">([^<]*)</g)].map(([, key, value]) => [key, Number(value.replace(/\D/g, ''))])
);
for (const [key, value] of Object.entries(expected)) {
  assert.equal(
    fallback[key],
    value,
    `index.html shows ${fallback[key]} for "${key}" but gallery.json gives ${value}; update the number in index.html`
  );
}

const fallbackCases = [...html.matchAll(/data-case="(\d+)" data-shown="(\d+)" data-actual="(\d+)"/g)].map(([, id, shown, actual]) => ({
  id: Number(id),
  shown: Number(shown),
  actual: Number(actual)
}));
assert.deepEqual(
  fallbackCases,
  measured.slice(0, 3).map(({ id, shown, actual }) => ({ id, shown, actual })),
  'The hero odometer cases in index.html differ from the three largest rollbacks in gallery.json; update the buttons in index.html'
);

const aboutFallback = Object.fromEntries(
  [...aboutHtml.matchAll(/data-about-figure="(\w+)">([^<]*)</g)].map(([, key, value]) => [key, Number(value.replace(/\D/g, ''))])
);
assert.deepEqual(
  aboutFallback,
  {
    notRecommended: expected.notRecommended,
    recommended: expected.recommended
  },
  'The verdict counts in apie/index.html differ from gallery.json; update the numbers in apie/index.html'
);

const galleryFallback = galleryHtml
  .match(/<h1 id="gh">Iš (\d+) patikrintų automobilių <b>(\d+) patarėme/)
  .slice(1)
  .map(Number);
assert.deepEqual(
  galleryFallback,
  [expected.total, expected.notRecommended],
  'The numbers in the title of galerija/index.html differ from gallery.json; update them there'
);

console.log(
  `Passed: ${data.items.length} gallery entries valid; homepage fallback figures ${JSON.stringify(expected)}, hero cases, gallery title and about page counts match gallery.json.`
);
