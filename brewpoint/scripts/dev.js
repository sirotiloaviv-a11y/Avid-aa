// Runs the API (restarting on change) and the Vite dev server together.
import { spawn } from 'node:child_process';

const run = (args, env) => spawn(process.execPath, args, { stdio: 'inherit', env: { ...process.env, ...env } });
const children = [
  run(['--watch', 'server/index.js'], { PORT: '3001' }),
  run(['node_modules/vite/bin/vite.js']),
];
const stop = () => children.forEach((c) => c.kill());
children.forEach((c) => c.on('exit', () => { stop(); process.exit(); }));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
