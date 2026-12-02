import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const destination = process.argv[2];
if (!destination || !destination.endsWith('.zip') || process.argv.length !== 3) {
  throw new Error('Usage: node services/context-tools/build-lambda.mjs /path/to/context.zip');
}

const staging = mkdtempSync(join(tmpdir(), 'promptlock-context-'));
try {
  const sources = [
    {
      source: new URL('src/handler.ts', import.meta.url),
      destination: 'handler.mjs',
      contractImport: '../../../packages/context-contracts/src/index.ts',
    },
    {
      source: new URL('../../packages/context-contracts/src/index.ts', import.meta.url),
      destination: 'context-contracts.mjs',
    },
  ];
  for (const entry of sources) {
    let source = readFileSync(entry.source, 'utf8');
    if (entry.contractImport) {
      if (!source.includes(entry.contractImport)) throw new Error('Context contract import changed');
      source = source.replace(entry.contractImport, './context-contracts.mjs');
    }
    writeFileSync(join(staging, entry.destination), stripTypeScriptTypes(source));
  }
  copyFileSync(new URL('src/pinned-demo.json', import.meta.url), join(staging, 'pinned-demo.json'));
  const output = resolve(destination);
  execFileSync('python3', ['-m', 'zipfile', '-c', output, 'handler.mjs', 'context-contracts.mjs', 'pinned-demo.json'], {
    cwd: staging,
    stdio: 'inherit',
  });
  console.log(`Packaged the pinned synthetic context Lambda at ${output}`);
} finally {
  rmSync(staging, { recursive: true, force: true });
}
