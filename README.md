# staging.checkauto.lt

A static site: GitHub Pages serves the files as they are.

## After any change

```bash
node tools/pages.mjs
```

It writes everything that is made from other files, so that the site can be read without running a script:

| Made | From |
| --- | --- |
| the header and the footer in every page | `js/components.js` |
| the English pages, `en/…` | the Lithuanian pages and `lang/en/` |
| a page for every inspected car, `galerija/<car>/` and `en/gallery/<car>/`, and the list in the gallery | `data/gallery.json`, `js/cases.js` |
| titles for shared links, addresses in both languages, business data | the pages' own titles, `js/pricing.js`, `tools/pages.mjs` |
| versions of styles, scripts and texts (`?v=…`) | their contents |
| `sitemap.xml`, `llms.txt` | all of the above |

Change the files on the right, never the made ones: they are written over. In the Lithuanian pages, what stands between
`<!-- name: tools/pages.mjs -->` and `<!-- /name -->` is made too.

## Legal texts

- The terms and the privacy policy are written in `taisykles-ir-salygos/`, `privatumo-politika/` and, in English, `lang/en/terms.json` and
  `lang/en/privacy.json`. After a change of meaning, give the document a new version in both languages and in `js/contact-form.js`:
  it is saved with every booking.
- The words next to the tick for beginning within 14 days are kept in `data/legal-consents.json`, version by version, as evidence.
- `sutarties-atsisakymas/` is the page for withdrawing from a contract (Civil Code, Article 6.228-10). It sends the statement to the
  function `manage-booking` of the booking system, which also cancels the visit when the booking number and the email address fit one;
  while that does not answer, the page prepares an email instead.
- `vizitas/` ("Mano vizitas") is where a customer changes the time of a visit or cancels it: through the link in the emails, which carries
  a key (`?v=`), or with the booking number and the email address. It uses the same function and the booking page's calendar
  (`js/calendar.js`). It is not in the sitemap, and the terms (section 10) promise what it does: change them together.

## Pictures in the emails

`assets/email/` holds the pictures that the emails of the booking system load. No page uses them, but keep them where they are: an email
that was sent long ago loads them again whenever it is opened.

## Prepare a release for checkauto.lt

From a clean staging checkout, run `node tools/production.mjs ../production-copy` with a new directory name.
Copy the result over the production branch for the pull request, keeping production-only files. The command
regenerates the HTML for checkauto.lt and creates the final directory only after the production checks pass.
GitHub Pages checks the HTML again before publishing, even if a copy was made by hand.

## After a new version is on checkauto.lt

```bash
node tools/notify.mjs
```

It tells Bing and the other search engines of IndexNow which pages are new. Google reads `sitemap.xml` by itself.

## Style of the code

Prettier formats the scripts and the styles (`.prettierrc.json`; the drawings in `.prettierignore` are data and stay as they are):

```bash
npx prettier --write "{js,tools,tests}/*.{js,mjs}" "css/*.css"
```

Scripts do without what iPhones before iOS 15.4 lack, such as `findLast`, `at` or `structuredClone`.

## Checks

```bash
node tests/search.mjs
```

```bash
node tests/gallery-data.mjs
```

The browser tests need Playwright; `CHECKAUTO_PLAYWRIGHT_MODULE` can point to a copy that is installed elsewhere:

```bash
for test in tests/*.browser.mjs; do node "$test" || break; done
```
