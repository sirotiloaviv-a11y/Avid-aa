import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { DURATION, AMOUNT, COLORS as K, EXCUSES, SLAM, SEND, ARRIVE, CITY, END, KICK, USES } from './timeline.js';
import { bake, BLOCK_H, BLOCK_D, HZ } from './sim.js';
import { renderAudio, toWav } from './audio.js';

const W = 1080, H = 1920, FONT = 'KH, KL, sans-serif';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const ioCubic = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
const outExpo = (k) => (k >= 1 ? 1 : 1 - 2 ** (-10 * k));
const outBack = (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
const rnd = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function text(g, s, x, y, size, color, align = 'center') {
  g.font = `700 ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle';
  g.direction = /[א-ת]/.test(s) ? 'rtl' : 'ltr'; g.fillText(s, x, y + size * 0.03);
}
function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

async function start() {
  await Promise.all([document.fonts.load(`700 80px KH`, 'א'), document.fonts.load(`700 80px KL`, '3')]);

  const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.autoClear = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, W / H, 0.1, 300);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 17, bottom: -13, near: 1, far: 60 });
  scene.add(sun, sun.target);
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.42, ...o });
  const mesh = (g, m, p) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; if (p) p.add(x); return x; };

  // --- backdrop: red world, flooded by teal from the point of impact
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { a: { value: new THREE.Color(K.before) }, b: { value: new THREE.Color(K.after) }, r: { value: 0 }, dim: { value: 0 } },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u;uniform vec3 a,b;uniform float r,dim;void main(){
      vec2 p=(u-vec2(.5,.36))*vec2(1.,1.7778);float an=atan(p.y,p.x);
      float d=length(p)*(1.+.13*sign(sin(an*14.))*smoothstep(2.2,.2,r));
      vec3 c=mix(a,b,step(d,r));
      c*=1.-.16*smoothstep(.3,1.15,length(p));c*=1.-dim;
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }` }));
  back.frustumCulled = false;
  const bgScene = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); bgScene.add(back);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.3 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  // --- excuse blocks
  function makeBlock(label, style) {
    const m = canvas(8, 8).getContext('2d'); m.font = `700 200px ${FONT}`;
    const w = m.measureText(label).width / 200 * 1.5 + 0.7;
    const c = canvas(Math.round(w * 200), Math.round(BLOCK_H * 200)), g = c.getContext('2d');
    const [bg, fg] = style === 'dark' ? [K.dark, K.cream] : [K.cream, K.dark];
    g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
    text(g, label, c.width / 2, c.height / 2, 300, fg);
    const face = mat('#fff', { map: tex(c), roughness: 0.6 }), side = mat(bg, { roughness: 0.6 });
    const b = mesh(new RoundedBoxGeometry(w, BLOCK_H, BLOCK_D, 4, 0.09), [side, side, face, face, face, face]);
    b.visible = false; scene.add(b); return { b, w };
  }
  const blocks = EXCUSES.map((e) => makeBlock(e[1], e[5]));
  const sim = bake(blocks.map((x) => x.w));
  const last = makeBlock('רגע, אבל…', 'dark').b; last.scale.setScalar(0.8);

  // --- hero coin
  function coinFace() {
    const c = canvas(512, 512), g = c.getContext('2d');
    g.fillStyle = K.coin; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = '#e08a00'; g.lineWidth = 12; g.beginPath(); g.arc(256, 256, 216, 0, 7); g.stroke();
    text(g, `₪${AMOUNT}`, 256, 378, 170, '#8a3b00');
    return tex(c);
  }
  const coinTex = coinFace();
  const hero = new THREE.Group(), body = new THREE.Group(); hero.add(body); scene.add(hero);
  const gold = mat('#ffae00', { roughness: 0.3, metalness: 0.15 });
  mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.34, 64), gold, body).rotation.x = Math.PI / 2;
  const facePlate = mesh(new THREE.CircleGeometry(0.99, 64), mat('#fff', { map: coinTex, roughness: 0.35 }), body); facePlate.position.z = 0.176;
  const rear = mesh(new THREE.CircleGeometry(0.99, 64), mat('#fff', { map: coinTex, roughness: 0.35 }), body); rear.position.z = -0.176; rear.rotation.y = Math.PI;
  const inkM = mat('#1b1016', { roughness: 0.25 }), white = mat('#ffffff', { roughness: 0.2 });
  const eyes = [-1, 1].map((s) => {
    const e = new THREE.Group(); e.position.set(s * 0.33, 0.32, 0.2); body.add(e);
    const ball = mesh(new THREE.SphereGeometry(0.28, 32, 24), white, e); ball.scale.z = 0.45;
    const pupil = mesh(new THREE.SphereGeometry(0.135, 24, 16), inkM, e); pupil.scale.z = 0.4;
    const brow = mesh(new THREE.CapsuleGeometry(0.05, 0.3, 6, 12), inkM, body); brow.position.set(s * 0.35, 0.72, 0.24);
    return { e, pupil, brow, s };
  });
  const mouth = mesh(new THREE.TorusGeometry(0.15, 0.042, 10, 24, Math.PI), inkM, body);
  const legs = [-1, 1].map((s) => {
    const l = mesh(new THREE.CapsuleGeometry(0.1, 0.32, 6, 12), inkM, hero); l.position.set(s * 0.36, 0.24, 0);
    const foot = mesh(new THREE.SphereGeometry(0.19, 20, 14), inkM, l); foot.scale.set(1, 0.6, 1.4); foot.position.set(0, -0.2, 0.09); return l;
  });

  // --- phones
  const PH = 6.6, PW = 3.3;
  function makePhone() {
    const g = new THREE.Group(), c = canvas(660, 1320);
    mesh(new RoundedBoxGeometry(PW, PH, 0.36, 6, 0.17), mat(K.ink, { roughness: 0.25, metalness: 0.2 }), g);
    const t = tex(c), s = new THREE.Mesh(new THREE.PlaneGeometry(PW - 0.24, PH - 0.24), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    s.position.z = 0.185; g.add(s); scene.add(g); g.visible = false;
    return { g, t, c, x: c.getContext('2d') };
  }
  const A = makePhone(), B = makePhone();
  const rr = (g, x, y, w, h, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  function drawA(t) {
    const g = A.x; g.clearRect(0, 0, 660, 1320); rr(g, 0, 0, 660, 1320, 50, K.cream);
    const n = Math.round(AMOUNT * seg(t, 12.4, 13.1));
    text(g, 'להחזיר עכשיו', 330, 190, 120, K.ink);
    const pop = 1 + 0.12 * Math.max(0, 1 - Math.abs(t - 13.15) * 7);
    text(g, `₪${n}`, 330, 560, 420 * pop, K.ink);
    const d = seg(t, SEND - 0.12, SEND) * (1 - seg(t, SEND + 0.06, SEND + 0.25)), k = 1 - 0.1 * d, sent = t >= SEND;
    g.save(); g.translate(330, 1090); g.scale(k, k);
    rr(g, -270, -115, 540, 230, 115, sent ? K.after : K.before);
    text(g, sent ? 'נשלח' : 'שלח', 0, 0, 190, sent ? K.ink : K.cream); g.restore();
    const r = seg(t, SEND, SEND + 0.5);
    if (r > 0 && r < 1) { g.strokeStyle = K.ink; g.lineWidth = 26 * (1 - r); g.beginPath(); g.arc(330, 1090, 130 + 160 * outExpo(r), 0, 7); g.stroke(); }
    A.t.needsUpdate = true;
  }
  function drawB(t) {
    const g = B.x, on = t > ARRIVE - 0.45; g.clearRect(0, 0, 660, 1320); rr(g, 0, 0, 660, 1320, 50, on ? K.cream : '#26305c');
    if (on) {
      const p = outBack(seg(t, ARRIVE - 0.4, ARRIVE - 0.1));
      g.save(); g.translate(330, 330); g.scale(p, p); text(g, 'קיבלת', 0, -110, 190, K.ink); text(g, `₪${AMOUNT}`, 0, 130, 370, K.ink); g.restore();
    }
    B.t.needsUpdate = true;
  }

  // --- field of phones, coins hopping between them
  const CX = 200, COLS = 9, ROWS = 15, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const inst = (g, m, n, sh = true) => { const x = new THREE.InstancedMesh(g, m, n); x.castShadow = x.receiveShadow = sh; x.frustumCulled = false; scene.add(x); return x; };
  const city = inst(new RoundedBoxGeometry(1.7, 0.22, 3.3, 3, 0.1), mat(K.ink, { roughness: 0.3 }), COLS * ROWS);
  const screens = inst(new THREE.PlaneGeometry(1.52, 3.1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.5 }), COLS * ROWS);
  const cell = (c, r) => [CX + (c - (COLS - 1) / 2) * 2.6, (r - (ROWS - 1) / 2) * 4.4];
  const cGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.2, 40);
  const cMat = [mat('#ffae00', { roughness: 0.3 }), mat('#fff', { map: (() => {
    const c = canvas(256, 256), g = c.getContext('2d'); g.fillStyle = K.coin; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#e08a00'; g.lineWidth = 9; g.beginPath(); g.arc(128, 128, 106, 0, 7); g.stroke(); text(g, '₪', 128, 128, 190, '#8a3b00'); return tex(c);
  })(), roughness: 0.35 })]; cMat.push(cMat[1]);
  const HOP = 60, hops = inst(cGeo, cMat, HOP), RAIN = 130, rain = inst(cGeo, cMat, RAIN);
  const col = new THREE.Color();

  // --- giant word that lives inside the 3D scene, behind the debris
  const wc = canvas(1400, 1000); text(wc.getContext('2d'), 'ביט', 700, 500, 1000, K.ink);
  const word = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), new THREE.MeshBasicMaterial({ map: tex(wc), transparent: true, depthWrite: false })); scene.add(word);

  // --- caption overlay
  const oc = canvas(W, H), og = oc.getContext('2d'), ot = tex(oc); ot.generateMipmaps = false; ot.minFilter = THREE.LinearFilter;
  const over = new THREE.Scene(); over.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: ot, transparent: true, depthTest: false })));
  function cap(t, a, b, s, y, size, color, { rot = 0, x = W / 2 } = {}) {
    if (t < a || t >= b) return;
    const k = outExpo(seg(t, a, a + 0.28)), z = lerp(1.7, 1, k) + (t - a) * 0.012;
    og.save(); og.globalAlpha = clamp((t - a) / 0.05); og.translate(x, y); og.rotate(rot); og.scale(z, z); text(og, s, 0, 0, size, color); og.restore();
  }

  // --- camera: [time, position, look-at]; `cut` starts a new shot
  const shots = [
    [[0, [0, 2.0, 9], [0, 2.3, 0]], [1.6, [0, 1.9, 8], [0, 2.2, 0]], [2.0, [-0.5, 2.6, 19.5], [0, 3.4, 0]], [3.0, [-0.3, 2.6, 19.5], [0, 3.6, 0]],
      [4.0, [0.6, 3.0, 21], [0, 4.2, 0]], [5.0, [0.6, 3.4, 25], [0, 5.6, 0]], [6.2, [-0.6, 3.8, 30], [0, 6.6, 0]], [7.7, [0, 4.0, 31], [0, 6.8, 0]], [9.3, [0, 1.6, 11], [0, 1.25, 0]],
      [9.62, [0, 3.2, 23], [0, 5.2, 0]], [11.4, [1.2, 2.6, 21.5], [0, 5.0, 0]], [12.2, [0, 4.6, 19], [0, 5.1, 0]], [13.4, [0, 4.4, 17], [0, 4.7, 0]],
      [14.05, [0, 4.0, 15.5], [0, 4.1, 0]], [14.65, [24, 3.6, 17], [24, 4.0, 0]], [16, [24.5, 3.2, 14.5], [24, 3.8, 0]]],
    [[CITY, [CX - 2, 9, 13], [CX, 0, 1]], [END, [CX + 2, 34, 17], [CX, 0, -1]]],
    [[END, [0, 2.2, 13.8], [0, 3.5, 0]], [DURATION, [0, 2.2, 13], [0, 3.35, 0]]],
  ];
  const quakes = [[0.4, 0.05], ...EXCUSES.map(([t], i) => [t, 0.12 + i * 0.012]), [SLAM, 0.75], [ARRIVE, 0.14], [END + 0.3, 0.08], [KICK + 0.5, 0.14], [KICK, 0.2]];
  function camera(t) {
    const s = shots[t < CITY ? 0 : t < END ? 1 : 2]; let i = 0;
    while (i < s.length - 2 && t >= s[i + 1][0]) i++;
    const [a, b] = [s[i], s[i + 1]], k = ioCubic(seg(t, a[0], b[0])), L = (n, j) => lerp(a[n][j], b[n][j], k);
    let q = 0; for (const [qt, amp] of quakes) if (t >= qt) q += amp * Math.exp(-(t - qt) * 7);
    const sx = Math.sin(t * 91) * q, sy = Math.cos(t * 77) * q;
    cam.position.set(L(1, 0) + sx, L(1, 1) + sy, L(1, 2)); cam.up.set(Math.sin(t * 63) * q * 0.06, 1, 0);
    cam.lookAt(L(2, 0) + sx * 0.6, L(2, 1) + sy * 0.6, L(2, 2));
    const cx = L(2, 0); sun.target.position.set(cx, 2, 0); sun.position.set(cx - 8, 20, 13);
  }

  const simTime = (t) => {
    if (t <= SLAM) return t;
    const u = t - SLAM; return SLAM + 0.17 * (1 - Math.exp(-u * 9)) + 0.09 * u + (u > 1.25 ? 1.5 * (u - 1.25) ** 2 : 0);
  };

  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  function placeBlocks(t) {
    const s = simTime(t) * HZ, f = Math.floor(s), k = s - f;
    blocks.forEach(({ b }, i) => {
      b.visible = t < 12.4 && f + 1 < sim.frames; if (!b.visible) return;
      const o = (f * sim.count + i) * 7, n = o + sim.count * 7, d = sim.data;
      if (d[o + 1] < -50) { b.visible = false; return; }
      b.position.set(lerp(d[o], d[n], k), lerp(d[o + 1], d[n + 1], k), lerp(d[o + 2], d[n + 2], k));
      b.quaternion.copy(qa.fromArray(d, o + 3).slerp(qb.fromArray(d, n + 3), k));
    });
  }

  function placeHero(t) {
    let x = 0, y = 0, z = 0, rz = 0, ry = 0, rx = 0, sq = 1, st = 1, look = [0, 0], worry = 0, joy = 0, wide = 1, size = 1; hero.visible = true;
    const land = (T, a = 0.35) => { if (t >= T) sq *= 1 - a * Math.exp(-(t - T) * 9) * Math.cos((t - T) * 24); };
    if (t < SLAM) {
      y = t < 0.4 ? 9 * (1 - (t / 0.4) ** 2) : 0; land(0.4); joy = t < 1.7 ? 1 : 0; worry = t > 1.75 ? 1 : 0;
      if (t > 1.65) look = [0, 1];
      if (t > 2 && t < 3) look = [-1, 0.1]; if (t >= 3 && t < 3.6) look = [1, 0.1]; if (t >= 3.6) look = [0, 1];
      if (t > 8) look = [Math.sin(Math.floor(t * 3) * 2), 0];
      if (t > 1.7) { x = Math.sin(t * 60) * 0.018; wide = 1.12; }
      for (const T of [2, 3, 4, 4.5, 5, 5.5, 6]) land(T, 0.2);
    } else if (t < 12) { // blown sky high, lands on top of the phone
      const k = seg(t, SLAM, 12), h = 1 - (1 - k) ** 2; joy = 1; wide = 1.25;
      y = PH * h + 1.6 * Math.sin(Math.PI * Math.min(1, k * 1.0)); z = lerp(1.2, -0.9, k); rz = -Math.PI * 4 * outExpo(k * 0.55) * (k < 1 ? 1 : 0); 
      rz = (1 - (1 - k) ** 3) * Math.PI * 4;
    } else if (t < 13.75) { y = PH; z = -0.9; land(12, 0.3); joy = 1; look = t < SEND ? [0, -1] : [0, 0]; if (t > SEND) sq = 1 - 0.3 * seg(t, SEND, 13.75); }
    else if (t < 14.05) { const k = seg(t, 13.75, 14.05); joy = 1; y = lerp(PH, 2.6, k * k) + Math.sin(k * Math.PI) * 2.2; z = lerp(-0.9, 0.3, k) + Math.sin(k * Math.PI) * 2.4; rx = k * Math.PI * 2; size = 1 - 0.75 * k ** 4; }
    else if (t < 14.55) { const k = ioCubic(seg(t, 14.05, 14.65)); x = lerp(1, 24, k); y = 2.6; z = 0.2; st = 2.6; sq = 0.5; joy = 1; ry = 0.3; }
    else if (t < CITY) {
      const k = seg(t, 14.55, ARRIVE); joy = 1; x = 24; z = lerp(0.3, 2.6, k); y = k < 1 ? lerp(2.6, 0, k) + Math.sin(k * Math.PI) * 2.4 : 0;
      rx = (1 - k) * -Math.PI * 2; size = clamp(k * 5); land(ARRIVE); if (t > 15.5) { const j = seg(t, 15.5, 15.95); y = Math.sin(j * Math.PI) * 1.2; ry = j * Math.PI * 2; }
    } else if (t < END) hero.visible = false;
    else {
      joy = 1; const k = seg(t, END, END + 0.3); y = 5 * (1 - k * k) * (k < 1 ? 1 : 0); land(END + 0.3);
      if (t > 18.95 && t < KICK - 0.2) { look = [0.3, 1]; joy = 0; wide = 1.15; }
      if (t > KICK - 0.2 && t < KICK + 0.4) { const j = seg(t, KICK - 0.2, KICK + 0.4); y = Math.sin(j * Math.PI) * 1.1; ry = j * Math.PI * 2; joy = 1; }
      if (t > 21) { const j = seg(t, 21, 21.4); y = Math.sin(j * Math.PI) * 0.5; land(21.4, 0.2); }
    }
    hero.position.set(x, y, z); hero.scale.set(size * st * (2 - sq), size * sq, size); 
    body.position.y = 1.48; hero.rotation.set(0, 0, 0);
    // rotate about the coin's centre rather than its feet
    const R = new THREE.Vector3(0, 1.3 * size, 0); hero.rotation.set(rx, ry, rz); hero.position.add(R).sub(R.clone().applyEuler(hero.rotation));
    const blink = [1.2, 3.75, 8.6, 13.0, 15.35, 18.9, 20.7].some((T) => Math.abs(t - T) < 0.06) ? 0.08 : 1;
    eyes.forEach(({ e, pupil, brow, s }) => {
      e.scale.set(wide, wide * blink, 1); pupil.position.set(look[0] * 0.12, look[1] * 0.12, 0.1);
      brow.rotation.z = Math.PI / 2 + s * (worry ? -0.45 : -0.16); brow.position.y = worry ? 0.72 : 0.78;
    });
    mouth.rotation.z = joy ? Math.PI : 0; mouth.position.set(0, joy ? 0.02 : -0.1, 0.2); mouth.scale.setScalar(joy ? 1.15 : 0.85);
    legs.forEach((l, i) => { l.rotation.x = y > 0.05 && t < CITY ? Math.sin(t * 22 + i * Math.PI) * 0.7 : 0; });
  }

  function placePhones(t) {
    A.g.visible = t > SLAM - 0.22 && t < 14.6; B.g.visible = t > 13.9 && t < CITY;
    if (A.g.visible) {
      const k = seg(t, SLAM - 0.22, SLAM), w = t > SLAM ? Math.exp(-(t - SLAM) * 3) * Math.sin((t - SLAM) * 16) * 0.12 : 0;
      A.g.position.set(0, PH / 2 + 22 * (1 - k * k), -0.9); A.g.rotation.set(w, 0, w * 0.5 + (1 - k) * 0.3); drawA(t);
    }
    if (B.g.visible) { B.g.position.set(24, PH / 2, -0.9); B.g.rotation.z = t > 14.55 ? Math.exp(-(t - 14.55) * 5) * Math.sin((t - 14.55) * 30) * 0.06 : 0; drawB(t); }
  }

  function placeCity(t) {
    const on = t >= CITY && t < END; city.visible = screens.visible = hops.visible = on; if (!on) return;
    const beat = (t - CITY) / 0.5;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c, [x, z] = cell(c, r), ph = Math.floor(rnd(i) * 4), p = ((beat + ph / 4) % 1), y = 0.12 + 0.35 * Math.exp(-p * 6);
      m4.makeTranslation(x, y, z); city.setMatrixAt(i, m4); m4.makeTranslation(x, y + 0.118, z); screens.setMatrixAt(i, m4);
      screens.setColorAt(i, col.set(rnd(i * 3 + Math.floor(beat + ph / 4)) > 0.5 ? K.cream : '#8df2e2'));
    }
    for (let i = 0; i < HOP; i++) {
      const u = beat + Math.floor(rnd(i + 50) * 4) / 4, n = Math.floor(u), k = u - n;
      const at = (n) => cell(Math.floor(rnd(i * 13 + n * 7) * COLS), clamp(Math.floor(rnd(i) * ROWS) + Math.round(rnd(i * 5 + n * 3) * 4 - 2), 0, ROWS - 1));
      const [ax, az] = at(n), [bx, bz] = at(n + 1);
      v.set(lerp(ax, bx, k), 0.5 + Math.sin(k * Math.PI) * 3.6, lerp(az, bz, k));
      m4.compose(v, q.setFromEuler(e3.set(k * Math.PI * 2, 0, 0)), one); hops.setMatrixAt(i, m4);
    }
    for (const o of [city, screens, hops]) o.instanceMatrix.needsUpdate = true; screens.instanceColor.needsUpdate = true;
  }

  function placeRain(t) {
    const a = t >= SLAM && t < 12.8, b = t >= KICK + 0.5; rain.visible = a || b; if (!rain.visible) return;
    const u = a ? (simTime(t) - SLAM) * 1.15 : t - KICK - 0.5;
    for (let i = 0; i < RAIN; i++) {
      const an = rnd(i) * 6.283, sp = (a ? 9 : 3) + rnd(i + 200) * 10, up = 9 + rnd(i + 400) * 15;
      if (a) v.set(Math.cos(an) * sp * u, 1.5 + up * u - 13 * u * u, Math.sin(an) * sp * u - 0.5);
      else v.set(Math.cos(an) * sp * 0.45 * u, 0.2 + (4.5 + rnd(i + 400) * 5) * u - 8.5 * u * u, -1.6 + Math.sin(an) * sp * 0.2 * u);
      if (a && i > 60) v.y = 400; // keep the word readable
      const fl = v.y < 0.12; if (fl) v.y = 0.11;
      if (fl) e3.set(0, an, 0); else e3.set(an + u * 7 * rnd(i + 3), an, u * 5);
      m4.compose(v, q.setFromEuler(e3), one); rain.setMatrixAt(i, m4);
    }
    rain.instanceMatrix.needsUpdate = true;
  }

  function captions(t) {
    og.clearRect(0, 0, W, H);
    cap(t, 0.4, 1.62, 'חייבים לך', 330, 250, K.cream); cap(t, 0.75, 1.62, `${AMOUNT} שקל.`, 560, 330, K.dark);
    if (t > 14.1 && t < 14.6) { // speed lines
      og.fillStyle = K.cream;
      for (let i = 0; i < 26; i++) { const l = 200 + rnd(i) * 500; og.fillRect(W + 700 - ((rnd(i + 30) * 3000 + (t - 14.1) * 9000) % 2600), 150 + rnd(i + 60) * 1620, l, 5 + rnd(i + 9) * 9); }
    }
    cap(t, 8.3, SLAM - 0.05, 'די.', 1620, 480, K.cream);
    cap(t, 13.82, 14.5, 'שלחת.', 250, 380, K.ink); cap(t, ARRIVE, CITY, 'נחת.', 185, 350, K.ink);
    USES.forEach((s, i) => {
      const a = CITY + i * 0.5; if (t < a || t >= a + 0.5) return;
      const m = 330; og.font = `700 ${m}px ${FONT}`; const w = Math.min(1010, og.measureText(s).width + 110), z = lerp(1.25, 1, outExpo(seg(t, a, a + 0.25)));
      og.save(); og.translate(W / 2, 960); og.rotate((i % 2 ? 1 : -1) * 0.045); og.scale(z, z); rr(og, -w / 2, -205, w, 410, 36, i % 2 ? K.cream : K.ink);
      og.font = `700 ${m}px ${FONT}`; const f = Math.min(1, (w - 90) / og.measureText(s).width); text(og, s, 0, 0, m * f, i % 2 ? K.ink : K.cream); og.restore();
    });
    cap(t, KICK, 99, 'פחות תירוצים.', 340, 245, K.ink); cap(t, KICK + 0.5, 99, 'יותר ביט.', 620, 385, K.ink);
    const f = t >= SLAM && t < SLAM + 0.12 ? 1 - (t - SLAM) / 0.12 : 0;
    if (f) { og.globalAlpha = f; og.fillStyle = K.cream; og.fillRect(0, 0, W, H); og.globalAlpha = 1; }
    ot.needsUpdate = true;
  }

  function frame(t) {
    t = clamp(t, 0, DURATION - 0.001);
    camera(t); placeBlocks(t); placeHero(t); placePhones(t); placeCity(t); placeRain(t); captions(t);
    back.material.uniforms.r.value = t < SLAM ? 0 : 3 * outExpo(seg(t, SLAM, SLAM + 1.3) * 0.8) ;
    back.material.uniforms.dim.value = 0.5 * seg(t, 7.7, 8.3) * (t < SLAM ? 1 : 0);
    sun.intensity = t < SLAM ? lerp(2.4, 1.0, seg(t, 7.7, 8.3)) : 2.4;
    word.visible = t >= SLAM && t < 12.05;
    if (word.visible) { const k = outExpo(seg(t, SLAM, SLAM + 0.35)), x = seg(t, 11.7, 12.05) ** 2; word.position.set(0, 9.3 + x * 14, -5); word.scale.setScalar(0.2 + 0.56 * k); }
    last.visible = t > KICK - 0.75 && t < KICK + 1;
    if (last.visible) {
      const u = t - KICK;
      if (u < 0) last.position.set(0.2, 3.3 - u * 5 + u * u * 6, 0.4), last.rotation.set(0, 0, 0.08);
      else last.position.set(0.2 + u * 13, 3.3 + u * 9 - 9 * u * u, 0.4 + u * 7), last.rotation.set(u * 5, u * 3, 0.08 - u * 9);
    }
    renderer.clear(); renderer.render(bgScene, flat); renderer.render(scene, cam); renderer.render(over, flat);
  }

  // --- player
  const btn = document.getElementById('play'), label = btn.firstElementChild;
  let sound; const getSound = () => (sound ??= renderAudio());
  window.__ad = { frame, duration: DURATION, wav: async () => {
    const u = new Uint8Array(toWav(await getSound())); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s);
  } };
  frame(1.5); label.textContent = 'נגן עם סאונד'; btn.disabled = false;
  btn.onclick = async () => {
    btn.disabled = true;
    const ac = new AudioContext(); await ac.resume();
    const src = ac.createBufferSource(); src.buffer = await getSound(); src.connect(ac.destination);
    btn.hidden = true; const t0 = ac.currentTime + 0.05; src.start(t0);
    const tick = () => {
      const t = ac.currentTime - t0; frame(t);
      if (t < DURATION) requestAnimationFrame(tick); else { ac.close(); label.textContent = 'עוד פעם'; btn.disabled = false; btn.hidden = false; }
    };
    tick();
  };
}
start().catch((e) => { document.querySelector('#play span').textContent = 'הדפדפן לא תומך ב־WebGL'; console.error(e); });
