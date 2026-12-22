import { useEffect, useRef } from 'react';

// דמות מתעמלת מצוירת: כל תרגיל הוא שתי תנוחות, והמפרקים מחושבים ביניהן (IK דו-עצמי).
const TORSO = 42, LEG = 27, ARM = 19;

// h: אגן, a: זווית הגב, f: כפות רגליים, w: כפות ידיים, n: זווית הראש, s: כיוון כיפוף הברכיים והמרפקים
const P = (h, a, f, w, o = {}) => ({ h, a, f, w, n: o.n ?? a, s: o.s ?? [-1, -1, 1, 1] });
const FRONT = { s: [1, -1, 1, -1] };
const POSES = {
  jack: [P([120, 74], 90, [[114, 127], [126, 127]], [[104, 66], [136, 66]], FRONT), P([120, 80], 90, [[96, 127], [144, 127]], [[101, 8], [139, 8]], FRONT)],
  squat: [P([118, 75], 88, [[114, 127], [125, 127]], [[150, 50], [153, 48]]), P([98, 103], 58, [[114, 127], [125, 127]], [[156, 64], [159, 62]])],
  jump: [P([98, 103], 56, [[114, 127], [125, 127]], [[104, 92], [108, 94]]), P([120, 56], 88, [[116, 108], [124, 106]], [[128, -14], [134, -12]])],
  climber: [P([98, 98], 14, [[48, 125], [118, 119]], [[140, 126], [144, 126]]), P([98, 98], 14, [[118, 119], [48, 125]], [[140, 126], [144, 126]])],
  knees: [P([118, 74], 86, [[116, 127], [138, 97]], [[140, 48], [104, 62]]), P([118, 74], 86, [[138, 97], [116, 127]], [[104, 62], [140, 48]])],
  lunge: [P([120, 78], 90, [[136, 127], [102, 127]], [[126, 72], [128, 72]]), P([120, 98], 88, [[146, 127], [84, 125]], [[126, 92], [128, 92]])],
  plank: [P([98, 109], 9, [[46, 125], [48, 125]], [[158, 126], [161, 126]], { n: 4 }), P([98, 105], 12, [[46, 125], [48, 125]], [[158, 126], [161, 126]], { n: 4 })],
  crunch: [P([118, 121], 180, [[158, 127], [161, 127]], [[108, 112], [110, 114]]), P([118, 121], 142, [[158, 127], [161, 127]], [[118, 96], [121, 98]])],
  bridge: [P([112, 121], 180, [[146, 127], [150, 127]], [[104, 126], [106, 127]]), P([109, 101], 205, [[146, 127], [150, 127]], [[104, 126], [106, 127]], { n: 180 })],
  superman: [P([112, 121], 1, [[58, 124], [60, 125]], [[190, 124], [192, 125]]), P([112, 121], 15, [[60, 106], [62, 109]], [[190, 96], [192, 99]])],
  pushup: [P([97, 103], 20, [[46, 125], [48, 125]], [[138, 126], [141, 126]], { n: 12 }), P([98, 115], 8, [[46, 125], [48, 125]], [[138, 126], [141, 126]], { n: 4 })],
  row: [P([100, 80], 38, [[108, 127], [118, 127]], [[140, 90], [143, 90]]), P([100, 80], 40, [[108, 127], [118, 127]], [[118, 76], [121, 77]])],
  press: [P([120, 74], 90, [[108, 127], [132, 127]], [[101, 26], [139, 26]], FRONT), P([120, 74], 90, [[108, 127], [132, 127]], [[110, -4], [130, -4]], FRONT)],
};
const BANDED = { row: true, press: true };

const mix = (a, b, t) => a + (b - a) * t;
const mix2 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const polar = ([x, y], deg, r) => [x + Math.cos((deg * Math.PI) / 180) * r, y - Math.sin((deg * Math.PI) / 180) * r];

function joint([x0, y0], [x1, y1], len, side) {
  let dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 1;
  if (d > len * 2) { dx *= (len * 2) / d; dy *= (len * 2) / d; d = len * 2; }
  const k = (Math.sqrt(Math.max(0, len ** 2 - (d / 2) ** 2)) / d) * side;
  const end = [x0 + dx, y0 + dy];
  return [[x0 + dx / 2 - dy * k, y0 + dy / 2 + dx * k], end];
}

function solve(move, t) {
  const [a, b] = POSES[move];
  const hip = mix2(a.h, b.h, t), ang = mix(a.a, b.a, t);
  const neck = polar(hip, ang, TORSO);
  const legs = [0, 1].map((i) => joint(hip, mix2(a.f[i], b.f[i], t), LEG, a.s[i]));
  const arms = [0, 1].map((i) => joint(neck, mix2(a.w[i], b.w[i], t), ARM, a.s[i + 2]));
  return { hip, neck, head: polar(neck, mix(a.n, b.n, t), 16), legs, arms };
}
const path = (...pts) => 'M' + pts.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L');

const PARTS = ['legB', 'shoeB', 'armB', 'torso', 'leg', 'shoe', 'short', 'arm', 'band'];
function shapes(move, t) {
  const { hip, neck, head, legs, arms } = solve(move, t);
  const front = POSES[move][0].s === FRONT.s;
  const shoe = ([x, y]) => path([x, y], [x + (front ? 0 : 5), y + 1]);
  const feet = legs.map((l) => l[1]), hands = arms.map((l) => l[1]);
  return {
    head,
    d: {
      legB: path(hip, ...legs[1]), shoeB: shoe(feet[1]), armB: path(neck, ...arms[1]),
      torso: path(hip, neck), leg: path(hip, ...legs[0]), shoe: shoe(feet[0]),
      short: path(mix2(hip, legs[1][0], 0.62), hip, mix2(hip, legs[0][0], 0.62)), arm: path(neck, ...arms[0]),
      band: !BANDED[move] ? '' : move === 'row' ? path(hands[0], feet[0]) : path(hands[0], feet[0], feet[1], hands[1]),
    },
  };
}
const STYLE = {
  legB: ['#a96f4c', 10], shoeB: ['#c9c6bf', 9], armB: ['#a96f4c', 7.5], torso: ['#f5b82e', 17], leg: ['#dd9f75', 10.5],
  shoe: ['#ffffff', 9], short: ['#23252b', 14], arm: ['#dd9f75', 8], band: ['#7fdc96', 2.5],
};

// לכל מסלול חדר בגוון אחר
const ROOMS = {
  loss: ['#a5432f', '#c65a3d', '#6d2a20'],
  tone: ['#256b68', '#34857f', '#164543'],
  mass: ['#3c4a7a', '#51619a', '#262f52'],
  base: ['#74603f', '#8d774f', '#483b27'],
};

function Room({ cat }) {
  const [wall, light, floor] = ROOMS[cat];
  return (
    <>
      <path fill={wall} d="M-300-300h840v420h-840z" />
      <path fill={light} opacity=".55" d="M150-30 222-150h320v270H60z" />
      <path fill={floor} d="M-300 116h840v90h-840z" />
      {/* חלון */}
      <rect x="4" y="2" width="50" height="62" rx="3" fill="#f0e6d2" />
      <path fill="#1b2340" d="M8 6h19v54H8zM31 6h19v54H31z" />
      <circle cx="41" cy="19" r="5" fill="#f7dd94" />
      <path fill="#2d3860" d="M8 46h7v-8h7v12h5v10H8zM31 42h8v7h6v-5h5v16H31z" />
      {/* מנורה וספה */}
      <path fill="#f7dd94" d="M203 22h22l6 20h-34z" />
      <path stroke="#efe3cc" strokeWidth="2.5" d="M214 42v76M204 118h20" />
      <path fill="#fff" opacity=".07" d="M197 42h34l22 76h-78z" />
      {/* עציץ */}
      <path fill="#5f9c63" d="M26 98C10 92 6 76 10 68c10 5 16 14 16 30zM27 98c-3-18 2-30 11-36 6 12 2 26-11 36zM28 98c4-11 13-16 22-15 0 9-9 15-22 15z" />
      <path fill="#efe3cc" d="M16 97h22l-3 21H19z" />
      {/* מזרן */}
      <path fill="#000" opacity=".22" d="M22 131h192l10 7H14z" />
      <path fill="#f0e6d2" d="M30 124h180l12 9H18z" />
      <path fill="#cbbfa6" d="M18 133h204v2H18z" />
    </>
  );
}

/** סצנת אימון. playing מפעיל תנועה, tempo הוא משך מחזור בשניות. */
export default function Figure({ move, cat = 'base', playing = false, tempo = 2.4, at = 1, className = '' }) {
  const svg = useRef(null);
  const clock = useRef(0);
  const start = shapes(move, at);

  useEffect(() => {
    if (!playing) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let last, raf;
    const tick = (now) => {
      clock.current += (now - (last ?? now)) / 1000;
      last = now;
      const phase = clock.current / tempo;
      const t = still ? Math.round(phase / 2) % 2 : (1 - Math.cos(phase * 2 * Math.PI)) / 2;
      const { head, d } = shapes(move, t);
      if (svg.current) {
        for (const k of PARTS) svg.current.querySelector(`[data-p=${k}]`).setAttribute('d', d[k]);
        svg.current.querySelector('[data-p=head]').setAttribute('transform', `translate(${head[0]} ${head[1]})`);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, move, tempo]);

  return (
    <svg ref={svg} viewBox="0 -22 240 165" preserveAspectRatio="xMidYMax meet" className={className} aria-hidden="true">
      <Room cat={cat} />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {PARTS.slice(0, 3).map((k) => <path key={k} data-p={k} d={start.d[k]} stroke={STYLE[k][0]} strokeWidth={STYLE[k][1]} />)}
        <g data-p="head" transform={`translate(${start.head[0]} ${start.head[1]})`}>
          <circle r="9.5" fill="#dd9f75" />
          <path fill="#2a1c17" d="M-9.7 1C-11-7-5-11.500 1-11.500S10-8 9.500-3C4-5-1-5-3-3s-3 5-4 6z" />
        </g>
        {PARTS.slice(3).map((k) => <path key={k} data-p={k} d={start.d[k]} stroke={STYLE[k][0]} strokeWidth={STYLE[k][1]} />)}
      </g>
    </svg>
  );
}
