// Bundles everything (three.js, physics, fonts) into one offline HTML file.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';

const font = (s) => readFileSync(`node_modules/@fontsource/karantina/files/karantina-${s}-700-normal.woff2`).toString('base64');
const out = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false });
const js = out.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const html = readFileSync('src/page.html', 'utf8')
  .replace('%HEB%', () => font('hebrew'))
  .replace('%LAT%', () => font('latin'))
  .replace('%JS%', () => js);
writeFileSync('index.html', html);
console.log('index.html', (html.length / 1024).toFixed(0) + 'KB');
