(function () {
  'use strict';
  const { $, $$, calm, t: say, speak, clamp, mix, nb, esc, spring, seen, cases, photo, lighter, cutPhotos, icon, verdict, sheet } = checkautoPage;
  const wall = $('#wall'),
    bar = $('#bar');
  const narrow = matchMedia('(max-width: 699px)');
  let all = [],
    list = [],
    T = new Map(),
    stale = false;
  const f = { v: '', make: '', cat: '' };
  const DOWN = '<path d="m6 9 6 6 6-6"/>',
    short = yes => (yes ? say('cases.buy', 'Pirkti') : say('cases.no_buy', 'Nepirkti'));

  /* ---------- List: every card is one cell, so the eye can run along the rows ---------- */
  /* the detail behind the car shows under a mouse; a phone has no use for it */
  const lazy = 'loading="lazy"',
    hover = matchMedia('(hover: hover)').matches;
  function build() {
    T.clear();
    wall.innerHTML = all
      .map(
        /* The first photos are on the screen at once, so they do not wait. The button's text names the car, so the photo's words are
           only for search engines, and so are the messages: a tap on the card shows them. */
        (c, i) =>
          `<button type="button" class="gallery-tile" data-id="${c.id}" style="opacity:0"><span class="tile-media"><span class="photo-frame" aria-hidden="true">${photo(c, 0, (i < 4 ? 'fetchpriority="high"' : lazy) + lighter(c, '(max-width: 699px) 50vw, 370px'), say('gallery.photo_alt', 'Patikrintas automobilis: {car}', { car: c.title }))}${hover ? photo(c, c.key, lazy) : ''}</span>${c.odo ? `<span class="tile-odo">${c.odo.shown ? `<span class="tile-odo-shown"><small>${esc(say('gallery.dashboard', 'Skydelis'))}</small><span data-was></span></span>` : ''}<span><small>${esc(say('cases.actual', 'Tikroji rida'))}</small><span data-is></span></span></span>` : ''}</span><span class="tile-text"><small>${esc(c.name)}</small><b>${esc(nb(c.headline))}</b>${verdict(c.yes, short(c.yes))}</span><span hidden>${esc(c.seller)} ${esc(c.found)} ${esc(c.verdict)}</span></button>`
      )
      .join('');
    for (const c of all) {
      const e = $(`[data-id="${c.id}"]`, wall),
        t = { c, e, on: false };
      const paint = () => {
        const o = clamp(t.so.x);
        e.style.transform = `translate3d(${t.sx.x.toFixed(2)}px,${t.sy.x.toFixed(2)}px,0) scale(${mix(0.94, 1, o)})`;
        e.style.opacity = o;
        e.style.visibility = o < 0.01 ? 'hidden' : '';
      };
      t.sx = spring(0, () => t.so && paint(), 210);
      t.sy = spring(0, () => t.so && paint(), 210);
      t.so = spring(0, paint, 260);
      T.set(c.id, t);
      if (c.odo) sheet.dials(e, c, go => seen(e, go, 0.25));
    }
    cutPhotos(wall);
  }
  function place(quick) {
    const W = wall.clientWidth;
    stale = !W;
    if (stale) return;
    const cols = W < 700 ? 2 : 3,
      gap = W < 700 ? 8 : 16,
      cell = (W - gap * (cols - 1)) / cols,
      ph = cell * (W < 700 ? 0.92 : 0.78);
    wall.style.setProperty('--ph', ph + 'px');
    for (const t of T.values()) t.e.style.width = cell + 'px';
    const tall = new Map(
      list.map(c => {
        const e = T.get(c.id).e;
        e.style.height = 'auto';
        return [c.id, e];
      })
    );
    for (const [id, e] of tall) tall.set(id, e.offsetHeight);
    const at = new Map();
    let y = 0;
    for (let i = 0; i < list.length; i += cols) {
      const row = list.slice(i, i + cols),
        h = Math.max(...row.map(c => tall.get(c.id)));
      row.forEach((c, n) => at.set(c.id, { x: n * (cell + gap), y, h }));
      y += h + gap;
    }
    let k = 0;
    for (const t of T.values()) {
      const p = at.get(t.c.id),
        e = t.e;
      e.inert = !p;
      if (p) e.style.height = p.h + 'px';
      if (!p) {
        t.so.go(0, 420);
        t.on = false;
        continue;
      }
      if (quick || calm) {
        t.sx.set(p.x);
        t.sy.set(p.y);
        t.so.set(1);
      } else if (!t.on) {
        t.sx.set(p.x);
        t.sy.set(p.y + 24);
        const w = Math.min(k, 9) * 18;
        setTimeout(() => {
          if (t.on) {
            t.sy.go(p.y);
            t.so.go(1);
          }
        }, w);
      } else {
        t.sx.go(p.x);
        t.sy.go(p.y);
      }
      t.on = true;
      k++;
    }
    wall.style.height = Math.max(0, y - gap) + 'px';
  }
  const hit = (c, g) => (!g.v || c.yes === (g.v === 'yes')) && (!g.make || c.make === g.make) && (!g.cat || c.cat === g.cat);
  /* Every number in a list of choices tells how many cases that choice would leave, given the other filters. How many there are now
     is what the heading says; screen readers hear it here. */
  function filters() {
    const n = g => all.filter(c => hit(c, { ...f, ...g })).length;
    const name = (key, value) =>
      key === 'cat' ? (all.find(c => c.cat === value) || {}).tag || '' : key === 'v' ? (value ? short(value === 'yes') : '') : value;
    const opts = (key, first) => {
      const keys = (key === 'v' ? ['no', 'yes'] : [...new Set(all.map(c => c[key]))])
        .map(k => [k, n({ [key]: k })])
        .sort((a, b) => key !== 'v' && (b[1] - a[1] || a[0].localeCompare(b[0], 'lt')));
      return (
        `<option value="">${esc(first)}</option>` +
        keys
          .map(
            ([k, m]) =>
              `<option value="${esc(k)}"${f[key] === k ? ' selected' : ''}${m ? '' : ' disabled'}>${esc(name(key, k))} (${m})</option>`
          )
          .join('')
      );
    };
    const x = bar.scrollLeft,
      focus =
        document.activeElement && bar.contains(document.activeElement) ? document.activeElement.dataset.k || document.activeElement.id : '';
    /* On a phone all three filters are the same kind of button, so they fit next to each other. */
    const small = narrow.matches;
    bar.innerHTML =
      (small
        ? ''
        : [
            ['', say('gallery.all', 'Visi')],
            ['no', short(false)],
            ['yes', short(true)]
          ]
            .map(
              ([v, t]) =>
                `<button type="button" class="gallery-pill${f.v === v ? ' is-active' : ''}" data-k="v${v}" data-v="${v}" aria-pressed="${f.v === v}">${t}</button>`
            )
            .join('') + '<hr>') +
      [
        ['make', say('gallery.make', 'Markė'), say('gallery.all_makes', 'Visos markės')],
        ['cat', say('gallery.problem', 'Problema'), say('gallery.all_problems', 'Visos problemos')],
        ...(small ? [['v', say('gallery.verdict', 'Išvada'), say('gallery.all_verdicts', 'Visos išvados')]] : [])
      ]
        .map(
          ([k, t, a]) =>
            `<label class="gallery-pill gallery-select${f[k] ? ' has-value' : ''}"><span>${esc(name(k, f[k]) || t)}</span>${icon(DOWN, 16)}<select id="f-${k}" aria-label="${esc(t)}">${opts(k, a)}</select></label>`
        )
        .join('') +
      `<div class="gallery-tally"><p class="visually-hidden" role="status">${esc(say('gallery.showing', 'Rodoma {shown} iš {total}', { shown: list.length, total: all.length }))}</p><button type="button" data-k="reset"${f.v || f.make || f.cat ? '' : ' hidden'}>${esc(say('gallery.clear', 'Išvalyti'))}</button></div>`;
    bar.scrollLeft = x;
    if (focus)
      (document.getElementById(focus) || $(`[data-k="${focus}"]:not([hidden])`, bar) || $('.gallery-pill', bar)).focus({
        preventScroll: true
      });
  }
  function apply(quick) {
    list = all.filter(c => hit(c, f));
    filters();
    headline();
    $('.gallery-empty').hidden = !!list.length;
    $('.gallery-empty').textContent = say('gallery.empty', 'Tokių patikrų dar nepaskelbėme.');
    place(quick);
    /* The heading holds the answer, so a new choice brings it back into view. */
    if (!quick && scrollY > 0) scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
  }
  bar.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.k === 'reset') Object.assign(f, { v: '', make: '', cat: '' });
    else f.v = b.dataset.v;
    apply();
  };
  bar.onchange = e => {
    f[e.target.id.slice(2)] = e.target.value;
    apply();
  };

  const show = (c, push) =>
    sheet.open(c, {
      set: list.includes(c) ? list : all,
      hash: true,
      push,
      from: c => {
        const t = T.get(c.id);
        return t && t.on && $('.photo-frame', t.e);
      }
    });

  /* ---------- Start: everything here is counted from the published cases ---------- */
  /* "Iš 27 patikrintų automobilių 15 patarėme nepirkti", and with a filter "Iš 8 patikrintų Volkswagen 5 patarėme nepirkti". */
  function headline() {
    const n = list.length,
      no = list.filter(c => !c.yes).length,
      make = f.make,
      tens = n % 100 > 10 && n % 100 < 20,
      single = !tens && n % 10 === 1,
      word = single ? 'automobilį' : !tens && n % 10 > 1 ? 'automobilius' : 'automobilių',
      put = (first, second, good) =>
        ($('#gh').innerHTML = `${esc(first)} <b${good ? ' class="is-good"' : ''}>${esc(second)}</b>`);
    if (!n) return;
    const wasNo = say('gallery.advised_no', 'patarėme nepirkti'),
      wasYes = say('gallery.advised_yes', 'patarėme pirkti');
    if (f.v)
      return put(
        make ? say('gallery.count_make', '{n} {make}', { n, make }) : say('gallery.count', '{n} {word}', { n, word: f.v === 'yes' ? word : single ? 'automobilio' : 'automobilių' }),
        f.v === 'yes' ? wasYes : wasNo,
        f.v === 'yes'
      );
    if (n === 1 && (make || f.cat))
      return put(make ? say('gallery.one_make', 'Vienas patikrintas {make}', { make }) : say('gallery.one_such', 'Vienas toks automobilis'), no ? wasNo : wasYes, !no);
    const first = f.cat
      ? make
        ? say('gallery.of_such_make', single ? 'Iš {n} tokio {make}' : 'Iš {n} tokių {make}', { n, make })
        : say('gallery.of_such', single ? 'Iš {n} tokio automobilio' : 'Iš {n} tokių automobilių', { n })
      : make
        ? say('gallery.of_make', single ? 'Iš {n} patikrinto {make}' : 'Iš {n} patikrintų {make}', { n, make })
        : say('gallery.title_inspected', single ? 'Iš {total} patikrinto automobilio' : 'Iš {total} patikrintų automobilių', { total: n });
    put(first, no ? say('gallery.title_advised', '{no} patarėme nepirkti', { no }) : say('gallery.all_good', 'visus patarėme pirkti'), !no);
  }
  /* Links from other pages: #nepirkti, #pirkti or #atvejis-9 */
  let started = false,
    width = 0;
  function route() {
    const h = location.hash.slice(1),
      c = all.find(c => 'atvejis-' + c.id === h),
      kind = h === 'nepirkti' || h === 'pirkti';
    if (kind) Object.assign(f, { v: h === 'pirkti' ? 'yes' : 'no', make: '', cat: '' });
    if (!started || kind) apply(true);
    if (!c && sheet.now && !kind) sheet.shut(false);
    if (c && (!sheet.now || c.id !== sheet.now.id)) show(c, false);
  }
  function start() {
    wall.onclick = e => {
      const t = e.target.closest('[data-id]');
      if (t) show(all.find(c => c.id === +t.dataset.id));
    };
    addEventListener('hashchange', route);
    route();
    started = true;
    width = innerWidth;
    addEventListener('resize', () => {
      if (innerWidth !== width || stale) {
        width = innerWidth;
        place(true);
      }
    });
    document.fonts.ready.then(() => place(true));
    if (narrow.addEventListener) narrow.addEventListener('change', filters);
  }
  speak(() =>
    cases()
      .then(items => {
        all = items;
        build();
        wall.removeAttribute('aria-busy');
        if (started) apply(true);
        else start();
      })
      .catch(e => {
        console.error(e);
        wall.removeAttribute('aria-busy');
        wall.innerHTML = '';
        bar.innerHTML = '';
        const n = $('.gallery-empty');
        n.hidden = false;
        n.textContent = say('gallery.error', 'Patikrų nepavyko įkelti.') + ' ';
        const again = document.createElement('button');
        again.type = 'button';
        again.className = 'btn btn-secondary';
        again.textContent = say('gallery.retry', 'Bandyti dar kartą');
        again.onclick = () => location.reload();
        n.append(again);
      })
  );
})();
