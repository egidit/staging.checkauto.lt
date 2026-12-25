/* Tells Bing, and through it the other search engines of https://www.indexnow.org, which pages are new or have changed, so that they do
   not have to find it out by themselves. For the real address only; run it once a new version is on checkauto.lt:

   node tools/notify.mjs              every page of sitemap.xml
   node tools/notify.mjs 2027-01-15   those changed on that day or later */
import fs from 'node:fs/promises';
import { root, SITE } from './pages.mjs';

const KEY = 'c7d012a7806c3e3341228c84fbdf8524'; // the file of this name in the root of the site shows that it is ours
const since = process.argv[2] || '';
const map = await fs.readFile(root + 'sitemap.xml', 'utf8');
const urlList = [...map.matchAll(/<loc>([^<]*)<\/loc>\s*<lastmod>([^<]*)/g)].filter(([, , day]) => day >= since).map(([, url]) => url);
const live = await fetch(`${SITE}/${KEY}.txt`).then(answer => (answer.ok ? answer.text() : ''));
if (live.trim() !== KEY) throw Error(`This version is not on ${SITE} yet: ${SITE}/${KEY}.txt is missing`);
for (const url of [urlList[0], urlList.at(-1)]) if (!(await fetch(url)).ok) throw Error(`${url} does not answer`);
const answer = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList })
});
console.log(answer.ok ? `${urlList.length} pages named` : `Refused: ${answer.status} ${await answer.text()}`);
