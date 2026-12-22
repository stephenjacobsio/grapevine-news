import { spawn } from 'node:child_process';

const commands = [
  ['--env-file-if-exists=.env', 'server.js', '--dev'],
  ['node_modules/vite/bin/vite.js', '--config', 'client/vite.config.mjs', ...process.argv.slice(2)],
];
const children = commands.map(args => spawn(process.execPath, args, { stdio: 'inherit' }));
let stopping = false;

function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
for (const child of children) {
  child.on('error', () => stop(1));
  child.on('exit', code => stop(code ?? 1));
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
