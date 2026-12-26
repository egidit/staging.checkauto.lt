// The gallery: filters, the wall of cards and the window with one case.
(function () {
  'use strict';
  const {
    $,
    $$,
    prefersReducedMotion,
    t,
    onLanguage,
    localizeAddress,
    clamp,
    lerp,
    escapeHtml,
    spring,
    onceVisible,
    loadCases,
    photoHtml,
    galleryTile,
    cutPhotos,
    icon,
    sheet
  } = checkautoPage;
  const wall = $('#wall');
  const bar = $('#bar');
  // tools/pages.mjs writes the cards into the page; each one links to the page of its case.
  const pageAddresses = new Map($$('.gallery-tile', wall).map(element => [+element.dataset.id, element.getAttribute('href')]));
  const narrowScreen = matchMedia('(max-width: 699px)');
  let all = [];
  let shownItems = [];
  const tiles = new Map();
  let isStale = false;
  const filter = { v: '', make: '', cat: '' };
  const ARROW_DOWN = '<path d="m6 9 6 6 6-6"/>';
  const verdictText = isAdvised => (isAdvised ? t('cases.buy', 'Pirkti') : t('cases.no_buy', 'Nepirkti'));

  // ---------- List: every card is one cell, so the eye can run along the rows ----------
  // The detail behind the car shows only under a mouse.
  const canHover = matchMedia('(hover: hover)').matches;
  function buildTiles() {
    tiles.clear();
    for (const item of all) item.page = localizeAddress(pageAddresses.get(item.id) || `/galerija/#atvejis-${item.id}`);
    // The cards that are there already stay, unless the cases or the language have changed.
    const template = document.createElement('template');
    const htmlOf = root => [...root.children].map(element => element.outerHTML).join('');
    template.innerHTML = all.map(galleryTile).join('');
    if (htmlOf(wall) !== htmlOf(template.content)) wall.innerHTML = template.innerHTML;
    if (canHover)
      all.forEach((item, i) =>
        $('.photo-frame', wall.children[i]).insertAdjacentHTML('beforeend', photoHtml(item, item.key, 'loading="lazy"'))
      );
    for (const item of all) {
      const element = $(`[data-id="${item.id}"]`, wall);
      const tile = { item, element, on: false };
      const paint = () => {
        const opacity = clamp(tile.springOpacity.x);
        element.style.transform = `translate3d(${tile.springX.x.toFixed(2)}px,${tile.springY.x.toFixed(2)}px,0) scale(${lerp(0.94, 1, opacity)})`;
        element.style.opacity = opacity;
        element.style.visibility = opacity < 0.01 ? 'hidden' : '';
      };
      tile.springX = spring(0, () => tile.springOpacity && paint(), 210);
      tile.springY = spring(0, () => tile.springOpacity && paint(), 210);
      tile.springOpacity = spring(0, paint, 260);
      tiles.set(item.id, tile);
      if (item.odo) sheet.rollReadings(element, item, play => onceVisible(element, play, 0.25));
    }
    cutPhotos(wall);
  }
  function placeTiles(isInstant) {
    const wallWidth = wall.clientWidth;
    isStale = !wallWidth;
    if (isStale) return;
    wall.classList.add('is-live');
    const columns = wallWidth < 700 ? 2 : 3;
    const gap = wallWidth < 700 ? 8 : 16;
    const cellWidth = (wallWidth - gap * (columns - 1)) / columns;
    const photoHeight = cellWidth * (wallWidth < 700 ? 0.92 : 0.78);
    wall.style.setProperty('--ph', `${photoHeight}px`);
    for (const tile of tiles.values()) tile.element.style.width = `${cellWidth}px`;
    const heights = new Map(
      shownItems.map(item => {
        const element = tiles.get(item.id).element;
        element.style.height = 'auto';
        return [item.id, element];
      })
    );
    for (const [id, element] of heights) heights.set(id, element.offsetHeight);
    const positions = new Map();
    let y = 0;
    for (let i = 0; i < shownItems.length; i += columns) {
      const row = shownItems.slice(i, i + columns);
      const height = Math.max(...row.map(item => heights.get(item.id)));
      row.forEach((item, column) => positions.set(item.id, { x: column * (cellWidth + gap), y, h: height }));
      y += height + gap;
    }
    let shownCount = 0;
    for (const tile of tiles.values()) {
      const position = positions.get(tile.item.id);
      const element = tile.element;
      element.inert = !position;
      if (position) element.style.height = `${position.h}px`;
      if (!position) {
        tile.springOpacity.go(0, 420);
        tile.on = false;
        continue;
      }
      if (isInstant || prefersReducedMotion) {
        tile.springX.set(position.x);
        tile.springY.set(position.y);
        tile.springOpacity.set(1);
      } else if (!tile.on) {
        tile.springX.set(position.x);
        tile.springY.set(position.y + 24);
        const delay = Math.min(shownCount, 9) * 18;
        setTimeout(() => {
          if (tile.on) {
            tile.springY.go(position.y);
            tile.springOpacity.go(1);
          }
        }, delay);
      } else {
        tile.springX.go(position.x);
        tile.springY.go(position.y);
      }
      tile.on = true;
      shownCount++;
    }
    wall.style.height = `${Math.max(0, y - gap)}px`;
  }
  const isMatch = (item, choice) =>
    (!choice.v || item.yes === (choice.v === 'yes')) &&
    (!choice.make || item.make === choice.make) &&
    (!choice.cat || item.cat === choice.cat);
  // The number next to a choice tells how many cases it would leave, given the other filters. How many are shown now is
  // in the heading; screen readers hear it here.
  function showFilters() {
    const countWith = change => all.filter(item => isMatch(item, { ...filter, ...change })).length;
    const choiceName = (key, value) =>
      key === 'cat'
        ? (all.find(item => item.cat === value) || {}).tag || ''
        : key === 'v'
          ? value
            ? verdictText(value === 'yes')
            : ''
          : value;
    const optionsHtml = (key, allLabel) => {
      const choices = (key === 'v' ? ['no', 'yes'] : [...new Set(all.map(item => item[key]))])
        .map(value => [value, countWith({ [key]: value })])
        .sort((a, b) => key !== 'v' && (b[1] - a[1] || a[0].localeCompare(b[0], 'lt')));
      return `<option value="">${escapeHtml(allLabel)}</option>${choices
        .map(
          ([value, count]) =>
            `<option value="${escapeHtml(value)}"${filter[key] === value ? ' selected' : ''}${count ? '' : ' disabled'}>${escapeHtml(choiceName(key, value))} (${count})</option>`
        )
        .join('')}`;
    };
    const scrollPosition = bar.scrollLeft;
    const focusedKey =
      document.activeElement && bar.contains(document.activeElement) ? document.activeElement.dataset.k || document.activeElement.id : '';
    // On a phone all three filters are the same kind of button, so they fit next to each other.
    const isNarrow = narrowScreen.matches;
    bar.innerHTML = `${
      (isNarrow
        ? ''
        : `${[
            ['', t('gallery.all', 'Visi')],
            ['no', verdictText(false)],
            ['yes', verdictText(true)]
          ]
            .map(
              ([value, label]) =>
                `<button type="button" class="gallery-pill${filter.v === value ? ' is-active' : ''}" data-k="v${value}" data-v="${value}" aria-pressed="${filter.v === value}">${label}</button>`
            )
            .join('')}<hr>`) +
      [
        ['make', t('gallery.make', 'Markė'), t('gallery.all_makes', 'Visos markės')],
        ['cat', t('gallery.problem', 'Problema'), t('gallery.all_problems', 'Visos problemos')],
        ...(isNarrow ? [['v', t('gallery.verdict', 'Išvada'), t('gallery.all_verdicts', 'Visos išvados')]] : [])
      ]
        .map(
          ([key, label, allLabel]) =>
            `<label class="gallery-pill gallery-select${filter[key] ? ' has-value' : ''}"><span>${escapeHtml(choiceName(key, filter[key]) || label)}</span>${icon(ARROW_DOWN, 16)}<select id="f-${key}" aria-label="${escapeHtml(label)}">${optionsHtml(key, allLabel)}</select></label>`
        )
        .join('')
    }<div class="gallery-tally"><p class="visually-hidden" role="status">${escapeHtml(t('gallery.showing', 'Rodoma {shown} iš {total}', { shown: shownItems.length, total: all.length }))}</p><button type="button" data-k="reset"${filter.v || filter.make || filter.cat ? '' : ' hidden'}>${escapeHtml(t('gallery.clear', 'Išvalyti'))}</button></div>`;
    bar.scrollLeft = scrollPosition;
    if (focusedKey)
      (document.getElementById(focusedKey) || $(`[data-k="${focusedKey}"]:not([hidden])`, bar) || $('.gallery-pill', bar)).focus({
        preventScroll: true
      });
  }
  function applyFilter(isInstant) {
    shownItems = all.filter(item => isMatch(item, filter));
    showFilters();
    showHeadline();
    $('.gallery-empty').hidden = !!shownItems.length;
    $('.gallery-empty').textContent = t('gallery.empty', 'Tokių patikrų dar nepaskelbėme.');
    placeTiles(isInstant);
    // The heading holds the answer, so a new choice brings it back into view.
    if (!isInstant && scrollY > 0) scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  }
  bar.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.k === 'reset') Object.assign(filter, { v: '', make: '', cat: '' });
    else filter.v = button.dataset.v;
    applyFilter();
  };
  bar.onchange = event => {
    filter[event.target.id.slice(2)] = event.target.value;
    applyFilter();
  };

  const openCase = (item, push) =>
    sheet.open(item, {
      set: shownItems.includes(item) ? shownItems : all,
      pages: true,
      push,
      from: current => {
        const tile = tiles.get(current.id);
        return tile && tile.on && $('.photo-frame', tile.element);
      }
    });

  // ---------- Start: everything here is counted from the published cases ----------
  // "Iš 27 patikrintų automobilių 15 patarėme nepirkti", and with a filter "Iš 8 patikrintų Volkswagen 5 patarėme
  // nepirkti".
  function showHeadline() {
    const count = shownItems.length;
    const notAdvised = shownItems.filter(item => !item.yes).length;
    const make = filter.make;
    const isTeen = count % 100 > 10 && count % 100 < 20;
    const isSingular = !isTeen && count % 10 === 1;
    const carWord = isSingular ? 'automobilį' : !isTeen && count % 10 > 1 ? 'automobilius' : 'automobilių';
    const write = (mainText, emphasis, isGood) =>
      ($('#gh').innerHTML = `${escapeHtml(mainText)} <b${isGood ? ' class="is-good"' : ''}>${escapeHtml(emphasis)}</b>`);
    if (!count) return;
    const advisedAgainst = t('gallery.advised_no', 'patarėme nepirkti');
    const advisedFor = t('gallery.advised_yes', 'patarėme pirkti');
    if (filter.v)
      return write(
        make
          ? t('gallery.count_make', '{n} {make}', { n: count, make })
          : t('gallery.count', '{n} {word}', { n: count, word: filter.v === 'yes' ? carWord : isSingular ? 'automobilio' : 'automobilių' }),
        filter.v === 'yes' ? advisedFor : advisedAgainst,
        filter.v === 'yes'
      );
    if (count === 1 && (make || filter.cat))
      return write(
        make ? t('gallery.one_make', 'Vienas patikrintas {make}', { make }) : t('gallery.one_such', 'Vienas toks automobilis'),
        notAdvised ? advisedAgainst : advisedFor,
        !notAdvised
      );
    const first = filter.cat
      ? make
        ? t('gallery.of_such_make', isSingular ? 'Iš {n} tokio {make}' : 'Iš {n} tokių {make}', { n: count, make })
        : t('gallery.of_such', isSingular ? 'Iš {n} tokio automobilio' : 'Iš {n} tokių automobilių', { n: count })
      : make
        ? t('gallery.of_make', isSingular ? 'Iš {n} patikrinto {make}' : 'Iš {n} patikrintų {make}', { n: count, make })
        : t('gallery.title_inspected', isSingular ? 'Iš {total} patikrinto automobilio' : 'Iš {total} patikrintų automobilių', {
            total: count
          });
    write(
      first,
      notAdvised
        ? t('gallery.title_advised', '{no} patarėme nepirkti', { no: notAdvised })
        : t('gallery.all_good', 'visus patarėme pirkti'),
      !notAdvised
    );
  }
  // Links from other pages: #nepirkti, #pirkti or #atvejis-9. With an open case the address is that of its page.
  let isStarted = false;
  let lastWidth = 0;
  function followAddress() {
    const hash = location.hash.slice(1);
    const item = all.find(candidate => `atvejis-${candidate.id}` === hash || candidate.page === location.pathname);
    const isFilterLink = hash === 'nepirkti' || hash === 'pirkti';
    if (isFilterLink) Object.assign(filter, { v: hash === 'pirkti' ? 'yes' : 'no', make: '', cat: '' });
    if (!isStarted || isFilterLink) applyFilter(true);
    if (!item && sheet.now && !isFilterLink) sheet.shut(false);
    if (item && (!sheet.now || item.id !== sheet.now.id)) openCase(item, false);
  }
  function start() {
    wall.onclick = event => {
      const clicked = event.target.closest('[data-id]');
      if (!clicked || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openCase(all.find(item => item.id === +clicked.dataset.id));
    };
    window.addEventListener('hashchange', followAddress);
    window.addEventListener('popstate', () => location.hash || followAddress());
    followAddress();
    isStarted = true;
    lastWidth = innerWidth;
    window.addEventListener('resize', () => {
      if (innerWidth !== lastWidth || isStale) {
        lastWidth = innerWidth;
        placeTiles(true);
      }
    });
    document.fonts.ready.then(() => placeTiles(true));
    if (narrowScreen.addEventListener) narrowScreen.addEventListener('change', showFilters);
  }
  onLanguage(() =>
    loadCases()
      .then(items => {
        all = items;
        buildTiles();
        if (isStarted) applyFilter(true);
        else start();
      })
      // Without the data there are no filters and no window, but the cards in the page still lead to the case pages.
      .catch(console.error)
  );
})();
