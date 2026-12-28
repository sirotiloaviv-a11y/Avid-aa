// Runs the rigid-body simulation once and bakes it, so any frame can be drawn in any order.
import * as C from 'cannon-es';
import { EXCUSES, SLAM } from './timeline.js';

export const BLOCK_H = 1.45, BLOCK_D = 1.3, HZ = 120, SIM_END = SLAM + 3.2;
const TOWER = 7; // the first blocks stack neatly on his head

export function bake(widths) {
  const w = new C.World({ gravity: new C.Vec3(0, -26, 0) });
  w.defaultContactMaterial.friction = 0.6;
  w.defaultContactMaterial.restitution = 0.12;
  w.solver.iterations = 25;
  const floor = new C.Body({ mass: 0, shape: new C.Plane() });
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0); w.addBody(floor);
  const coin = new C.Body({ mass: 0, shape: new C.Box(new C.Vec3(1.0, 1.2, 0.65)), position: new C.Vec3(0, 1.2, 0) });
  w.addBody(coin);

  const V0 = 14, bodies = EXCUSES.map(([t, , x, z, r, , land], i) => {
    const b = new C.Body({ mass: 4, shape: new C.Box(new C.Vec3(widths[i] / 2, BLOCK_H / 2, BLOCK_D / 2)) });
    const lead = 0.35; // seconds of visible fall before the beat
    b.position.set(x, land + V0 * lead + 13 * lead * lead, z);
    b.velocity.set(0, -V0, 0);
    b.quaternion.setFromEuler(0, r * 0.8, r);
    b.linearDamping = 0.05; b.angularDamping = 0.25;
    b.start = t - lead;
    if (i < TOWER) { b.angularFactor.set(0, 0, 0); b.linearFactor.set(0, 1, 0); }
    b.on = false; return b;
  });

  const N = Math.ceil(SIM_END * HZ) + 1, data = new Float32Array(N * bodies.length * 7);
  let blown = false;
  for (let f = 0; f < N; f++) {
    const t = f / HZ;
    bodies.forEach((b) => { if (!b.on && t >= b.start) { b.on = true; w.addBody(b); } });
    if (!blown && t >= SLAM) {
      blown = true; w.removeBody(coin);
      bodies.forEach((b, i) => {
        const d = new C.Vec3(b.position.x, b.position.y * 0.55 + 0.4, b.position.z + 0.75);
        d.normalize();
        const k = 15 + (i * 7) % 6;
        const side = i < TOWER || i > 10 ? (i % 2 ? 1 : -1) : Math.sign(b.position.x); // parts like a curtain
        b.velocity.set(side * (15 + (i * 5) % 7), d.y * k * 0.7, d.z * k * 0.6 + 4 + (i % 3) * 5);
        b.angularVelocity.set(((i * 5) % 7) - 3, ((i * 3) % 7) - 3, ((i * 11) % 9) - 4);
        b.angularDamping = 0; b.collisionFilterMask = 0; // clear the frame, never land back in shot
      });
    }
    bodies.forEach((b, i) => {
      const o = (f * bodies.length + i) * 7, p = b.position, q = b.quaternion;
      data.set([p.x, b.on ? p.y : -99, p.z, q.x, q.y, q.z, q.w], o);
    });
    w.step(1 / HZ);
  }
  return { data, count: bodies.length, frames: N };
}
