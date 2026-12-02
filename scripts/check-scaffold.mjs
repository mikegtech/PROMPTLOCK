import { existsSync, readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
const paths=['README.md','AGENTS.md','knowledge/architecture/context-flow.md','runbooks/troubleshooting/synthetic-incident.md','.ai/knowledge-sets/core.yaml','.ai/profiles/managed-agent-engineer.json','.ai/mcp/requirements.yaml','operations/manifest.yaml','operations/ingestion.yaml','services/context-tools/tools.json'];
for(const path of paths) assert.ok(existsSync(path),`Missing ${path}`);
const readme=readFileSync('README.md','utf8');
assert.match(readme,/BMA/);assert.match(readme,/AgentCore Gateway/);
const mcp=readFileSync('.ai/mcp/requirements.yaml','utf8');
assert.match(mcp,/2025-03-26/);
console.log('Scaffold convention checks passed:',paths.length,'files');
