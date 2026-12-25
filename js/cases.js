/* Shared by the services, gallery and about pages and every case's own page: the published cases with their photos, the odometer,
   prices, both languages, and motion that behaves like weight instead of a timer. tools/pages.mjs runs it too, to write the
   cases into the pages. */
window.checkautoPage = (function () {
  const $ = (s, r = document) => r.querySelector(s),
    $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
    mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  };

  /* ---------- Languages ----------
     Lithuanian is written next to its key, English comes from /lang/en/. speak(fn) runs fn once the language is known and
     again whenever the visitor changes it. */
  const i18n = () => window.checkautoI18n;
  const english = () => Boolean(i18n()) && i18n().getLanguage() === 'en',
    locale = () => (english() ? 'en-GB' : 'lt-LT');
  /* An address of ours in the language of the page */
  const link = url => (i18n() ? i18n().address(url) : url);
  const t = (key, lithuanian, values) => {
    let text = i18n() ? i18n().translate(key, lithuanian) : lithuanian;
    for (const k in values) text = text.split('{' + k + '}').join(values[k]);
    return text;
  };
  /* Lithuanian needs three forms (1 kartą, 2 kartus, 15 kartų), English two; the English ones are kept as key_one and key_other. */
  const plural = (n, key, forms, values) => {
    const form = new Intl.PluralRules(locale()).select(n),
      k = form === 'one' || form === 'few' ? form : 'other';
    return t(key + '_' + k, forms[k], { n, ...values });
  };
  function speak(fn) {
    let last = null;
    const run = () => {
      const now = english();
      if (now !== last) {
        last = now;
        fn();
      }
    };
    window.addEventListener('checkauto:languagechange', run);
    if (!i18n() || document.readyState !== 'loading') run();
  }

  /* A number never breaks away from its unit at the end of a line. */
  const nb = t =>
    String(t)
      .replace(/(\d)[ \u00a0](?=\d{3}(?!\d))/g, '$1\u00a0')
      .replace(/(\d) (?=(km|µm|mm|V|€)(?![a-zą-ž]))/gi, '$1\u00a0')
      .replace(/ (?=[–—] )/g, '\u00a0');
  const num = n => new Intl.NumberFormat(locale()).format(n).replace(/\s/g, '\u00a0');
  const money = (n, digits = 0) =>
    new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits })
      .format(n)
      .replace(/\s/g, '\u00a0');
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /* ---------- One clock for everything that moves; it stops by itself when nothing does ---------- */
  const jobs = new Set();
  let frame = 0,
    last = 0;
  const loop = now => {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    for (const f of [...jobs]) if (f(dt, now) === false) jobs.delete(f);
    frame = jobs.size ? requestAnimationFrame(loop) : 0;
  };
  const tick = f => {
    jobs.add(f);
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(loop);
    }
    return () => jobs.delete(f);
  };
  /* A spring without overshoot: it can be redirected at any moment and keeps its speed. */
  function spring(value, on, stiffness = 170) {
    const s = {
      x: value,
      v: 0,
      to: value,
      k: stiffness,
      on,
      busy: false,
      go(to, k) {
        s.to = to;
        if (k) s.k = k;
        if (calm) return s.set(to);
        if (!s.busy) {
          s.busy = true;
          tick(s.step);
        }
        return s;
      },
      set(x) {
        s.x = s.to = x;
        s.v = 0;
        s.on(x);
        return s;
      },
      step(dt) {
        const n = Math.ceil(dt / 0.008),
          h = dt / n,
          c = 2 * Math.sqrt(s.k);
        for (let i = 0; i < n; i++) {
          s.v += (s.k * (s.to - s.x) - c * s.v) * h;
          s.x += s.v * h;
        }
        const e = Math.max(1e-4, Math.abs(s.to) * 1e-5);
        if (Math.abs(s.to - s.x) < e * 8 && Math.abs(s.v) < e * 80) {
          s.x = s.to;
          s.v = 0;
          s.busy = false;
          s.on(s.x);
          return false;
        }
        s.on(s.x);
      }
    };
    return s;
  }
  const seen = (el, fn, at = 0.35) => {
    const o = new IntersectionObserver(
      e => {
        if (e.some(x => x.isIntersecting)) {
          o.disconnect();
          fn();
        }
      },
      { threshold: at }
    );
    o.observe(el);
  };

  /* ---------- Odometer ----------
     set(1234.5) shows any value, also between two digits, so it can follow a drag, a scroll or a drive. */
  function odometer(el, unit, places = 1) {
    el.classList.add('odo');
    /* The drums hold every digit there is: nothing for a search engine's preview. */
    el.innerHTML = `<span class="odo-digits" aria-hidden="true" data-nosnippet></span><em aria-hidden="true">${unit}</em><span class="visually-hidden"></span>`;
    const box = el.firstChild,
      said = el.lastChild;
    let cells = [];
    const grow = n => {
      while (cells.length < n) {
        const i = document.createElement('i'),
          b = document.createElement('b');
        b.innerHTML = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(d => `<span>${d}</span>`).join('');
        i.append(b);
        cells.push(i);
        box.prepend(i);
        if (cells.length % 3 === 0) i.classList.add('is-group');
      }
    };
    grow(places);
    const o = {
      value: 0,
      set(v) {
        v = Math.max(0, v);
        o.value = v;
        const len = String(Math.floor(v + 1e-6)).length;
        grow(Math.max(places, len));
        let carry = v % 1;
        cells.forEach((c, i) => {
          const p = 10 ** i,
            d = Math.floor(v / p + 1e-9) % 10,
            f = i ? (carry >= 0 && (v % p) / p > 1 - 1 / p ? (v % p) - (p - 1) : 0) : carry;
          c.firstChild.style.transform = `translateY(${-(d + clamp(f)) * 1.25}em)`;
          c.hidden = i >= Math.max(places, len);
        });
        return o;
      },
      say(v) {
        said.textContent = num(Math.round(v)) + ' ' + unit;
        return o;
      }
    };
    /* Every drum turns to its digit on its own, the way a counter is reset. */
    o.roll = (v, from) => {
      if (from !== undefined) {
        cells.forEach(c => (c.firstChild.style.transition = 'none'));
        o.set(from);
        void el.offsetWidth;
      }
      o.say(v);
      const s = String(Math.round(v));
      grow(s.length);
      cells.forEach((c, i) => {
        const d = +(s[s.length - 1 - i] || 0);
        c.hidden = i >= Math.max(places, s.length);
        const b = c.firstChild;
        b.style.transition = calm ? 'none' : `transform ${0.85 + i * 0.09}s cubic-bezier(.16,.84,.24,1)`;
        b.style.transform = `translateY(${-d * 1.25}em)`;
      });
      o.value = v;
      clearTimeout(o.t);
      o.t = setTimeout(() => cells.forEach(c => (c.firstChild.style.transition = '')), 1500);
      return o;
    };
    return o;
  }

  /* ---------- Cases: /data/gallery.json ----------
     Works with the fields every case has. These are optional: headline (a short title), key (which detail photo shows the finding
     best), spot (where on the car it belongs), featured and report. Without them the texts are worked out from the rest. */
  const short = text => {
    text = text
      .replace(
        /^(Patikros metu (nustatyt|pastebėt|rast|užfiksuot)\S*|(During (the )?|The )?inspection,?( revealed| uncovered)?|Diagnostics revealed)\s*/i,
        ''
      )
      .replace(/^,?\s*(kad|that)\s+/i, '')
      .split(/[,:;.]\s|\s?[–—]\s?/)[0]
      .trim();
    if (text.length > 62) text = text.slice(0, 62).replace(/\s+\S*$/, '') + '…';
    return text.charAt(0).toUpperCase() + text.slice(1);
  };
  let cuts = {};
  function read(x) {
    const l = x[english() ? 'en' : 'lt'] || x.lt,
      parts = l.title.split(', '),
      o = x.odometer,
      gap = o && o.shown ? o.actual - o.shown : 0,
      image = x.image && x.imageAvailable !== false ? x.image : '';
    return {
      id: x.id,
      cat: x.category,
      tag: l.tag,
      yes: x.recommended === true,
      make: parts[0].split(' ')[0],
      name: parts.length > 1 ? parts[0] + ', ' + parts[parts.length - 1] : l.title,
      title: l.title,
      seller: l.seller,
      found: l.found,
      said: x.lt.found,
      verdict: l.verdict,
      odo: o ? { shown: o.shown, actual: o.actual, gap } : null,
      headline: l.headline || (gap ? t('cases.rolled_back', 'Rida atsukta {km} km', { km: num(gap) }) : short(l.found)),
      image,
      photos: (cuts[image] || []).slice(0, 4),
      small: (cuts[image] || [])[4] || '',
      key: x.key || 1,
      featured: x.featured === true,
      report: l.report || null,
      spot: x.spot ? { at: x.spot.at, photo: x.spot.photo, text: x.spot[english() ? 'en' : 'lt'] || x.spot.lt } : null,
      captions: l.photos || [],
      plate: x.plate || '',
      vin: x.vin || '',
      company: x.company || '',
      ai: x.ai === true
    };
  }
  const early = window.checkautoEarly || {}; // the gallery asks for the cases before this script has arrived
  const json = url => {
    const asked = early[url] || fetch(url, { cache: 'no-cache', credentials: 'same-origin' });
    delete early[url];
    return asked.then(r => {
      if (!r.ok) throw Error(url + ' ' + r.status);
      return r.json();
    });
  };
  let raw;
  const byLanguage = {};
  function cases() {
    if (!raw) {
      raw = Promise.all([json('/data/gallery.json'), json('/data/gallery-photos.json').catch(() => ({}))]).then(([d, c]) => {
        if (!Array.isArray(d.items) || !d.items.length) throw Error('no cases');
        cuts = c;
        return d.items;
      });
      raw.catch(() => {
        raw = null;
      });
    }
    return raw.then(items => byLanguage[locale()] || (byLanguage[locale()] = items.map(read)));
  }

  /* ---------- Photos ----------
     Every case is published as one collage: the car on the left, three details on the right. The seams are found in the picture
     itself, so a new case needs nothing but its collage. /data/gallery-photos.json lists the collages that have ready-cut,
     lighter copies: the car, its three details and a small picture of the car for the list. A collage that is not listed there is
     split here. */
  const seams = {};
  function findSeams(url) {
    return (
      seams[url] ||
      (seams[url] = fetch(url)
        .then(r => r.blob())
        .then(createImageBitmap)
        .then(img => {
          const W = 480,
            H = Math.round((W * img.height) / img.width),
            c = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { willReadFrequently: true });
          c.drawImage(img, 0, 0, W, H);
          const d = c.getImageData(0, 0, W, H).data,
            at = (x, y) => (y * W + x) * 4;
          const jump = (a, b) => Math.min(60, Math.abs(d[a] - d[b]) + Math.abs(d[a + 1] - d[b + 1]) + Math.abs(d[a + 2] - d[b + 2]));
          const sharp = p =>
            p.map((v, i) => {
              let s = 0,
                n = 0;
              for (let k = Math.max(0, i - 6); k <= Math.min(p.length - 1, i + 6); k++) {
                s += p[k];
                n++;
              }
              return v - s / n;
            });
          const peak = (p, lo, hi) => {
            let b = Math.round(p.length * lo);
            for (let i = b; i < p.length * hi; i++) if (p[i] > p[b]) b = i;
            return b;
          };
          const cols = sharp(
              Array.from({ length: W - 1 }, (_, x) => {
                let s = 0;
                for (let y = 0; y < H; y++) s += jump(at(x, y), at(x + 1, y));
                return s / H;
              })
            ),
            x = peak(cols, 0.5, 0.86) + 1;
          const rows = sharp(
              Array.from({ length: H - 1 }, (_, y) => {
                let s = 0;
                for (let i = x + 2; i < W; i++) s += jump(at(i, y), at(i, y + 1));
                return s / (W - x);
              })
            ),
            y1 = peak(rows, 0.22, 0.8);
          for (let y = Math.max(0, y1 - Math.round(H * 0.15)); y < Math.min(rows.length, y1 + H * 0.15); y++) rows[y] = -99;
          const ys = [y1 + 1, peak(rows, 0.22, 0.8) + 1].sort((a, b) => a - b).map(y => y / H);
          return { w: img.width, h: img.height, x: x / W, ys };
        }))
    );
  }
  /* HTML for one photo of a case: 0 is the car, 1-3 the details. It always fills its box. */
  function photo(c, i, attrs = '', alt = '') {
    if (!c.image) return `<span class="photo-missing">${esc(t('cases.image_unavailable', 'Nuotrauka nepasiekiama'))}</span>`;
    if (c.photos[i]) return `<img src="${esc(c.photos[i])}" alt="${esc(alt)}" decoding="async" draggable="false" ${attrs}>`;
    return `<span class="photo-cut" data-cut="${esc(c.image)}" data-part="${i}"><img src="${esc(c.image)}" alt="" decoding="async" draggable="false" ${attrs}></span>`;
  }
  /* Attributes for photo(c, 0) where the car is shown small: the browser then takes the lighter picture. */
  const lighter = (c, sizes) => (c.small ? ` srcset="${esc(c.small)} 640w, ${esc(c.photos[0])} 1085w" sizes="${sizes}"` : '');
  /* A photo that does not load leaves a note instead of an empty box. */
  document.addEventListener(
    'error',
    e => {
      const i = e.target;
      if (i.tagName !== 'IMG' || !i.closest('.photo-frame,.case-sheet-photos,.photo-flight')) return;
      const note = document.createElement('span');
      note.className = 'photo-missing';
      note.textContent = t('cases.image_unavailable', 'Nuotrauka nepasiekiama');
      (i.closest('.photo-cut') || i).replaceWith(note);
    },
    true
  );
  /* Places the right part of a collage; call after adding photo() to the page. The seams are looked for when the photo comes near. */
  function cutPhotos(root) {
    const put = (e, s) => {
      const i = +e.dataset.part,
        pad = 4 / s.w,
        x0 = i ? s.x + pad : 0,
        x1 = i ? 1 : s.x - pad,
        y = [0, ...s.ys, 1],
        y0 = i ? y[i - 1] + pad : 0,
        y1 = i ? y[i] - pad : 1;
      for (const [k, v] of Object.entries({
        rw: (x1 - x0) * s.w,
        rh: (y1 - y0) * s.h,
        w: s.w,
        cx: ((x0 + x1) / 2) * s.w,
        cy: ((y0 + y1) / 2) * s.h
      }))
        e.style.setProperty('--' + k, v.toFixed(1));
    };
    const near = new IntersectionObserver(
      l =>
        l.forEach(x => {
          if (!x.isIntersecting) return;
          near.unobserve(x.target);
          findSeams(x.target.dataset.cut)
            .then(s => put(x.target, s))
            .catch(() => {});
        }),
      { rootMargin: '600px' }
    );
    $$('.photo-cut:not([data-done])', root).forEach(e => {
      e.dataset.done = '';
      put(e, { w: 1920, h: 1080, x: 0.612, ys: [0.369, 0.686] });
      near.observe(e);
    });
  }

  /* ---------- Deck: cards side by side that move on by themselves and follow a finger ----------
     The next card peeks in, so it is plain that there is more. Holding a card stops the clock; letting go, swiping or tapping a
     mark starts it again from there. marks: lists of buttons or rows, one per card; the clock is their css animation "fill". */
  function deck({ root, track, marks, change = () => {}, stacked = () => false, touch = track }) {
    const cards = [...track.children],
      n = cards.length;
    const off = new AbortController(),
      { signal } = off;
    let gap = 20,
      i = -1,
      near = false,
      over = false,
      asleep = false,
      g = null,
      swiped = false;
    const place = x => {
      gap = clamp(track.getBoundingClientRect().left + 1, 14, 40);
      cards.forEach((c, k) => {
        const d = ((((k - x + n / 2) % n) + n) % n) - n / 2;
        c.style.transform = stacked() ? '' : `translate3d(${(d * (c.offsetWidth + gap)).toFixed(1)}px,0,0)`;
        c.style.visibility = stacked() || Math.abs(d) < 1.7 ? '' : 'hidden';
      });
    };
    const pos = spring(0, x => place(x), 150),
      state = () => root.classList.toggle('is-running', near && !over && !asleep && !calm && n > 1);
    const go = (to, still) => {
      const k = ((to % n) + n) % n;
      if (still || stacked()) pos.set(to);
      else pos.go(to);
      if (k !== i) {
        i = k;
        for (const l of [cards, ...marks])
          l.forEach((e, q) => {
            e.classList.toggle('is-current', q === k);
            e.classList.toggle('is-past', q < k);
            if (l !== cards) e.setAttribute('aria-current', q === k);
          });
        if (!stacked()) cards.forEach((c, q) => (c.inert = q !== k));
        change(k);
      }
    };
    const near_ = k => {
      const c = Math.round(pos.to),
        d = (((k - c) % n) + n) % n;
      return c + (d > n / 2 ? d - n : d);
    };
    marks.forEach(l =>
      l.forEach((b, k) =>
        b.addEventListener('click', () => {
          if (b.matches('button') && !b.dataset.own) go(near_(k));
        })
      )
    );
    root.addEventListener(
      'animationend',
      e => {
        if (e.animationName === 'deck-fill') go(Math.round(pos.to) + 1);
      },
      { signal }
    );
    const eye = new IntersectionObserver(
      e => {
        near = e[0].isIntersecting;
        state();
      },
      { threshold: 0.45 }
    );
    eye.observe(root);
    touch.addEventListener(
      'pointerdown',
      e => {
        if (e.button || stacked() || e.target.closest('[data-noswipe]')) return;
        swiped = false;
        g = { x: e.clientX, y: e.clientY, p: pos.x, t: e.timeStamp, on: false, v: 0 };
        over = true;
        state();
      },
      { signal }
    );
    addEventListener(
      'pointermove',
      e => {
        if (!g) return;
        const dx = e.clientX - g.x;
        if (!g.on) {
          if (Math.abs(dx) < 7) return;
          if (Math.abs(dx) < Math.abs(e.clientY - g.y)) {
            g = null;
            over = false;
            return state();
          }
          g.on = swiped = true;
          try {
            touch.setPointerCapture(e.pointerId);
          } catch {}
          root.classList.add('is-held');
        }
        const w = cards[0].offsetWidth + gap || touch.offsetWidth,
          x = g.p - dx / w,
          dt = Math.max(1, e.timeStamp - g.t);
        g.v = mix(g.v, ((x - pos.x) / dt) * 1000, 0.5);
        g.t = e.timeStamp;
        pos.set(x);
      },
      { signal }
    );
    const end = () => {
      if (!g) return;
      const q = g;
      g = null;
      over = false;
      root.classList.remove('is-held');
      if (q.on) {
        /* a short push is enough */ const a = Math.round(q.p),
          far = pos.x - a,
          need = Math.min(0.2, 56 / (cards[0].offsetWidth || 300));
        go(a + (Math.abs(far) > need || (Math.abs(q.v) > 0.8 && far * q.v > 0) ? Math.sign(far) : 0));
      }
      state();
    };
    addEventListener('pointerup', end, { signal });
    addEventListener('pointercancel', end, { signal });
    track.addEventListener(
      'click',
      e => {
        if (swiped) {
          swiped = false;
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true
    );
    track.addEventListener('dragstart', e => e.preventDefault());
    addEventListener('resize', () => place(pos.to), { signal });
    return {
      go: k => go(near_(k)),
      set: k => {
        i = -1;
        go(k, true);
      },
      get i() {
        return i;
      },
      hold(v) {
        over = v;
        state();
      },
      sleep(v) {
        asleep = v;
        state();
      },
      place: () => place(pos.x),
      destroy() {
        off.abort();
        eye.disconnect();
        pos.set(pos.x);
        root.classList.remove('is-running', 'is-held');
      }
    };
  }

  /* ---------- Prices: js/pricing.js ---------- */
  const price = (service, town) => checkautoPricing.visit(service, town);
  const onPrice = fn => addEventListener('checkauto:pricechange', fn);

  const mark = yes => (yes ? '<path d="m5.5 12.5 4.3 4.3L18.5 8"/>' : '<path d="m7 7 10 10M17 7 7 17"/>');
  const icon = (d, size = 20) =>
    `<svg class="menu-icon" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${typeof d === 'string' ? d : mark(d)}</svg>`;
  /* The site's own verdict label */
  const verdict = (yes, text) =>
    `<span class="advice ${yes ? 'advice--yes' : 'advice--no'}"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="${yes ? 'm8.5 12.5 2.5 2.5 4.5-5' : 'm9 9 6 6m0-6-6 6'}"/></svg>${esc(text)}</span>`;
  /* The conversation: the seller from the left, we from the right. A message is only its words; who speaks stands above it.
     Styled by .case-chat in css/styles.css. */
  const message = (who, picture, body, ours) =>
    `<div class="case-said${ours ? ' case-said--ours' : ''}"><p class="case-name">${who}</p><span class="case-avatar" aria-hidden="true">${picture}</span><div class="case-bubble">${body}</div></div>`;
  const said = text =>
    message(
      esc(t('cases.seller', 'Pardavėjas')),
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20a7 7 0 0 1 14 0"/></svg>',
      `<blockquote><p>${esc(text)}</p></blockquote>`
    );
  /* figures: the odometer, if there is one; it comes first, like a picture with its caption. advice: verdict(), the last line */
  const answered = (text, figures, advice) => message('checkauto.lt', '', `${figures}<p>${esc(nb(text))}</p>${advice}`, true);

  /* ---------- A case, as the gallery and its own page show it ----------
     The readings are written out for whoever reads the page without scripts; js/case-sheet.js puts the counters in their place. */
  const reading = km => `${num(km)}\u00a0km`;
  /* "Volkswagen Passat 2.0 TDI, 2015", the engine and the year in grey */
  const heading = c => {
    const [name, ...rest] = c.title.split(', ');
    return `${esc(name)} <small>${esc(rest.join(', '))}</small>`;
  };
  /* What the photo of the car shows besides the car: its number plate, also in one piece, the way people type it, and a name on it */
  const plate = (c, both) => {
    const whole = c.plate.replace(/[ -]/g, '');
    return (c.plate && ', ' + t('cases.plate', 'valstybinis numeris {plate}', { plate: c.plate + (both && whole !== c.plate ? ` (${whole})` : '') })) + (both && c.company && !c.captions.some(words => words.includes(c.company)) ? ', ' + c.company : '');
  };
  /* One card of the list, a link to the case's own page. The first photos are on the screen at once, so they do not wait, and the
     first row comes before everything else. The words of the card name the car, so the photo's own words are only for search engines. */
  const tile = (c, i) =>
    `<a class="gallery-tile" href="${esc(c.page)}" data-id="${c.id}"><span class="tile-media"><span class="photo-frame" aria-hidden="true">${photo(c, 0, (i < 2 ? 'fetchpriority="high"' : i < 4 ? '' : 'loading="lazy"') + lighter(c, '(max-width: 699px) 50vw, 370px'), t('gallery.photo_alt', 'Patikrintas automobilis: {car}', { car: c.title + plate(c) }))}</span>${c.odo ? `<span class="tile-odo">${c.odo.shown ? `<span class="tile-odo-shown"><small>${esc(t('gallery.dashboard', 'Skydelis'))}</small> <span data-was>${reading(c.odo.shown)}</span></span> ` : ''}<span><small>${esc(t('cases.actual', 'Tikroji rida'))}</small> <span data-is>${reading(c.odo.actual)}</span></span></span>` : ''}</span> <span class="tile-text"><small>${esc(c.name)}</small> <b>${esc(nb(c.headline))}</b> ${verdict(c.yes, c.yes ? t('cases.buy', 'Pirkti') : t('cases.no_buy', 'Nepirkti'))}</span></a>`;
  /* What photo k shows (0 is the car, 1–3 the details), said aloud and written for search engines */
  const caption = (c, k) => c.captions[k - 1] || '';
  const photoLabel = (c, k) =>
    k ? t('cases.photo_detail', 'Detalės nuotrauka {n} iš 3', { n: k }) + (caption(c, k) && ': ' + caption(c, k)) : t('cases.photo_car', 'Automobilio nuotrauka') + plate(c);
  const photoAlt = (c, k) => (k ? caption(c, k) && `${c.title}: ${caption(c, k)}` : c.title + plate(c, true));
  /* Under the car's name: the four photos, beginning with the given one, and the conversation */
  const album = (c, first = 0, attrs = () => '') =>
    `<div class="case-sheet-count" aria-hidden="true">1 / 4</div>${c.ai ? `<p class="case-sheet-ai">${esc(t('cases.ai', 'Nuotraukos apdorotos DI'))}</p>` : ''}<div class="case-sheet-photos" role="group" aria-label="${esc(t('cases.photos', 'Nuotraukos'))}">${[first, ...[0, 1, 2, 3].filter(k => k !== first)].map((k, n) => `<button type="button" data-p="${k}"${n ? '' : ' class="is-front"'} aria-label="${esc(photoLabel(c, k))}">${photo(c, k, attrs(k), photoAlt(c, k))}</button>`).join('')}</div>`;
  const talk = c => {
    const { shown, actual } = c.odo || {},
      figures = c.odo
        ? `<div class="odo-card"><div>${shown ? `<span><small>${esc(t('cases.shown', 'Prietaisų skydelyje'))}</small> <span data-was>${reading(shown)}</span></span> ` : ''}<span><small>${esc(shown ? t('cases.actual', 'Tikroji rida') : t('cases.actual_units', 'Tikroji rida valdymo blokuose'))}</small> <span data-is>${reading(actual)}</span></span></div></div>`
        : '';
    return `<div class="case-sheet-text case-chat">${said(c.seller)}${answered(c.found, figures, verdict(c.yes, c.verdict))}</div>`;
  };
  /* The example of a report on the services page: the first case that has one, or the likeliest other */
  const reportSample = list => {
    const best = (cat, yes) =>
        list.find(c => c.cat === cat && c.yes === yes && c.featured) ||
        list.find(c => c.cat === cat && c.yes === yes) ||
        list.find(c => c.cat === cat),
      lazy = 'loading="lazy"';
    const c = list.find(x => x.report) || best('engine', false) || list[0],
      rows = c.report || [[c.key, c.tag, c.found]],
      [name, ...rest] = c.title.split(', ');
    return `<header><b>check<span>auto</span>.lt</b> <span>${esc(t('services.report.sample', 'Ataskaitos pavyzdys'))}</span></header><div class="report-top" style="--i:0"><div><h3>${esc(name)}</h3><p>${esc(rest.join(', '))}</p>${verdict(c.yes, c.verdict)}</div><div class="photo-frame">${photo(c, 0, lazy + lighter(c, '220px'), c.title)}</div></div>${rows.map(([i, h, x], k) => `<div class="report-row" style="--i:${k + 1}"><div class="photo-frame">${photo(c, i, lazy, photoAlt(c, i))}</div><div><b>${esc(h)}</b><p>${esc(nb(x))}</p></div></div>`).join('')}`;
  };
  /* The title of a case's page: the car and what we found, no longer than search engines show */
  const pageTitle = c => {
    const what = /^.[a-ząčęėįšųūž ]/.test(c.headline) ? c.headline.charAt(0).toLowerCase() + c.headline.slice(1) : c.headline,
      titles = [c.title, c.name].map(name => `${name.replace(/,/g, '')}: ${what}`.replace(/\u00a0/g, ' ')),
      long = titles.find(title => title.length < 66) || titles[1];
    return long.length < 51 ? long + ' | checkauto.lt' : long;
  };

  return {
    $,
    $$,
    calm,
    english,
    link,
    t,
    plural,
    speak,
    verdict,
    said,
    answered,
    heading,
    tile,
    photoLabel,
    photoAlt,
    album,
    talk,
    reportSample,
    pageTitle,
    clamp,
    mix,
    smooth,
    nb,
    num,
    money,
    esc,
    tick,
    spring,
    seen,
    odometer,
    deck,
    cases,
    photo,
    lighter,
    cutPhotos,
    price,
    onPrice,
    icon
  };
})();
