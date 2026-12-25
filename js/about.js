(function () {
  'use strict';
  const {
    $,
    $$,
    calm,
    t,
    plural,
    speak,
    clamp,
    mix,
    smooth,
    nb,
    money,
    esc,
    spring,
    tick,
    seen,
    odometer,
    cases,
    photo,
    cutPhotos,
    onPrice,
    verdict,
    said,
    answered,
    sheet,
    deck
  } = checkautoPage;
  /* The parts below are written again when the language changes; what the old ones left running is stopped first. */
  let undo = [];
  const chip = yes => verdict(yes, yes ? t('cases.buy', 'Pirkti') : t('cases.no_buy', 'Nepirkti'));

  /* ---------- Listing and inspection: plays once by itself, then waits for your hand ---------- */
  /* The biggest rollback we have published, with the reading on the dashboard known. */
  const biggest = all => all.filter(x => x.odo && x.odo.gap && x.image).sort((a, b) => b.odo.gap - a.odo.gap)[0];
  function listing(all, again) {
    const c = biggest(all),
      ad = $('#ad');
    $('.about-listing').hidden = !c;
    if (!c) return;
    const [name, ...rest] = c.title.split(', '),
      spots = [
        [3, 62, 18.5],
        [2, 62, 42.5],
        [1, 62, 66.5]
      ];
    ad.innerHTML = `<div class="listing-photo"><div class="listing-before">${photo(c, 0)}</div><div class="listing-after">${photo(c, 0)}</div><span class="listing-label is-left">${esc(t('about.listing.ad', 'Skelbimas'))}</span><span class="listing-label is-right">${esc(t('about.listing.inspection', 'Patikra'))}</span>${spots.map(([i, x, y]) => `<div class="listing-detail" style="left:${x}%;top:${y}%"><div class="photo-frame photo-natural">${photo(c, i)}</div></div>`).join('')}<span class="listing-edge"></span><input type="range" min="0" max="100" value="100" aria-label="${esc(t('about.listing.slider', 'Riba tarp skelbimo ir patikros'))}"></div>
  <div class="listing-text"><h3>${esc(name)} <small>${esc(rest.join(', '))}</small></h3><div class="case-chat">${said(c.seller)}${answered(c.found, `<div class="odo-card"><small>${esc(t('cases.shown', 'Prietaisų skydelyje'))}</small><span data-was></span><small>${esc(t('cases.actual_units', 'Tikroji rida valdymo blokuose'))}</small><span data-is></span></div>`, verdict(c.yes, c.verdict))}</div></div>`;
    cutPhotos(ad);
    const pic = $('.listing-photo', ad),
      inp = $('input', ad),
      prs = $$('.listing-detail', ad),
      is = odometer($('[data-is]', ad), 'km', 6),
      was = $('[data-was]', ad),
      tg = $$('.listing-label', ad),
      REST = 34;
    let own = false;
    odometer(was, 'km', 6).set(c.odo.shown);
    was.classList.add('is-crossed');
    is.say(c.odo.actual);
    const pops = prs.map(e =>
      spring(
        0,
        v => {
          const o = clamp(v);
          e.style.visibility = o > 0.01 ? 'visible' : '';
          e.style.opacity = o;
          e.style.transform = `translateY(${(1 - v) * 18}px) scale(${mix(0.86, 1, v)})`;
        },
        240
      )
    );
    /* Until the inspection is uncovered our side of the conversation is only being typed. */
    $('.case-said--ours', ad).insertAdjacentHTML('beforeend', '<span class="listing-typing" aria-hidden="true"><i></i><i></i><i></i></span>');
    let known = null,
      wait;
    const reveal = k => {
      if (k === known) return;
      known = k;
      clearTimeout(wait);
      ad.classList.toggle('is-known', k);
      was.style.setProperty('--cut', k ? 1 : 0);
      if (!k) return;
      is.set(0);
      wait = setTimeout(() => is.roll(c.odo.actual), calm ? 0 : 450);
    };
    const show = x => {
      pic.style.setProperty('--x', x + '%');
      inp.value = x;
      tg[0].style.opacity = x > 24 ? 1 : 0;
      tg[1].style.opacity = x < 74 ? 1 : 0;
      reveal(x < 72);
      pops.forEach((p, i) => {
        const on = x < [60, 55, 50][i] ? 1 : 0;
        if (p.to !== on) p.go(on);
      });
    };
    const s = spring(100, show, 60),
      at = e => {
        const r = pic.getBoundingClientRect();
        return clamp(((e.clientX - r.left) / r.width) * 100, 4, 96);
      };
    let g = null;
    show(100);
    const take = e => {
      g.on = own = true;
      pic.classList.add('is-held');
      try {
        pic.setPointerCapture(e.pointerId);
      } catch {}
    };
    pic.addEventListener('pointerdown', e => {
      if (e.button) return;
      g = { x: e.clientX, y: e.clientY, on: false };
      if (e.pointerType === 'mouse') {
        take(e);
        s.go(at(e), 420);
      }
    });
    pic.addEventListener('pointermove', e => {
      if (!g) return;
      const dx = Math.abs(e.clientX - g.x);
      if (!g.on && dx > 6 && dx > Math.abs(e.clientY - g.y)) take(e);
      if (g.on) s.go(at(e), 900);
    });
    for (const n of ['pointerup', 'pointercancel'])
      pic.addEventListener(n, () => {
        g = null;
        pic.classList.remove('is-held');
      });
    inp.addEventListener('input', () => {
      own = true;
      s.go(clamp(+inp.value, 4, 96), 420);
    });
    if (calm || again) {
      own = true;
      s.set(REST);
    } else {
      /* Whichever is reached first, the photo or the conversation under it */
      const start = () => setTimeout(() => own || s.go(REST, 9), 700);
      seen(pic, start, 0.7);
      seen($('.case-said--ours', ad), start, 0.5);
    }
  }

  let prices = () => {};
  onPrice(() => prices());

  /* ---------- The scale: whatever the verdict, the inspection costs the same, so it always comes back to level ---------- */
  function weigh(all, again) {
    const box = $('#scale'),
      part = (n, [l, t, w, h], more = '') =>
        `<img class="scale-${more || n}" src="/assets/images/scale/${n}.webp" width="${Math.round(w * 150)}" height="${Math.round(h * 150)}" alt="" decoding="async" draggable="false" style="--l:${l};--t:${t};--w:${w}">`;
    const CAR = [-1.8377 + 2.75, -1.6771 + 1.0087, 3.5812, 2.2478];
    const side = (k, yes, car) =>
      `<div class="scale-side ${k}"><div class="scale-side-art">${part('empty', [0, 0, 5.5, 3.2])}${part('pan', [0, 0, 5.5, 3.2], 'loaded')}${part(car, CAR, 'car')}</div><div class="scale-tag"><span>${chip(yes)}<b class="scale-price"></b></span></div></div>`;
    const counts = [all.filter(c => !c.yes).length, all.filter(c => c.yes).length];
    box.innerHTML = `<div class="scale-balance" aria-hidden="true"><div class="scale-stage">${part('stand', [0, 0, 13, 5.2])}${part('link', [3.1533, 3.0933, 6.6933, 0.22])}${part('beam', [3.1, 1.0533, 6.8, 1.6333])}${side('is-left', false, 'car-a')}${side('is-right', true, 'car-b')}${part('hub', [6.14, 2.1133, 0.72, 1.26])}</div></div>`;
    [
      ['about.scale.no', { one: '{n} kartą patarėme nepirkti', few: '{n} kartus patarėme nepirkti', other: '{n} kartų patarėme nepirkti' }],
      ['about.scale.yes', { one: '{n} kartą patarėme pirkti', few: '{n} kartus patarėme pirkti', other: '{n} kartų patarėme pirkti' }]
    ].forEach(([key, forms], i) => {
      $$('#says a>span:first-child')[i].textContent = plural(counts[i], key, forms);
    });
    const label = () => $$('.scale-price', box).forEach(p => (p.textContent = money(checkautoPricing.base('full_inspection'))));
    label();
    prices = label;

    /* The model's own measures: arm, height of the two joints, and how much the camera's angle flattens a height. */
    const ARM = 3.25,
      FLAT = 0.9537,
      HUB = 2.409,
      LOW = 3.201,
      bal = $('.scale-balance', box),
      beam = $('.scale-beam', box),
      link = $('.scale-link', box);
    beam.style.transformOrigin = `50% ${((HUB - 1.0533) / 1.6333) * 100}%`;
    link.style.transformOrigin = '50% 50%';
    const pls = $$('.scale-side', box).map(e => ({
      e,
      on: $('.scale-loaded', e),
      car: $('.scale-car', e),
      tag: $('.scale-tag', e),
      h: 1,
      q: 0,
      load: 0,
      push: 0
    }));
    const stage = $('.scale-stage', box);
    let ang = 0,
      vel = 0,
      time = 0,
      thud = 0,
      run = null;
    const draw = () => {
      const c = Math.cos(ang),
        s = Math.sin(ang),
        u = bal.clientWidth / 11.75,
        turn = `matrix(${c},${s * FLAT},${-s / FLAT},${c},0,0)`;
      beam.style.transform = link.style.transform = turn;
      pls.forEach((p, i) => {
        const k = i ? 1 : -1;
        p.e.style.transform = `translate3d(${(k * ARM * (c - 1) * u).toFixed(2)}px,${(k * ARM * s * FLAT * u).toFixed(2)}px,0)`;
        p.car.style.transform = `translate3d(0,${(-p.h * 2.3 * u).toFixed(2)}px,0) scale(${1 + p.q * 0.35},${1 - p.q})`;
        p.car.style.opacity = smooth(1, 0.86, p.h);
        p.on.style.opacity = smooth(0.4, 0, p.h);
      });
      stage.style.transform = thud ? `translateY(${(thud * u).toFixed(2)}px)` : '';
    };
    const rest = () => {
      pls.forEach(p => {
        p.h = 0;
        p.load = 1;
        p.tag.style.opacity = 1;
        p.tag.style.transform = 'translate(-50%,-100%)';
      });
      ang = vel = 0;
      time = 99;
      draw();
    };
    const size = new ResizeObserver(draw);
    undo.push(() => {
      size.disconnect();
      run && run();
    });
    if (calm) {
      rest();
      return size.observe(bal);
    }
    /* Each car falls, faster and faster, and stops dead on its platform. The blow throws the beam past where the weight alone would
     hold it; the second blow throws it back across the middle, and it swings out on its own. Cars never hop. */
    const START = [0.08, 0.62],
      FALL = 0.38,
      HOLD = 0.135,
      KICK = 1.25,
      press = t => (t > 0 ? (t / 0.05) * Math.exp(1 - t / 0.05) : 0);
    const go = () => {
      if (!run) run = tick(step);
    };
    function step(dt) {
      time += dt;
      thud = 0;
      pls.forEach((p, i) => {
        const t = time - START[i];
        p.h = 1 - clamp(t / FALL) ** 2;
        if (t >= FALL && !p.load) {
          p.load = 1;
          vel += (i ? 1 : -1) * KICK;
          p.tag.classList.add('is-shown');
        }
        p.q = 0.045 * press(t - FALL);
        thud += 0.04 * press(t - FALL);
      });
      const goal = clamp((pls[1].load + pls[1].push - pls[0].load - pls[0].push) * HOLD, -0.15, 0.15),
        n = Math.ceil(dt / 0.004),
        q = dt / n;
      for (let i = 0; i < n; i++) {
        vel += (88 * (goal - ang) - 6.4 * vel) * q;
        ang += vel * q;
      }
      draw();
      if (time > START[1] + FALL + 0.6 && !pls.some(p => p.push) && Math.abs(vel) < 6e-4 && Math.abs(ang) < 4e-4) {
        ang = vel = 0;
        draw();
        run = null;
        return false;
      }
    }
    draw();
    size.observe(bal);
    if (again) rest();
    else Promise.all($$('img', bal).map(i => i.decode().catch(() => {}))).then(() => seen(bal, go, 0.55));
    /* A platform gives way under a finger or the mouse, and levels out again when it is let go. */
    for (const p of pls) {
      p.e.addEventListener('pointerdown', e => {
        if (time > START[1] + FALL + 0.6) {
          p.push = 0.85;
          go();
        }
      });
    }
    for (const n of ['pointerup', 'pointercancel', 'blur']) {
      const up = () => pls.forEach(p => (p.push = 0));
      addEventListener(n, up);
      undo.push(() => removeEventListener(n, up));
    }
  }

  /* ---------- Judgement: photo, finding and verdict change together, in one place ---------- */
  function judge(all) {
    /* The car of the comparison above is not shown twice. */
    const others = all.filter(c => c !== biggest(all)),
      pick = y => {
        const a = others.filter(c => c.yes === y && c.featured);
        return (a.length ? a : others.filter(c => c.yes === y)).slice(0, 3);
      },
      a = pick(true),
      b = pick(false),
      rows = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) rows.push(...[a[i], b[i]].filter(Boolean));
    const root = $('.judge-deck'),
      box = $('#lines'),
      pane = $('.judge-cards'),
      n = rows.length,
      wide = matchMedia('(min-width:960px)'),
      off = new AbortController(),
      { signal } = off;
    $('.about-judge').hidden = !n;
    if (!n) return;
    box.innerHTML = rows
      .map(
        (c, i) =>
          `<button type="button" class="judge-line deck-mark" data-own="1" data-i="${i}"><span><b>${esc(nb(c.headline))}</b><small>${esc(c.name)}</small></span>${chip(c.yes)}</button>`
      )
      .join('');
    pane.innerHTML = `<div class="deck-track">${rows.map(c => `<button type="button" class="judge-card"><span class="photo-frame">${photo(c, c.key)}</span><span class="judge-caption"><small>${esc(c.name)}</small><b>${esc(nb(c.headline))}</b>${chip(c.yes)}<span class="scale-side-art">${esc(nb(c.found))}</span></span></button>`).join('')}</div><div class="judge-marks">${rows.map((c, i) => `<button type="button" class="deck-mark" aria-label="${esc(t('cases.position', '{i} iš {n}', { i: i + 1, n }))}: ${esc(c.headline)}"></button>`).join('')}</div>`;
    cutPhotos(pane);
    const lns = $$('.judge-line', box),
      cds = $$('.judge-card', pane),
      dk = deck({ root, track: $('.deck-track', pane), marks: [lns, $$('.judge-marks button', pane)], stacked: () => wide.matches });
    undo.push(() => {
      off.abort();
      dk.destroy();
    });
    const open = i => {
      dk.go(i);
      sheet.open(rows[i], { part: rows[i].key, home: () => (wide.matches ? lns[i] : cds[i]), from: () => $('.photo-frame', cds[i]) });
    };
    cds.forEach((c, i) => c.addEventListener('click', () => open(i)));
    box.onclick = e => {
      const l = e.target.closest('.judge-line');
      if (l) open(+l.dataset.i);
    };
    /* On a wide screen, pointing at a row or reaching it with the keyboard shows it, and the clock waits meanwhile. */
    root.addEventListener(
      'pointerover',
      e => {
        if (e.pointerType !== 'mouse' || !wide.matches) return;
        const l = e.target.closest('.judge-line');
        if (l) dk.go(+l.dataset.i);
        dk.hold(!!e.target.closest('.judge-line,.judge-cards'));
      },
      { signal }
    );
    root.addEventListener('pointerleave', () => wide.matches && dk.hold(false), { signal });
    box.addEventListener(
      'focusin',
      e => {
        const l = e.target.closest('.judge-line');
        if (l && l.matches(':focus-visible')) {
          dk.go(+l.dataset.i);
          dk.hold(true);
        }
      },
      { signal }
    );
    box.addEventListener('focusout', () => dk.hold(false), { signal });
    const fit = () => cds.forEach(c => (c.tabIndex = wide.matches ? -1 : 0));
    wide.addEventListener(
      'change',
      () => {
        fit();
        dk.set(dk.i);
      },
      { signal }
    );
    fit();
    dk.set(0);
  }
  let started = false;
  speak(() =>
    cases()
      .then(all => {
        undo.forEach(f => f());
        undo = [];
        listing(all, started);
        weigh(all, started);
        judge(all);
        started = true;
      })
      .catch(e => {
        console.error(e);
        $$('.about-listing,.about-scale .scale,.about-judge').forEach(x => x.remove());
      })
  );
})();
