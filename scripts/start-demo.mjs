import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const local = join(root, '.promptlock');
mkdirSync(local, { recursive: true, mode: 0o700 });
const key = join(local, 'approval-key');
if (!process.env.PROMPTLOCK_APPROVAL_SECRET) {
  try {
    writeFileSync(key, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
}
const generatedToken = !process.env.PROMPTLOCK_OPERATOR_TOKEN;
const operatorToken = process.env.PROMPTLOCK_OPERATOR_TOKEN || randomBytes(24).toString('hex');
const env = {
  ...process.env,
  PROMPTLOCK_ROOT: root,
  PROMPTLOCK_APPROVAL_DB: resolve(root, process.env.PROMPTLOCK_APPROVAL_DB || '.promptlock/approvals.sqlite'),
  PROMPTLOCK_APPROVAL_SECRET: process.env.PROMPTLOCK_APPROVAL_SECRET || readFileSync(key, 'utf8'),
  PROMPTLOCK_OPERATOR_TOKEN: operatorToken,
};
if (generatedToken) console.log(`Local operator token: ${operatorToken}`);

const packageManager = process.env.npm_execpath;
if (!packageManager) throw new Error('Start the demo with pnpm dev');
const args = ['--filter', '@promptlock/web', 'dev', ...process.argv.slice(2)];
const isJavaScript = /\.(?:c|m)?js$/.test(packageManager);
const child = spawn(isJavaScript ? process.execPath : packageManager, isJavaScript ? [packageManager, ...args] : args, {
  cwd: root, env, stdio: 'inherit',
});
child.on('exit', (code) => { process.exitCode = code ?? 1; });
