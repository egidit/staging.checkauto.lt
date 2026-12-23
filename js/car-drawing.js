/* Turns the car's lines (js/car-lines.js) into the two small pictures the scene in js/car-scene.js reads. They are drawn at the size the
   screen needs, so every line stays sharp at any zoom.
   ink    red: the body's lines and their glow, green: finer lines, blue: the lines between panels
   paint  red: painted metal (the repaired door is brighter), green: the net over the whole car, stronger and finer lines, blue: the readings, white inside a blue edge */
window.checkautoCarDrawing = (function () {
  const L = window.checkautoCarLines,
    W = 1200,
    H = 726;
  const path = (a, from = 0, close = false) => {
    const p = new Path2D();
    for (let i = from; i < a.length; i += 2) p[i === from ? 'moveTo' : 'lineTo'](a[i], a[i + 1]);
    if (close) p.closePath();
    return p;
  };
  const sheet = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { alpha: false });
    g.setTransform(w / W, 0, 0, h / H, 0, 0);
    g.lineCap = g.lineJoin = 'round';
    return [c, g];
  };
  const sil = path(L.sil, 0, true),
    main = L.main.map(a => path(a, 1, !!a[0])),
    minor = L.minor.map(a => path(a, 1, !!a[0])),
    holes = L.holes.map(a => [a[0], path(a, 1, true)]),
    panels = L.panels.map(p => [p[0], path(p[1], 0, true)]),
    door = path(L.door, 0, true);

  function ink(k) {
    const [c, g] = sheet(Math.round(W * k), Math.round(H * k)),
      all = (list, color, width) => {
        g.strokeStyle = color;
        g.lineWidth = width;
        for (const p of list) g.stroke(p);
      };
    g.globalCompositeOperation = 'lighter';
    g.save();
    g.clip(sil);
    all([sil], 'rgb(26,0,0)', 16);
    all([sil], 'rgb(26,0,0)', 7);
    g.restore();
    all([sil, ...main], 'rgb(30,0,0)', 4.6);
    g.globalCompositeOperation = 'lighten';
    all(minor, 'rgb(0,255,0)', 0.62);
    all(main, 'rgb(255,0,0)', 1.05);
    all([sil], 'rgb(255,0,0)', 1.7);
    g.globalCompositeOperation = 'lighter';
    all([sil], 'rgb(0,0,255)', 1.5);
    all(
      L.seams.map(i => main[i]),
      'rgb(0,0,255)',
      1
    );
    return c;
  }
  /* zoom: how large the car is on screen. Close up every point has its reading, on a phone one for each panel. */
  function paint(k, zoom, comma) {
    const [c, g] = sheet(Math.round(W * k), Math.round(H * k)),
      v = n => `rgb(${Math.round(n * 255)},0,0)`;
    g.fillStyle = v(0.7);
    g.fillRect(0, 0, W, H);
    g.fillStyle = v(1);
    g.fill(door);
    g.fillStyle = '#000';
    for (const [, h] of holes) g.fill(h);
    /* the black trim around an opening gives the exact edge, so the paint may run into it */
    g.strokeStyle = v(0.7);
    g.lineWidth = 3;
    for (const [trim, h] of holes) if (trim) g.stroke(h);
    g.fillStyle = '#000';
    for (const [trim, h] of holes) if (!trim) g.fill(h);
    g.fillStyle = v(0.7);
    for (const a of L.caps) g.fill(path(a, 0, true));
    /* the finest lines need room: on a phone only the stronger ones are drawn */
    const roomy = zoom > 0.85,
      thin = 1 / k;
    g.save();
    g.clip(sil);
    g.globalCompositeOperation = 'lighten';
    for (const [level, value, width] of roomy
      ? [
          [2, 128, 0.34],
          [1, 176, 0.42],
          [0, 255, 0.62]
        ]
      : [
          [1, 120, 0.6],
          [0, 235, 0.85]
        ]) {
      g.strokeStyle = `rgb(0,${value},0)`;
      g.lineWidth = Math.max(width, thin);
      const p = new Path2D();
      for (const a of L.net) if (a[0] % 3 === level) p.addPath(path(a, 1));
      g.stroke(p);
    }
    if (roomy) {
      g.fillStyle = 'rgb(0,255,0)';
      for (const [x, y] of L.cross) {
        g.beginPath();
        g.arc(x, y, 0.95, 0, 7);
        g.fill();
      }
    }
    g.restore();
    /* each figure lies on the metal: x runs along the car, y up the panel */
    const size = Math.min(19, Math.max(9.6, 11.5 / zoom)),
      m = k;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let [level, text, x, y, ax, ay, bx, by] of L.reads) {
      if (level > 1 && !roomy) continue;
      /* on a roof seen from the side the figures would close up, so they stand up a little */
      const la = Math.hypot(ax, ay);
      ax /= la;
      ay /= la;
      const lb = Math.hypot(bx, by);
      bx /= lb;
      by /= lb;
      const lean = ax * bx + ay * by,
        side = Math.sign(ay * bx - ax * by),
        most = 0.55;
      if (Math.abs(lean) > most) {
        const q = Math.sign(lean) * most,
          e = Math.sqrt(1 - q * q);
        bx = ax * q + ay * side * e;
        by = ay * q - ax * side * e;
      }
      g.setTransform(ax * m, ay * m, -bx * m * 0.94, -by * m * 0.94, x * m, y * m);
      const w = size * 2.75,
        h = size * 1.5;
      g.globalCompositeOperation = 'source-over';
      g.beginPath();
      g.roundRect ? g.roundRect(-w / 2, -h / 2, w, h, h / 2) : g.rect(-w / 2, -h / 2, w, h);
      g.fillStyle = 'rgb(178,0,255)';
      g.fill();
      g.lineWidth = 1.1;
      g.strokeStyle = 'rgb(178,0,128)';
      g.stroke();
      g.font = `600 ${size}px Inter,sans-serif`;
      g.fillStyle = 'rgb(178,0,128)';
      g.fillText(comma === ',' ? text : text.replace(',', comma), 0, size * 0.06);
    }
    return c;
  }
  /* The repaired door cut open, to scale: 270 units are one millimetre, the lens shows 226. A dent in the metal, filler in it, paint on top. */
  function layers(k, zoom, words) {
    const n = Math.min(1500, Math.round(226 * k)),
      c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d', { alpha: false }),
      u = n / 226,
      roomy = zoom > 0.85;
    g.setTransform(u, 0, 0, u, n / 2, n / 2);
    g.lineCap = g.lineJoin = 'round';
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
      X = [];
    for (let x = -116; x <= 116; x += 1.5) X.push(x);
    const top = -48,
      dent = x => 78 * Math.exp(-(((x - 3) / (x < 3 ? 54 : 60)) ** 2)),
      grain = X.map(() => (rnd() - 0.5) * 1.5),
      flat = d => () => top + d,
      metal = (x, i) => top + 30 + dent(x) + grain[i] * Math.min(1, dent(x) / 14),
      under = x => top + 30 + 38 + dent(x) * 0.97;
    const line = f => {
        const p = new Path2D();
        X.forEach((x, i) => p[i ? 'lineTo' : 'moveTo'](x, f(x, i)));
        return p;
      },
      band = (f, h) => {
        const p = new Path2D();
        X.forEach((x, i) => p[i ? 'lineTo' : 'moveTo'](x, f(x, i)));
        for (let i = X.length - 1; i >= 0; i--) p.lineTo(X[i], h(X[i], i));
        p.closePath();
        return p;
      };
    const inside = (p, draw) => {
        g.save();
        g.clip(p);
        draw();
        g.restore();
      },
      stroke = (p, color, w) => {
        g.strokeStyle = color;
        g.lineWidth = w;
        g.stroke(p);
      },
      INK = '#0a5fc4';
    g.fillStyle = '#fff';
    g.fillRect(-113, -113, 226, 226);
    /* the painted surface, running away from the cut, with the same net as on the car */
    let q = g.createLinearGradient(0, -113, 0, top);
    q.addColorStop(0, '#fbfdff');
    q.addColorStop(1, '#cfdef2');
    g.fillStyle = q;
    g.fillRect(-113, -113, 226, 113 + top);
    q = g.createLinearGradient(-60, -113, 10, top);
    q.addColorStop(0.35, 'rgb(255 255 255/0)');
    q.addColorStop(0.5, 'rgb(255 255 255/.75)');
    q.addColorStop(0.66, 'rgb(255 255 255/0)');
    g.fillStyle = q;
    g.fillRect(-113, -113, 226, 113 + top);
    for (let i = -20; i < 21; i++) {
      g.beginPath();
      g.moveTo(i * 11, top);
      g.lineTo(i * 11 * 0.62 + 34, -116);
      g.globalAlpha = i % 4 ? 0.28 : 0.62;
      stroke2(i % 4 ? 0.5 : 0.75);
    }
    for (let i = 1; i < 9; i++) {
      const y = top - 68 * (1 - Math.pow(0.84, i)) * 1.32;
      g.beginPath();
      g.moveTo(-116, y);
      g.lineTo(116, y);
      g.globalAlpha = i % 4 ? 0.28 : 0.62;
      stroke2(i % 4 ? 0.5 : 0.75);
    }
    g.globalAlpha = 1;
    function stroke2(w) {
      g.strokeStyle = '#0071e3';
      g.lineWidth = w;
      g.stroke();
    }
    /* metal */
    const sheetM = band(metal, under);
    q = g.createLinearGradient(-90, -40, 60, 90);
    q.addColorStop(0, '#dfe9f6');
    q.addColorStop(0.5, '#c3d3e8');
    q.addColorStop(1, '#dbe6f4');
    g.fillStyle = q;
    g.fill(sheetM);
    inside(sheetM, () => {
      g.globalAlpha = 0.55;
      for (let x = -240; x < 240; x += 6) {
        g.beginPath();
        g.moveTo(x, 116);
        g.lineTo(x + 232, -116);
        stroke2(0.55);
      }
      g.globalAlpha = 1;
    });
    /* filler: coarse, with grains and small bubbles */
    const pocket = band(flat(30), (x, i) => Math.max(top + 30, metal(x, i)));
    q = g.createLinearGradient(0, top + 30, 0, 62);
    q.addColorStop(0, '#ffd89a');
    q.addColorStop(1, '#f6a94a');
    g.fillStyle = q;
    g.fill(pocket);
    inside(pocket, () => {
      for (let i = 0; i < 1500; i++) {
        const x = rnd() * 220 - 110,
          y = top + 30 + rnd() * 80,
          z = rnd();
        g.fillStyle = z < 0.55 ? 'rgb(146 78 8/.34)' : z < 0.8 ? 'rgb(255 244 222/.8)' : 'rgb(146 78 8/.62)';
        g.beginPath();
        g.ellipse(x, y, 0.25 + rnd() * 0.75, 0.2 + rnd() * 0.5, rnd() * 3, 0, 7);
        g.fill();
      }
      for (let i = 0; i < 26; i++) {
        const x = rnd() * 150 - 75,
          y = top + 35 + rnd() * 66,
          a = 0.9 + rnd() * 1.5;
        g.beginPath();
        g.ellipse(x, y, a, a * 0.8, rnd() * 3, 0, 7);
        g.fillStyle = '#fff3dc';
        g.fill();
        stroke(new Path2D(), INK, 0);
        g.strokeStyle = 'rgb(146 78 8/.75)';
        g.lineWidth = 0.4;
        g.stroke();
      }
    });
    /* primer, colour with its metal flakes, clear lacquer */
    const primer = band(flat(17), flat(30)),
      color = band(flat(10.5), flat(17)),
      clear = band(flat(0), flat(10.5));
    g.fillStyle = '#93abcc';
    g.fill(primer);
    inside(primer, () => {
      for (let i = 0; i < 700; i++) {
        g.fillStyle = rnd() < 0.5 ? 'rgb(255 255 255/.35)' : 'rgb(16 48 96/.28)';
        g.beginPath();
        g.arc(rnd() * 226 - 113, top + 17 + rnd() * 13, 0.2 + rnd() * 0.4, 0, 7);
        g.fill();
      }
    });
    g.fillStyle = '#3f6296';
    g.fill(color);
    inside(color, () => {
      for (let i = 0; i < 420; i++) {
        g.fillStyle = rnd() < 0.7 ? 'rgb(226 238 255/.85)' : 'rgb(120 190 255/.9)';
        g.save();
        g.translate(rnd() * 226 - 113, top + 10.5 + rnd() * 6.5);
        g.rotate((rnd() - 0.5) * 0.7);
        g.fillRect(-1.1, -0.16, 1 + rnd() * 1.6, 0.32);
        g.restore();
      }
    });
    q = g.createLinearGradient(0, top, 0, top + 10.5);
    q.addColorStop(0, '#f7fbff');
    q.addColorStop(1, '#c9e0fb');
    g.fillStyle = q;
    g.fill(clear);
    for (const [f, w] of [
      [flat(10.5), 0.7],
      [flat(17), 0.7],
      [flat(30), 0.9]
    ])
      stroke(line(f), INK, w);
    inside(band(flat(29), flat(130)), () => {
      stroke(line(metal), INK, 1.5);
    });
    stroke(line(under), INK, 1.5);
    stroke(line(flat(0)), INK, 1.7);
    /* words, and the measured thickness from the surface down to the metal */
    const word = (t, x, y, size, color, skew = 0, turn = 0) => {
      g.save();
      g.transform(1, 0, skew, 1, x, y);
      g.rotate(turn);
      g.font = `600 ${size}px Inter,sans-serif`;
      g.textBaseline = 'middle';
      g.textAlign = 'center';
      g.strokeStyle = 'rgb(255 255 255/.55)';
      g.lineWidth = size * 0.16;
      if (color !== '#5a2f02') g.strokeText(t, 0, 0);
      g.fillStyle = color;
      g.fillText(t, 0, 0);
      g.restore();
    };
    if (roomy) {
      const y1 =
          metal(
            3,
            X.findIndex(x => x > 2.5)
          ) - 0.8,
        red = '#d32a1e';
      g.fillStyle = red;
      stroke(new Path2D(`M3 -116V${y1 - 2}`), '#fff', 3.4);
      stroke(new Path2D(`M3 -116V${top}`), red, 1.1);
      stroke(new Path2D(`M3 ${top + 3}V${y1 - 3}`), red, 1.7);
      for (const [y, d] of [
        [top + 0.4, 1],
        [y1, -1]
      ]) {
        const p = new Path2D(`M3 ${y}l-3.2 ${6.2 * d}h6.4z`);
        stroke(p, '#fff', 1);
        g.fill(p);
      }
      word(words.filler, 41, top + 45, 13, '#5a2f02');
      word(words.metal, -55, top + 77, 12, '#123f7c', 0, 0.7);
      word(words.paint, -38, top - 15, 13, '#123f7c', -0.3);
    } else word(words.filler, 3, top + 50, 24, '#5a2f02');
    return c;
  }
  const spot = name => {
    const n = L.nodes.find(n => n[0] === name);
    return [n[1], n[2]];
  };
  return { ink, paint, layers, spot };
})();
