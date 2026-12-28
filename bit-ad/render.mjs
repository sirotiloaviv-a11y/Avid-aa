// Renders bit-ad.mp4 frame by frame. Needs playwright (with chromium) and ffmpeg.
//   node render.mjs                  full video
//   node render.mjs --stills 1,5,10  PNG stills into ./stills
import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(execSync('npm root -g').toString().trim(), 'playwright')); }
const FPS = 30, WORKERS = 4;
const url = pathToFileURL(path.resolve('index.html')).href;
const open = async () => {
  const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  page.on('pageerror', (e) => console.error(e)); page.on('console', (m) => m.type() === 'error' && console.error(m.text()));
  await page.goto(url); await page.waitForFunction(() => window.__ad, null, { timeout: 120000 });
  return { browser, page };
};
const shot = async (page, t, type) => Buffer.from(await page.evaluate(([t, type]) => {
  window.__ad.frame(t); return document.getElementById('c').toDataURL(type, 0.96).split(',')[1];
}, [t, type]), 'base64');

const i = process.argv.indexOf('--stills');
if (i > 0) {
  mkdirSync('stills', { recursive: true });
  const { browser, page } = await open();
  for (const t of process.argv[i + 1].split(',')) writeFileSync(`stills/${t.padStart(5, '0')}.png`, await shot(page, +t, 'image/png'));
  await browser.close();
} else {
  const dir = path.join(tmpdir(), 'bit-ad-frames'); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
  let next = 0, total = 0;
  await Promise.all(Array.from({ length: WORKERS }, async (_, w) => {
    const { browser, page } = await open();
    if (w === 0) writeFileSync(path.join(dir, 'a.wav'), Buffer.from(await page.evaluate(() => window.__ad.wav()), 'base64'));
    total = Math.round(await page.evaluate(() => window.__ad.duration) * FPS);
    while (next < total) { const n = next++; writeFileSync(path.join(dir, `${String(n).padStart(5, '0')}.jpg`), await shot(page, n / FPS, 'image/jpeg')); if (n % 60 === 0) console.log(`${n}/${total}`); }
    await browser.close();
  }));
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', FPS, '-i', path.join(dir, '%05d.jpg'), '-i', path.join(dir, 'a.wav'),
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', 'bit-ad.mp4'], { stdio: 'inherit' });
  const code = await new Promise((r) => ff.on('close', r)); rmSync(dir, { recursive: true, force: true });
  if (code) process.exit(code); console.log('bit-ad.mp4');
}
