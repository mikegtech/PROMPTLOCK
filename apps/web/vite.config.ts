import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const approvalDatabase = process.env.PROMPTLOCK_APPROVAL_DB;
// Setting fs.deny replaces Vite's standard deny list. Keep those protections.
const privateFiles = [
  '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
  '**/.promptlock/**', '**/*.sqlite', '**/*.sqlite-*',
];
if (approvalDatabase) {
  const filename = resolve(approvalDatabase);
  privateFiles.push(filename, `${filename}-journal`, `${filename}-wal`, `${filename}-shm`);
}

export default defineConfig({
  server: {
    host: '127.0.0.1',
    port: 3000,
    strictPort: true,
    fs: { deny: privateFiles },
  },
  preview: { host: '127.0.0.1', port: 3000, strictPort: true },
  plugins: [tanstackStart(), viteReact()],
});
