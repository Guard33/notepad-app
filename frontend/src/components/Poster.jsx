import { memo, useId, useMemo } from "react";

// Generative posters. A product stores only { style, seed, palette }; this
// component turns that recipe into SVG. The same seed always draws the same
// poster, so the catalog needs no image files at all.
//
// Geometry: A-series paper (1 : √2). Artwork sits inside a white border
// with a small gallery-style caption underneath.
const W = 100;
const H = 141.4;
const ART = { x: 7, y: 7, w: 86, h: 112 };

function rng(seed) {
  // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n) => Math.round(n * 100) / 100;

function waves({ palette }, rand) {
  const [bg, ...inks] = palette;
  const layers = 8;
  const shapes = [<rect key="bg" x={ART.x} y={ART.y} width={ART.w} height={ART.h} fill={bg} />];
  for (let i = 0; i < layers; i++) {
    const base = ART.y + ART.h * (0.22 + (i / layers) * 0.78);
    const amp = 2 + rand() * 4;
    const freq = 0.05 + rand() * 0.09;
    const phase = rand() * Math.PI * 2;
    const amp2 = rand() * 1.6;
    const freq2 = 0.2 + rand() * 0.2;
    let d = `M${ART.x} ${ART.y + ART.h}`;
    for (let x = 0; x <= ART.w; x += 1.5) {
      const y = base + amp * Math.sin(freq * x + phase) + amp2 * Math.sin(freq2 * x + phase * 2);
      d += ` L${f(ART.x + x)} ${f(y)}`;
    }
    d += ` L${ART.x + ART.w} ${ART.y + ART.h} Z`;
    shapes.push(<path key={i} d={d} fill={inks[i % inks.length]} />);
  }
  return shapes;
}

function bauhaus({ palette }, rand) {
  const [bg, ...inks] = palette;
  const cols = 4;
  const size = ART.w / cols;
  const rows = Math.floor(ART.h / size);
  const offsetY = ART.y + (ART.h - rows * size) / 2;
  const pick = (not) => {
    const options = inks.filter((c) => c !== not);
    return options[Math.floor(rand() * options.length)];
  };
  const shapes = [<rect key="bg" x={ART.x} y={ART.y} width={ART.w} height={ART.h} fill={bg} />];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = ART.x + c * size;
      const y = offsetY + r * size;
      const cellBg = rand() < 0.45 ? bg : pick();
      const ink = pick(cellBg);
      const k = `${r}-${c}`;
      shapes.push(<rect key={`b${k}`} x={f(x)} y={f(y)} width={f(size)} height={f(size)} fill={cellBg} />);
      const kind = Math.floor(rand() * 6);
      const s = size;
      if (kind === 0) {
        // quarter circle from a random corner
        const cx = rand() < 0.5 ? x : x + s;
        const cy = rand() < 0.5 ? y : y + s;
        shapes.push(
          <path key={k} d={`M${f(cx)} ${f(cy)} L${f(cx === x ? x + s : x)} ${f(cy)} A${f(s)} ${f(s)} 0 0 ${(cx === x) === (cy === y) ? 1 : 0} ${f(cx)} ${f(cy === y ? y + s : y)} Z`} fill={ink} />
        );
      } else if (kind === 1) {
        shapes.push(<circle key={k} cx={f(x + s / 2)} cy={f(y + s / 2)} r={f(s * 0.36)} fill={ink} />);
      } else if (kind === 2) {
        // half circle on a random side
        const top = rand() < 0.5;
        shapes.push(<path key={k} d={`M${f(x)} ${f(top ? y : y + s)} A${f(s / 2)} ${f(s / 2)} 0 0 ${top ? 0 : 1} ${f(x + s)} ${f(top ? y : y + s)} Z`} fill={ink} />);
      } else if (kind === 3) {
        shapes.push(<path key={k} d={`M${f(x)} ${f(y + s)} L${f(x + s)} ${f(y + s)} L${f(x + s)} ${f(y)} Z`} fill={ink} />);
      } else if (kind === 4) {
        for (let i = 0; i < 4; i++) {
          shapes.push(<rect key={`${k}-${i}`} x={f(x)} y={f(y + (i * s) / 4 + s / 16)} width={f(s)} height={f(s / 8)} fill={ink} />);
        }
      } else {
        shapes.push(<rect key={k} x={f(x + s * 0.25)} y={f(y + s * 0.25)} width={f(s / 2)} height={f(s / 2)} fill={ink} />);
      }
    }
  }
  return shapes;
}

function sun({ palette }, rand, uid) {
  const [skyTop, skyBottom, sunColor, sea, land] = palette;
  const horizon = ART.y + ART.h * (0.58 + rand() * 0.08);
  const r = 15 + rand() * 7;
  const cx = ART.x + ART.w * (0.35 + rand() * 0.3);
  const cy = horizon - r * (0.25 + rand() * 0.35);
  const stripes = [];
  for (let i = 0; i < 5; i++) {
    const y = cy + r * (0.15 + i * 0.18);
    stripes.push(<rect key={i} x={cx - r} y={f(y)} width={2 * r} height={f(0.6 + i * 0.45)} fill="black" />);
  }
  let hills = `M${ART.x} ${f(horizon)}`;
  for (let x = 0; x <= ART.w; x += 4) hills += ` L${f(ART.x + x)} ${f(horizon - rand() * 5 - (x > ART.w * 0.6 ? 3 : 0))}`;
  hills += ` L${ART.x + ART.w} ${f(horizon)} Z`;
  const reflections = [];
  for (let i = 0; i < 7; i++) {
    const w = r * 1.6 * (1 - i / 8) * (0.7 + rand() * 0.3);
    reflections.push(<rect key={i} x={f(cx - w / 2)} y={f(horizon + 3 + i * 4)} width={f(w)} height="1.1" rx="0.55" fill={sunColor} opacity={f(0.85 - i * 0.1)} />);
  }
  return [
    <defs key="defs">
      <linearGradient id={`${uid}sky`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={skyTop} />
        <stop offset="1" stopColor={skyBottom} />
      </linearGradient>
      <mask id={`${uid}cuts`}>
        <rect x={ART.x} y={ART.y} width={ART.w} height={ART.h} fill="white" />
        {stripes}
      </mask>
    </defs>,
    <rect key="sky" x={ART.x} y={ART.y} width={ART.w} height={ART.h} fill={`url(#${uid}sky)`} />,
    <circle key="sun" cx={f(cx)} cy={f(cy)} r={f(r)} fill={sunColor} mask={`url(#${uid}cuts)`} />,
    <path key="hills" d={hills} fill={land} />,
    <rect key="sea" x={ART.x} y={f(horizon)} width={ART.w} height={f(ART.y + ART.h - horizon)} fill={sea} />,
    ...reflections,
  ];
}

function contours({ palette }, rand) {
  const [bg, ...inks] = palette;
  const accent = inks[inks.length - 1];
  const lines = inks.slice(0, -1);
  const shapes = [<rect key="bg" x={ART.x} y={ART.y} width={ART.w} height={ART.h} fill={bg} />];
  const peaks = 2 + Math.floor(rand() * 2);
  for (let p = 0; p < peaks; p++) {
    const cx = ART.x + ART.w * (0.15 + rand() * 0.7);
    const cy = ART.y + ART.h * (0.15 + rand() * 0.7);
    const ph1 = rand() * Math.PI * 2;
    const ph2 = rand() * Math.PI * 2;
    const rings = 9 + Math.floor(rand() * 5);
    const highlight = 2 + Math.floor(rand() * (rings - 3));
    for (let k = 1; k <= rings; k++) {
      const base = k * 3.4;
      let d = "";
      for (let a = 0; a <= 64; a++) {
        const t = (a / 64) * Math.PI * 2;
        const rad = base * (1 + 0.2 * Math.sin(3 * t + ph1) + 0.1 * Math.sin(5 * t + ph2 + k * 0.15));
        d += `${a ? "L" : "M"}${f(cx + rad * Math.cos(t))} ${f(cy + rad * Math.sin(t) * 1.15)}`;
      }
      shapes.push(
        <path
          key={`${p}-${k}`}
          d={d + "Z"}
          fill="none"
          stroke={k === highlight ? accent : lines[k % lines.length]}
          strokeWidth={k === highlight ? 0.9 : 0.5}
        />
      );
    }
  }
  return shapes;
}

// Smooth 1-D noise: random heights every `step` units, cosine-interpolated.
function noise1d(rand, length, step) {
  const pts = Array.from({ length: Math.ceil(length / step) + 2 }, () => rand());
  return (x) => {
    const i = Math.floor(x / step);
    const t = (1 - Math.cos(((x / step) - i) * Math.PI)) / 2;
    return pts[i] * (1 - t) + pts[i + 1] * t;
  };
}

// Palette: [sky, light, sea, land, tower]. The light colour is also the
// tower's second stripe, the lamp and the beam.
function lighthouse({ palette }, rand, uid) {
  const [sky, light, sea, land, tower] = palette;
  const horizon = ART.y + ART.h * (0.66 + rand() * 0.06);
  const left = rand() < 0.5;
  // Headland: a cliff rising out of the sea to a plateau the tower stands on.
  const plateau = horizon - 9 - rand() * 6;
  const edge = ART.w * (0.5 + rand() * 0.12);
  const tx = left ? ART.x + edge * 0.45 : ART.x + ART.w - edge * 0.45;
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    const x = left ? ART.x + u * edge : ART.x + ART.w - u * edge;
    const drop = u > 0.72 ? ((u - 0.72) / 0.28) ** 1.6 * (horizon + 4 - plateau) : 0;
    pts.push(`${f(x)} ${f(plateau + drop + rand() * 1.6)}`);
  }
  const outer = left ? ART.x : ART.x + ART.w;
  const headland = `M${outer} ${ART.y + ART.h} L${outer} ${f(plateau)} L${pts.join(" L")} L${f(left ? ART.x + edge + 2 : ART.x + ART.w - edge - 2)} ${ART.y + ART.h} Z`;

  // Tapered tower in alternating bands.
  const towerH = 30 + rand() * 8;
  const base = plateau + 0.5;
  const top = base - towerH;
  const halfW = (y) => 3 + 1.6 * ((y - top) / towerH);
  const bands = 4 + Math.floor(rand() * 2);
  const towerParts = [];
  for (let b = 0; b < bands; b++) {
    const y0 = top + (b / bands) * towerH;
    const y1 = top + ((b + 1) / bands) * towerH;
    towerParts.push(
      <path key={`t${b}`} d={`M${f(tx - halfW(y0))} ${f(y0)} L${f(tx + halfW(y0))} ${f(y0)} L${f(tx + halfW(y1))} ${f(y1)} L${f(tx - halfW(y1))} ${f(y1)} Z`} fill={b % 2 ? light : tower} />
    );
  }
  const lampY = top - 3.4;
  const beamSide = left ? 1 : -1;
  const far = left ? ART.x + ART.w + 4 : ART.x - 4;
  const spread = 10 + rand() * 8;
  const stars = [];
  for (let i = 0; i < 26; i++) {
    stars.push(<circle key={`s${i}`} cx={f(ART.x + rand() * ART.w)} cy={f(ART.y + rand() * (horizon - ART.y) * 0.7)} r={f(0.15 + rand() * 0.3)} fill={light} opacity={f(0.3 + rand() * 0.5)} />);
  }
  const glints = [];
  for (let i = 0; i < 6; i++) {
    const w = 6 + rand() * 18;
    glints.push(<rect key={`g${i}`} x={f(ART.x + rand() * (ART.w - w))} y={f(horizon + 3 + i * 6 + rand() * 3)} width={f(w)} height="0.7" rx="0.35" fill={light} opacity="0.35" />);
  }
  return [
    <defs key="defs">
      <linearGradient id={`${uid}lsky`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0.3" stopColor={light} stopOpacity="0" />
        <stop offset="1" stopColor={light} stopOpacity="0.3" />
      </linearGradient>
      <linearGradient id={`${uid}beam`} x1={left ? 0 : 1} y1="0" x2={left ? 1 : 0} y2="0">
        <stop offset="0" stopColor={light} stopOpacity="0.55" />
        <stop offset="1" stopColor={light} stopOpacity="0" />
      </linearGradient>
    </defs>,
    <rect key="sky0" x={ART.x} y={ART.y} width={ART.w} height={ART.h} fill={sky} />,
    <rect key="sky" x={ART.x} y={ART.y} width={ART.w} height={f(horizon - ART.y)} fill={`url(#${uid}lsky)`} />,
    ...stars,
    <path key="beam" d={`M${f(tx)} ${f(lampY)} L${f(far)} ${f(lampY - spread)} L${f(far)} ${f(lampY + spread * 0.7)} Z`} fill={`url(#${uid}beam)`} />,
    <path key="beam2" d={`M${f(tx)} ${f(lampY)} L${f(tx - beamSide * 14)} ${f(lampY - 3)} L${f(tx - beamSide * 14)} ${f(lampY + 2)} Z`} fill={light} opacity="0.25" />,
    <rect key="sea" x={ART.x} y={f(horizon)} width={ART.w} height={f(ART.y + ART.h - horizon)} fill={sea} />,
    ...glints,
    <path key="land" d={headland} fill={land} />,
    ...towerParts,
    <rect key="gallery" x={f(tx - 4)} y={f(top - 1)} width="8" height="1.2" fill={land} />,
    <rect key="lamp" x={f(tx - 2.4)} y={f(top - 5)} width="4.8" height="4" fill={light} />,
    <rect key="frame" x={f(tx - 2.4)} y={f(top - 5)} width="4.8" height="4" fill="none" stroke={land} strokeWidth="0.4" />,
    <path key="cap" d={`M${f(tx - 3.2)} ${f(top - 5)} L${f(tx)} ${f(top - 8.5)} L${f(tx + 3.2)} ${f(top - 5)} Z`} fill={tower} />,
  ];
}

// Palette: [night sky, curtain 1, curtain 2, curtain 3, land].
function aurora({ palette }, rand, uid) {
  const [sky, ...rest] = palette;
  const land = rest[rest.length - 1];
  const curtains = rest.slice(0, -1);
  const shapes = [<rect key="bg" x={ART.x} y={ART.y} width={ART.w} height={ART.h} fill={sky} />];
  const defs = [];
  for (let i = 0; i < 70; i++) {
    shapes.push(<circle key={`s${i}`} cx={f(ART.x + rand() * ART.w)} cy={f(ART.y + rand() * ART.h * 0.75)} r={f(0.12 + rand() * 0.3)} fill="#ffffff" opacity={f(0.25 + rand() * 0.6)} />);
  }
  // Each curtain is a row of thin vertical strips hanging from a wavy line,
  // each strip fading out towards the top, like the real thing.
  curtains.forEach((color, c) => {
    defs.push(
      <linearGradient key={c} id={`${uid}au${c}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={color} stopOpacity="0" />
        <stop offset="0.75" stopColor={color} stopOpacity="0.5" />
        <stop offset="1" stopColor={color} stopOpacity="0.85" />
      </linearGradient>
    );
    const base = ART.y + ART.h * (0.32 + c * 0.11 + rand() * 0.06);
    const amp = 6 + rand() * 9;
    const freq = 0.03 + rand() * 0.04;
    const phase = rand() * Math.PI * 2;
    const height = noise1d(rand, ART.w, 9);
    const fine = noise1d(rand, ART.w, 2.5);
    for (let x = 0; x < ART.w; x += 1.1) {
      const y = base + amp * Math.sin(freq * x + phase) + 3 * Math.sin(freq * 3.1 * x + phase * 2);
      const h = 10 + height(x) * 30 + fine(x) * 8;
      shapes.push(<rect key={`c${c}-${f(x)}`} x={f(ART.x + x)} y={f(y - h)} width="1.25" height={f(h)} fill={`url(#${uid}au${c})`} />);
    }
  });
  // Spruce treeline on a low ridge.
  const ground = ART.y + ART.h * 0.86;
  const ridge = noise1d(rand, ART.w, 18);
  let d = `M${ART.x} ${ART.y + ART.h}`;
  for (let x = 0; x <= ART.w; x += 2) d += ` L${f(ART.x + x)} ${f(ground - ridge(x) * 6)}`;
  d += ` L${ART.x + ART.w} ${ART.y + ART.h} Z`;
  shapes.push(<path key="ridge" d={d} fill={land} />);
  for (let x = -1; x < ART.w + 2; x += 1.6 + rand() * 2.2) {
    const by = ground - ridge(Math.max(0, Math.min(ART.w, x))) * 6 + 1;
    const h = 5 + rand() * 9;
    const w = h * 0.32;
    shapes.push(<path key={`tr${f(x)}`} d={`M${f(ART.x + x - w)} ${f(by)} L${f(ART.x + x)} ${f(by - h)} L${f(ART.x + x + w)} ${f(by)} Z`} fill={land} />);
  }
  return [<defs key="defs">{defs}</defs>, ...shapes];
}

// Palette: [sky, farthest ridge, ..., nearest ridge]. Mist settles between
// the layers, so far hills fade into the sky.
function ridges({ palette }, rand, uid) {
  const [sky, ...layers] = palette;
  const shapes = [
    <defs key="defs">
      <linearGradient id={`${uid}mist`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={sky} stopOpacity="0" />
        <stop offset="1" stopColor={sky} stopOpacity="0.6" />
      </linearGradient>
    </defs>,
    <rect key="bg" x={ART.x} y={ART.y} width={ART.w} height={ART.h} fill={sky} />,
  ];
  const r = 7 + rand() * 6;
  shapes.push(<circle key="disk" cx={f(ART.x + ART.w * (0.2 + rand() * 0.6))} cy={f(ART.y + ART.h * (0.16 + rand() * 0.12))} r={f(r)} fill="#ffffff" opacity="0.4" />);
  layers.forEach((color, i) => {
    const top = ART.y + ART.h * (0.3 + (i / layers.length) * 0.5);
    const big = noise1d(rand, ART.w, 22 - i * 3);
    const small = noise1d(rand, ART.w, 5);
    const height = 16 - i * 2;
    let d = `M${ART.x} ${ART.y + ART.h}`;
    for (let x = 0; x <= ART.w; x += 1) d += ` L${f(ART.x + x)} ${f(top - big(x) * height - small(x) * 2.2)}`;
    d += ` L${ART.x + ART.w} ${ART.y + ART.h} Z`;
    if (i > 0) shapes.push(<rect key={`m${i}`} x={ART.x} y={f(top - 18)} width={ART.w} height="22" fill={`url(#${uid}mist)`} />);
    shapes.push(<path key={`r${i}`} d={d} fill={color} />);
  });
  return shapes;
}

// Patchwork of half-square triangles in one of several traditional layouts,
// with a binding round the edge and dashed stitching.
function quilt({ palette }, rand) {
  const [bg, ...inks] = palette;
  const cols = 6;
  const pad = 4;
  const size = (ART.w - pad * 2) / cols;
  const rows = Math.floor((ART.h - pad * 2) / size);
  const x0 = ART.x + pad;
  const y0 = ART.y + (ART.h - rows * size) / 2;
  const layout = Math.floor(rand() * 4);
  const blockInk = {};
  const inkFor = (r, c) => {
    const key = layout === 3 ? `${r}-${c}` : `${r >> 1}-${c >> 1}`;
    blockInk[key] ??= inks[Math.floor(rand() * inks.length)];
    return blockInk[key];
  };
  // Which corner the coloured triangle sits in: 0 TL, 1 TR, 2 BR, 3 BL.
  const corner = (r, c) => {
    if (layout === 0) return [[2, 3], [1, 0]][r % 2][c % 2]; // diagonal stripes
    if (layout === 1) return [[1, 2], [0, 3]][r % 2][c % 2]; // pinwheels
    if (layout === 2) return (r + c) % 2 ? 0 : 2; // zigzag
    return Math.floor(rand() * 4); // scrappy
  };
  const shapes = [
    <rect key="bg" x={ART.x} y={ART.y} width={ART.w} height={ART.h} fill={inks[0]} />,
    <rect key="top" x={f(x0)} y={f(y0)} width={f(cols * size)} height={f(rows * size)} fill={bg} />,
  ];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = x0 + c * size;
      const y = y0 + r * size;
      const s = size;
      const tri = [
        [[x, y], [x + s, y], [x, y + s]],
        [[x, y], [x + s, y], [x + s, y + s]],
        [[x + s, y], [x + s, y + s], [x, y + s]],
        [[x, y], [x + s, y + s], [x, y + s]],
      ][corner(r, c)];
      shapes.push(<path key={`${r}-${c}`} d={`M${tri.map(([px, py]) => `${f(px)} ${f(py)}`).join(" L")} Z`} fill={inkFor(r, c)} />);
    }
  }
  let seams = "";
  for (let c = 1; c < cols; c++) seams += `M${f(x0 + c * size)} ${f(y0)} V${f(y0 + rows * size)} `;
  for (let r = 1; r < rows; r++) seams += `M${f(x0)} ${f(y0 + r * size)} H${f(x0 + cols * size)} `;
  shapes.push(<path key="seams" d={seams} stroke={bg} strokeWidth="0.25" strokeDasharray="0.8 0.6" opacity="0.6" fill="none" />);
  shapes.push(<rect key="stitch" x={f(x0 - 1.4)} y={f(y0 - 1.4)} width={f(cols * size + 2.8)} height={f(rows * size + 2.8)} stroke={bg} strokeWidth="0.3" strokeDasharray="1 0.7" fill="none" opacity="0.7" />);
  return shapes;
}

const STYLES = { waves, bauhaus, sun, contours, lighthouse, aurora, ridges, quilt };

function Poster({ art, name, caption = true, className = "", title }) {
  const uid = useId().replace(/:/g, "");
  const shapes = useMemo(() => {
    const draw = STYLES[art.style] ?? waves;
    return draw(art, rng(art.seed), uid);
  }, [art, uid]);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label={title ?? `${name} poster`}>
      <rect width={W} height={H} fill="#fdfcf9" />
      <clipPath id={`${uid}clip`}>
        <rect x={ART.x} y={ART.y} width={ART.w} height={ART.h} />
      </clipPath>
      <g clipPath={`url(#${uid}clip)`}>{shapes}</g>
      {caption && (
        <g fontFamily="Inter, sans-serif" fill="#2a2724">
          <text x={ART.x} y={ART.y + ART.h + 9} fontSize="3.1" fontWeight="600" letterSpacing="0.6">
            {name.toUpperCase()}
          </text>
          <text x={ART.x + ART.w} y={ART.y + ART.h + 9} fontSize="2.6" textAnchor="end" fill="#8a8378">
            No. {String(art.seed).padStart(2, "0")}
          </text>
        </g>
      )}
    </svg>
  );
}

export default memo(Poster);
