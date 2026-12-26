// Turns the car's lines (js/car-lines.js) into the pictures that js/car-scene.js reads. They are drawn at the size the
// screen needs, so every line stays sharp at any zoom.
//   ink     red: the body's lines and their glow, green: finer lines, blue: the lines between panels
//   paint   red: painted metal (the repaired door is brighter), green: the measuring net, blue: the readings
//   layers  the repaired door cut open, shown in the lens
window.checkautoCarDrawing = (function () {
  const LINES = window.checkautoCarLines;
  const WIDTH = 1200;
  const HEIGHT = 726;
  const toPath = (points, start = 0, isClosed = false) => {
    const path = new Path2D();
    for (let i = start; i < points.length; i += 2) path[i === start ? 'moveTo' : 'lineTo'](points[i], points[i + 1]);
    if (isClosed) path.closePath();
    return path;
  };
  const createSheet = (w, h) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.setTransform(w / WIDTH, 0, 0, h / HEIGHT, 0, 0);
    ctx.lineCap = ctx.lineJoin = 'round';
    return [canvas, ctx];
  };
  const silhouette = toPath(LINES.sil, 0, true);
  const mainLines = LINES.main.map(line => toPath(line, 1, !!line[0]));
  const minorLines = LINES.minor.map(line => toPath(line, 1, !!line[0]));
  const holes = LINES.holes.map(hole => [hole[0], toPath(hole, 1, true)]);
  const door = toPath(LINES.door, 0, true);

  function ink(scale) {
    const [canvas, ctx] = createSheet(Math.round(WIDTH * scale), Math.round(HEIGHT * scale));
    const strokeAll = (paths, color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      for (const path of paths) ctx.stroke(path);
    };
    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.clip(silhouette);
    strokeAll([silhouette], 'rgb(26,0,0)', 16);
    strokeAll([silhouette], 'rgb(26,0,0)', 7);
    ctx.restore();
    strokeAll([silhouette, ...mainLines], 'rgb(30,0,0)', 4.6);
    ctx.globalCompositeOperation = 'lighten';
    strokeAll(minorLines, 'rgb(0,255,0)', 0.62);
    strokeAll(mainLines, 'rgb(255,0,0)', 1.05);
    strokeAll([silhouette], 'rgb(255,0,0)', 1.7);
    ctx.globalCompositeOperation = 'lighter';
    strokeAll([silhouette], 'rgb(0,0,255)', 1.5);
    strokeAll(
      LINES.seams.map(i => mainLines[i]),
      'rgb(0,0,255)',
      1
    );
    return canvas;
  }

  // zoom: how large the car is on screen. Close up every point has its reading, on a phone one for each panel.
  function paint(scale, zoom, comma) {
    const [canvas, ctx] = createSheet(Math.round(WIDTH * scale), Math.round(HEIGHT * scale));
    const redShade = value => `rgb(${Math.round(value * 255)},0,0)`;
    ctx.fillStyle = redShade(0.7);
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = redShade(1);
    ctx.fill(door);
    ctx.fillStyle = '#000';
    for (const [, hole] of holes) ctx.fill(hole);
    // The black trim around an opening gives the exact edge, so the paint may run into it.
    ctx.strokeStyle = redShade(0.7);
    ctx.lineWidth = 3;
    for (const [hasTrim, hole] of holes) if (hasTrim) ctx.stroke(hole);
    ctx.fillStyle = '#000';
    for (const [hasTrim, hole] of holes) if (!hasTrim) ctx.fill(hole);
    ctx.fillStyle = redShade(0.7);
    for (const cap of LINES.caps) ctx.fill(toPath(cap, 0, true));
    // The finest lines need room: on a phone only the stronger ones are drawn.
    const isRoomy = zoom > 0.85;
    const minLineWidth = 1 / scale;
    ctx.save();
    ctx.clip(silhouette);
    ctx.globalCompositeOperation = 'lighten';
    for (const [level, value, width] of isRoomy
      ? [
          [2, 128, 0.34],
          [1, 176, 0.42],
          [0, 255, 0.62]
        ]
      : [
          [1, 120, 0.6],
          [0, 235, 0.85]
        ]) {
      ctx.strokeStyle = `rgb(0,${value},0)`;
      ctx.lineWidth = Math.max(width, minLineWidth);
      const netPath = new Path2D();
      for (const line of LINES.net) if (line[0] % 3 === level) netPath.addPath(toPath(line, 1));
      ctx.stroke(netPath);
    }
    if (isRoomy) {
      ctx.fillStyle = 'rgb(0,255,0)';
      for (const [x, y] of LINES.cross) {
        ctx.beginPath();
        ctx.arc(x, y, 0.95, 0, 7);
        ctx.fill();
      }
    }
    ctx.restore();
    // Each figure lies on the metal: x runs along the car, y up the panel.
    const fontSize = Math.min(19, Math.max(9.6, 11.5 / zoom));
    const pixelsPerUnit = scale;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let [level, text, x, y, alongX, alongY, upX, upY] of LINES.reads) {
      if (level > 1 && !isRoomy) continue;
      // On a roof seen from the side the figures would close up, so they stand up a little.
      const alongLength = Math.hypot(alongX, alongY);
      alongX /= alongLength;
      alongY /= alongLength;
      const upLength = Math.hypot(upX, upY);
      upX /= upLength;
      upY /= upLength;
      const lean = alongX * upX + alongY * upY;
      const side = Math.sign(alongY * upX - alongX * upY);
      const maxLean = 0.55;
      if (Math.abs(lean) > maxLean) {
        const limitedLean = Math.sign(lean) * maxLean;
        const upright = Math.sqrt(1 - limitedLean * limitedLean);
        upX = alongX * limitedLean + alongY * side * upright;
        upY = alongY * limitedLean - alongX * side * upright;
      }
      ctx.setTransform(
        alongX * pixelsPerUnit,
        alongY * pixelsPerUnit,
        -upX * pixelsPerUnit * 0.94,
        -upY * pixelsPerUnit * 0.94,
        x * pixelsPerUnit,
        y * pixelsPerUnit
      );
      const w = fontSize * 2.75;
      const h = fontSize * 1.5;
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-w / 2, -h / 2, w, h, h / 2) : ctx.rect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = 'rgb(178,0,255)';
      ctx.fill();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = 'rgb(178,0,128)';
      ctx.stroke();
      ctx.font = `600 ${fontSize}px Inter,sans-serif`;
      ctx.fillStyle = 'rgb(178,0,128)';
      ctx.fillText(comma === ',' ? text : text.replace(',', comma), 0, fontSize * 0.06);
    }
    return canvas;
  }

  // The repaired door cut open, to scale: 270 units are one millimetre, the lens shows 226. A dent in the metal, filler
  // in it, paint on top.
  function layers(scale, zoom, words) {
    const canvasSize = Math.min(1500, Math.round(226 * scale));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = canvasSize;
    const ctx = canvas.getContext('2d', { alpha: false });
    const pixelsPerUnit = canvasSize / 226;
    const isRoomy = zoom > 0.85;
    ctx.setTransform(pixelsPerUnit, 0, 0, pixelsPerUnit, canvasSize / 2, canvasSize / 2);
    ctx.lineCap = ctx.lineJoin = 'round';
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const columns = [];
    for (let x = -116; x <= 116; x += 1.5) columns.push(x);
    const surfaceY = -48;
    const dentDepth = x => 78 * Math.exp(-(((x - 3) / (x < 3 ? 54 : 60)) ** 2));
    const roughness = columns.map(() => (random() - 0.5) * 1.5);
    const levelAt = depth => () => surfaceY + depth;
    const metalTop = (x, i) => surfaceY + 30 + dentDepth(x) + roughness[i] * Math.min(1, dentDepth(x) / 14);
    const metalBottom = x => surfaceY + 30 + 38 + dentDepth(x) * 0.97;
    const curve = heightAt => {
      const path = new Path2D();
      columns.forEach((x, i) => path[i ? 'lineTo' : 'moveTo'](x, heightAt(x, i)));
      return path;
    };
    const bandBetween = (upperAt, lowerAt) => {
      const path = new Path2D();
      columns.forEach((x, i) => path[i ? 'lineTo' : 'moveTo'](x, upperAt(x, i)));
      for (let i = columns.length - 1; i >= 0; i--) path.lineTo(columns[i], lowerAt(columns[i], i));
      path.closePath();
      return path;
    };
    const drawInside = (path, draw) => {
      ctx.save();
      ctx.clip(path);
      draw();
      ctx.restore();
    };
    const strokePath = (path, color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke(path);
    };
    const OUTLINE_COLOR = '#0a5fc4';
    ctx.fillStyle = '#fff';
    ctx.fillRect(-113, -113, 226, 226);
    // The painted surface, running away from the cut, with the same net as on the car.
    let gradient = ctx.createLinearGradient(0, -113, 0, surfaceY);
    gradient.addColorStop(0, '#fbfdff');
    gradient.addColorStop(1, '#cfdef2');
    ctx.fillStyle = gradient;
    ctx.fillRect(-113, -113, 226, 113 + surfaceY);
    gradient = ctx.createLinearGradient(-60, -113, 10, surfaceY);
    gradient.addColorStop(0.35, 'rgb(255 255 255/0)');
    gradient.addColorStop(0.5, 'rgb(255 255 255/.75)');
    gradient.addColorStop(0.66, 'rgb(255 255 255/0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(-113, -113, 226, 113 + surfaceY);
    for (let i = -20; i < 21; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 11, surfaceY);
      ctx.lineTo(i * 11 * 0.62 + 34, -116);
      ctx.globalAlpha = i % 4 ? 0.28 : 0.62;
      strokeNet(i % 4 ? 0.5 : 0.75);
    }
    for (let i = 1; i < 9; i++) {
      const y = surfaceY - 68 * (1 - 0.84 ** i) * 1.32;
      ctx.beginPath();
      ctx.moveTo(-116, y);
      ctx.lineTo(116, y);
      ctx.globalAlpha = i % 4 ? 0.28 : 0.62;
      strokeNet(i % 4 ? 0.5 : 0.75);
    }
    ctx.globalAlpha = 1;
    function strokeNet(width) {
      ctx.strokeStyle = '#0071e3';
      ctx.lineWidth = width;
      ctx.stroke();
    }
    // Metal
    const metalBand = bandBetween(metalTop, metalBottom);
    gradient = ctx.createLinearGradient(-90, -40, 60, 90);
    gradient.addColorStop(0, '#dfe9f6');
    gradient.addColorStop(0.5, '#c3d3e8');
    gradient.addColorStop(1, '#dbe6f4');
    ctx.fillStyle = gradient;
    ctx.fill(metalBand);
    drawInside(metalBand, () => {
      ctx.globalAlpha = 0.55;
      for (let x = -240; x < 240; x += 6) {
        ctx.beginPath();
        ctx.moveTo(x, 116);
        ctx.lineTo(x + 232, -116);
        strokeNet(0.55);
      }
      ctx.globalAlpha = 1;
    });
    // Filler: coarse, with grains and small bubbles
    const fillerBand = bandBetween(levelAt(30), (x, i) => Math.max(surfaceY + 30, metalTop(x, i)));
    gradient = ctx.createLinearGradient(0, surfaceY + 30, 0, 62);
    gradient.addColorStop(0, '#ffd89a');
    gradient.addColorStop(1, '#f6a94a');
    ctx.fillStyle = gradient;
    ctx.fill(fillerBand);
    drawInside(fillerBand, () => {
      for (let i = 0; i < 1500; i++) {
        const x = random() * 220 - 110;
        const y = surfaceY + 30 + random() * 80;
        const kind = random();
        ctx.fillStyle = kind < 0.55 ? 'rgb(146 78 8/.34)' : kind < 0.8 ? 'rgb(255 244 222/.8)' : 'rgb(146 78 8/.62)';
        ctx.beginPath();
        ctx.ellipse(x, y, 0.25 + random() * 0.75, 0.2 + random() * 0.5, random() * 3, 0, 7);
        ctx.fill();
      }
      for (let i = 0; i < 26; i++) {
        const x = random() * 150 - 75;
        const y = surfaceY + 35 + random() * 66;
        const radius = 0.9 + random() * 1.5;
        ctx.beginPath();
        ctx.ellipse(x, y, radius, radius * 0.8, random() * 3, 0, 7);
        ctx.fillStyle = '#fff3dc';
        ctx.fill();
        ctx.strokeStyle = 'rgb(146 78 8/.75)';
        ctx.lineWidth = 0.4;
        ctx.stroke();
      }
    });
    // Primer, colour with its metal flakes, clear lacquer
    const primerBand = bandBetween(levelAt(17), levelAt(30));
    const colorBand = bandBetween(levelAt(10.5), levelAt(17));
    const lacquerBand = bandBetween(levelAt(0), levelAt(10.5));
    ctx.fillStyle = '#93abcc';
    ctx.fill(primerBand);
    drawInside(primerBand, () => {
      for (let i = 0; i < 700; i++) {
        ctx.fillStyle = random() < 0.5 ? 'rgb(255 255 255/.35)' : 'rgb(16 48 96/.28)';
        ctx.beginPath();
        ctx.arc(random() * 226 - 113, surfaceY + 17 + random() * 13, 0.2 + random() * 0.4, 0, 7);
        ctx.fill();
      }
    });
    ctx.fillStyle = '#3f6296';
    ctx.fill(colorBand);
    drawInside(colorBand, () => {
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = random() < 0.7 ? 'rgb(226 238 255/.85)' : 'rgb(120 190 255/.9)';
        ctx.save();
        ctx.translate(random() * 226 - 113, surfaceY + 10.5 + random() * 6.5);
        ctx.rotate((random() - 0.5) * 0.7);
        ctx.fillRect(-1.1, -0.16, 1 + random() * 1.6, 0.32);
        ctx.restore();
      }
    });
    gradient = ctx.createLinearGradient(0, surfaceY, 0, surfaceY + 10.5);
    gradient.addColorStop(0, '#f7fbff');
    gradient.addColorStop(1, '#c9e0fb');
    ctx.fillStyle = gradient;
    ctx.fill(lacquerBand);
    for (const [levelLine, width] of [
      [levelAt(10.5), 0.7],
      [levelAt(17), 0.7],
      [levelAt(30), 0.9]
    ])
      strokePath(curve(levelLine), OUTLINE_COLOR, width);
    drawInside(bandBetween(levelAt(29), levelAt(130)), () => {
      strokePath(curve(metalTop), OUTLINE_COLOR, 1.5);
    });
    strokePath(curve(metalBottom), OUTLINE_COLOR, 1.5);
    strokePath(curve(levelAt(0)), OUTLINE_COLOR, 1.7);
    // Words, and the measured thickness from the surface down to the metal
    const drawWord = (text, x, y, fontSize, color, skew = 0, angle = 0) => {
      ctx.save();
      ctx.transform(1, 0, skew, 1, x, y);
      ctx.rotate(angle);
      ctx.font = `600 ${fontSize}px Inter,sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgb(255 255 255/.55)';
      ctx.lineWidth = fontSize * 0.16;
      if (color !== '#5a2f02') ctx.strokeText(text, 0, 0);
      ctx.fillStyle = color;
      ctx.fillText(text, 0, 0);
      ctx.restore();
    };
    if (isRoomy) {
      const metalY =
        metalTop(
          3,
          columns.findIndex(x => x > 2.5)
        ) - 0.8;
      const red = '#d32a1e';
      ctx.fillStyle = red;
      strokePath(new Path2D(`M3 -116V${metalY - 2}`), '#fff', 3.4);
      strokePath(new Path2D(`M3 -116V${surfaceY}`), red, 1.1);
      strokePath(new Path2D(`M3 ${surfaceY + 3}V${metalY - 3}`), red, 1.7);
      for (const [tipY, direction] of [
        [surfaceY + 0.4, 1],
        [metalY, -1]
      ]) {
        const arrow = new Path2D(`M3 ${tipY}l-3.2 ${6.2 * direction}h6.4z`);
        strokePath(arrow, '#fff', 1);
        ctx.fill(arrow);
      }
      drawWord(words.filler, 41, surfaceY + 45, 13, '#5a2f02');
      drawWord(words.metal, -55, surfaceY + 77, 12, '#123f7c', 0, 0.7);
      drawWord(words.paint, -38, surfaceY - 15, 13, '#123f7c', -0.3);
    } else drawWord(words.filler, 3, surfaceY + 50, 24, '#5a2f02');
    return canvas;
  }

  const spotPosition = name => {
    const node = LINES.nodes.find(candidate => candidate[0] === name);
    return [node[1], node[2]];
  };
  return { ink, paint, layers, spotPosition };
})();
