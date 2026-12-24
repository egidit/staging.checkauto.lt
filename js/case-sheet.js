/* One case, on a sheet above the page. Any page can open it, so a finding is read without losing your place. */
checkautoPage.sheet = (function () {
  const { $, $$, calm, clamp, mix, smooth, nb, esc, spring, odometer, photo, cutPhotos, icon, verdict, t } = checkautoPage;
  document.body.insertAdjacentHTML(
    'beforeend',
    '<div class="case-modal" role="dialog" aria-modal="true" aria-labelledby="ct"><div class="case-modal-backdrop"></div><div class="case-sheet"></div></div><div class="photo-flight" aria-hidden="true"></div>'
  );
  const box = $('.case-modal'),
    sh = $('.case-sheet', box),
    bg = $('.case-modal-backdrop', box),
    fly = $('.photo-flight');
  let now = null,
    o = {},
    pushed = false;
  const phone = () => innerWidth < 760;
  const fade = spring(
    0,
    v => {
      const a = clamp(v);
      bg.style.opacity = a;
      sh.style.opacity = phone() ? 1 : smooth(0.05, 0.7, a);
      sh.style.transform = phone() ? `translateY(${(1 - v) * 100}%)` : `translateY(${(1 - v) * 26}px)`;
    },
    190
  );
  const rect = e => {
    const r = e.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  };
  const inView = e => {
    if (!e || !e.isConnected || (!e.offsetParent && getComputedStyle(e).position !== 'fixed')) return false;
    const r = e.getBoundingClientRect();
    return r.width && r.bottom > 70 && r.top < innerHeight - 10;
  };
  /* Rolls the control units' reading from what the dashboard claimed to what was really there. */
  const dials = (root, c, when) => {
    const is = odometer($('[data-is]', root), 'km', 6);
    if (c.odo.shown) {
      const w = $('[data-was]', root);
      odometer(w, 'km', 6).set(c.odo.shown).say(c.odo.shown);
      w.classList.add('is-crossed');
    }
    const box = $('[data-is]', root);
    is.set(0).say(c.odo.actual);
    if (calm) return is.roll(c.odo.actual);
    box.classList.add('is-unknown');
    when(() =>
      setTimeout(() => {
        box.classList.remove('is-unknown');
        is.roll(c.odo.actual);
      }, 200)
    );
  };
  /* The photo that was touched flies into the sheet, and back to where it came from. */
  function flight(from, to, c, part, done) {
    fly.innerHTML = photo(c, part);
    cutPhotos(fly);
    fly.classList.add('is-flying');
    spring(
      0,
      v => {
        const q = n => mix(from[n], to[n], v);
        fly.style.transform = `translate3d(${q('x')}px,${q('y')}px,0)`;
        fly.style.width = q('w') + 'px';
        fly.style.height = q('h') + 'px';
        if (v === 1) {
          fly.classList.remove('is-flying');
          done();
        }
      },
      210
    ).go(1);
  }
  /* A detail photo is shown whole; the same photo, blurred, fills what is left. */
  const whole = b => {
    const on = (phone() || b.classList.contains('is-front')) && b.dataset.p !== '0';
    b.classList.toggle('is-whole', on);
    if (on && !$('.photo-backdrop', b)) {
      b.insertAdjacentHTML('afterbegin', `<span class="photo-backdrop">${photo(now, +b.dataset.p)}</span>`);
      cutPhotos(b);
    }
  };

  function fill(c, dir) {
    now = c;
    const set = o.set && o.set.includes(c) ? o.set : [c],
      i = set.indexOf(c),
      [name, ...rest] = c.title.split(', '),
      first = dir ? 0 : o.part || 0,
      order = [first, ...[0, 1, 2, 3].filter(k => k !== first)];
    sh.classList.toggle('gallery-card--recommended', c.yes);
    sh.innerHTML = `<header><h2 id="ct" tabindex="-1">${esc(name)} <small>${esc(rest.join(', '))}</small></h2><span class="gallery-tag gallery-tag--${c.cat}">${esc(c.tag)}</span><span class="case-sheet-verdict">${verdict(c.yes, c.yes ? t('cases.buy', 'Pirkti') : t('cases.no_buy', 'Nepirkti'))}</span></header><button type="button" class="case-sheet-close" aria-label="${esc(t('cases.close', 'Uždaryti'))}">${icon('<path d="m6 6 12 12M18 6 6 18"/>', 20)}</button>
    <div class="case-sheet-body"><div class="case-sheet-count" aria-hidden="true">1 / 4</div><div class="case-sheet-photos" role="group" aria-label="${esc(t('cases.photos', 'Nuotraukos'))}">${order.map((k, n) => `<button type="button" data-p="${k}"${n ? '' : ' class="is-front"'} aria-label="${esc(k ? t('cases.photo_detail', 'Detalės nuotrauka {n} iš 3', { n: k }) : t('cases.photo_car', 'Automobilio nuotrauka'))}">${photo(c, k)}</button>`).join('')}</div>
    <div class="case-sheet-text"><div class="case-sheet-claim"><div class="case-said"><span class="case-avatar" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20a7 7 0 0 1 14 0"/></svg></span><div class="case-bubble"><p class="gallery-detail-label">${esc(t('cases.seller_said', 'Pardavėjas sakė'))}</p><blockquote class="case-quote"><p>${esc(c.seller)}</p></blockquote></div></div>${c.odo ? `<div class="odo-card"><div>${c.odo.shown ? `<span><small>${esc(t('cases.shown', 'Prietaisų skydelyje'))}</small><span data-was></span></span>` : ''}<span><small>${esc(c.odo.shown ? t('cases.actual', 'Tikroji rida') : t('cases.actual_units', 'Tikroji rida valdymo blokuose'))}</small><span data-is></span></span></div></div>` : ''}</div>
    <div class="case-sheet-finding"><div class="case-note"><p class="gallery-detail-label">${esc(t('cases.we_found', 'Ką radome'))}</p><h3>${esc(nb(c.headline))}</h3><p class="case-found">${esc(nb(c.found))}</p></div>${verdict(c.yes, c.verdict)}</div></div></div>
    <footer>${set.length > 1 ? `<button type="button" data-go="-1">${icon('<path d="m15 5-7 7 7 7"/>', 18)}${esc(t('cases.previous', 'Ankstesnis'))}</button><p>${esc(t('cases.position', '{i} iš {n}', { i: i + 1, n: set.length }))}</p><button type="button" data-go="1">${esc(t('cases.next', 'Kitas'))}${icon('<path d="m9 5 7 7-7 7"/>', 18)}</button>` : `<a class="case-sheet-all" href="/galerija/">${esc(t('cases.all', 'Visos patikros'))}${icon('<path d="m9 5 7 7-7 7"/>', 18)}</a>`}</footer>`;
    cutPhotos(sh);
    $$('.case-sheet-photos button', sh).forEach(whole);
    if (c.odo) dials(sh, c, go => setTimeout(go, 350));
    $('.case-sheet-close', sh).onclick = () => shut();
    $$('[data-go]', sh).forEach(b => (b.onclick = () => turn(+b.dataset.go)));
    const all = $('.case-sheet-all', sh);
    if (all)
      all.onclick = () => {
        pushed = false;
        shut(false);
      };
    const pics = $('.case-sheet-photos', sh),
      dot = $('.case-sheet-count', sh);
    pics.onscroll = () => {
      dot.textContent = Math.round((pics.scrollLeft / (pics.scrollWidth - pics.clientWidth || 1)) * 3) + 1 + ' / 4';
    };
    pics.onclick = e => {
      const b = e.target.closest('button'),
        big = $('.is-front', pics);
      if (phone() || !b || b === big) return;
      const A = rect(b),
        B = rect(big),
        next = b.nextSibling;
      pics.insertBefore(b, big);
      next ? pics.insertBefore(big, next) : pics.append(big);
      b.classList.add('is-front');
      big.classList.remove('is-front');
      whole(b);
      whole(big);
      if (!calm)
        for (const [el, from] of [
          [b, A],
          [big, B]
        ]) {
          const to = rect(el);
          el.animate(
            [
              {
                transform: `translate(${from.x - to.x}px,${from.y - to.y}px) scale(${from.w / to.w},${from.h / to.h})`,
                transformOrigin: '0 0',
                zIndex: 2
              },
              { transform: 'none', transformOrigin: '0 0', zIndex: 2 }
            ],
            { duration: 420, easing: 'cubic-bezier(.16,.84,.24,1)' }
          );
        }
    };
    if (dir && !calm)
      $('.case-sheet-body', sh).animate(
        [
          { opacity: 0, transform: `translateX(${dir * 36}px)` },
          { opacity: 1, transform: 'none' }
        ],
        { duration: 320, easing: 'cubic-bezier(.16,.84,.24,1)' }
      );
  }
  const mark = c => (o.hash ? '#atvejis-' + c.id : location.href.split('#')[0] + location.hash);
  /* set: cases to leaf through; from: the photo that was touched and part: which photo it is; hash: give the case its own address */
  function open(c, opts = {}) {
    o = opts;
    fill(c);
    pushed = false;
    if (opts.push !== false)
      try {
        history.pushState({ sheet: 1 }, '', mark(c));
        pushed = true;
      } catch {}
    fade.set(calm ? 1 : 0);
    document.documentElement.style.setProperty('--scrollbar', innerWidth - document.documentElement.clientWidth + 'px');
    box.classList.add('is-open');
    document.body.classList.add('case-open');
    sh.style.transform = 'none';
    const big = $('.is-front', sh),
      to = rect(big);
    $('#ct', sh).focus({ preventScroll: true });
    if (calm) return;
    fade.set(0);
    fade.go(1);
    const src = o.from && o.from(c);
    if (inView(src)) {
      big.style.visibility = src.style.visibility = 'hidden';
      flight(rect(src), to, c, o.part || 0, () => {
        big.style.visibility = src.style.visibility = '';
      });
    }
  }
  function shut(back = true) {
    if (!now) return;
    const c = now,
      src = o.from && o.from(c),
      home = o.home && o.home(c);
    now = null;
    if (back) {
      if (pushed) {
        try {
          history.back();
        } catch {}
      } else if (o.hash)
        try {
          history.replaceState({}, '', location.pathname + location.search);
        } catch {}
    }
    pushed = false;
    const end = () => {
      box.classList.remove('is-open');
      document.body.classList.remove('case-open');
      sh.innerHTML = '';
      dispatchEvent(new Event('checkauto:caseclosed'));
      const h = home || (src && src.closest('button,a'));
      if (h && h.isConnected) h.focus({ preventScroll: true });
    };
    if (calm) return end();
    const pic = $(`.case-sheet-photos [data-p="${o.part || 0}"]`, sh),
      r = rect(pic),
      seen = r.x > -40 && r.x < innerWidth - 60 && r.y > 0;
    if (inView(src) && seen) {
      pic.style.visibility = src.style.visibility = 'hidden';
      flight(r, rect(src), c, o.part || 0, () => {
        src.style.visibility = '';
      });
    }
    fade.go(0, 260);
    const on = fade.on;
    fade.on = v => {
      on(v);
      if (v === 0) {
        fade.on = on;
        end();
      }
    };
  }
  function turn(k) {
    if (!now || !o.set || o.set.length < 2) return;
    const n = o.set[(o.set.indexOf(now) + k + o.set.length) % o.set.length];
    o.part = 0;
    fill(n, k);
    if (o.hash)
      try {
        history.replaceState({ sheet: 1 }, '', mark(n));
      } catch {}
    $('#ct', sh).focus({ preventScroll: true });
  }
  bg.onclick = () => shut();
  /* The keyboard belongs to the open window, wherever the focus was left (for example on the cookie notice). */
  document.addEventListener('keydown', e => {
    if (!now || (e.target.closest && e.target.closest('.cookie-banner'))) return;
    if (e.key === 'Escape') shut();
    else if (e.key === 'ArrowRight') turn(1);
    else if (e.key === 'ArrowLeft') turn(-1);
    else if (e.key === 'Tab') {
      const q = $$('button,a', sh).filter(b => b.offsetParent),
        i = q.indexOf(document.activeElement);
      if (e.shiftKey ? i <= 0 : i === q.length - 1 || !sh.contains(document.activeElement)) {
        e.preventDefault();
        q[e.shiftKey ? q.length - 1 : 0].focus();
      }
    }
  });
  /* On a phone the sheet can be pulled down by its top. */
  let g = null;
  box.addEventListener('pointerdown', e => {
    if (phone() && e.target.closest('.case-sheet header')) g = { y: e.clientY, d: 0 };
  });
  box.addEventListener('pointermove', e => {
    if (!g) return;
    g.d = Math.max(0, e.clientY - g.y);
    sh.style.transform = `translateY(${g.d}px)`;
    bg.style.opacity = 1 - clamp(g.d / 700);
  });
  const drop = () => {
    if (!g) return;
    const d = g.d;
    g = null;
    fade.x = 1 - d / sh.offsetHeight;
    if (d > 110) shut();
    else fade.go(1);
  };
  box.addEventListener('pointerup', drop);
  box.addEventListener('pointercancel', drop);
  addEventListener('popstate', () => {
    if (now && !(history.state && history.state.sheet) && !/^#atvejis/.test(location.hash)) {
      pushed = false;
      shut(false);
    }
  });
  return {
    open,
    shut,
    turn,
    dials,
    get now() {
      return now;
    }
  };
})();
