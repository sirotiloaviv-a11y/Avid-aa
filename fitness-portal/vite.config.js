import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// קישורי ה-PWA מצביעים לקבצים נפרדים, ולכן לא נכנסים לגרסת הקובץ היחיד
const pwaLinks = (single) => ({
  name: 'pwa-links',
  transformIndexHtml: (html) =>
    html.replace(
      '<!--pwa-->',
      single
        ? ''
        : '<link rel="manifest" href="./manifest.webmanifest" />\n    <link rel="icon" href="./icon.svg" type="image/svg+xml" />\n    <link rel="apple-touch-icon" href="./icon-180.png" />',
    ),
});

// `build` יוצר PWA מלא; `build:single` יוצר קובץ HTML יחיד שנפתח בלחיצה כפולה.
export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    base: './',
    plugins: [react(), tailwindcss(), single && viteSingleFile(), pwaLinks(single)],
    publicDir: single ? false : 'public',
    // הגופנים מוטמעים ב-CSS כדי שה-Service Worker יצטרך לשמור רק JS ו-CSS
    build: { outDir: single ? 'dist-single' : 'dist', assetsInlineLimit: 200_000 },
  };
});
