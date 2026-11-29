import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const IGNORE_DIRS = new Set(['node_modules', '.git', 'dist', '.agents', 'StudentPlanner']);
const IGNORE_FILES = new Set(['package-lock.json', 'secret-scan.mjs']);

const SECRET_PATTERNS = [
  { name: 'OpenAI / Anthropic / OpenRouter key (sk-)', regex: /\bsk-(?:proj-|ant-|or-v1-)?[A-Za-z0-9_-]{16,}\b/g },
  { name: 'Google API key (AIza...)', regex: /\bAIza[0-9A-Za-z_-]{20,}\b/g },
  { name: 'Query-string key= parameter', regex: /[?&]key=[A-Za-z0-9_%-]{8,}/gi },
  { name: 'GitHub personal access token', regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
  { name: 'Supabase service_role reference', regex: /\bservice_role\b/gi },
  { name: 'Private key block', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
];

const findings = [];

async function scanDir(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(ROOT, full);

    if (entry.isDirectory()) {
      if (!IGNORE_DIRS.has(entry.name)) {
        await scanDir(full);
      }
      continue;
    }

    if (/^\.env(\..+)?$/i.test(entry.name) && entry.name !== '.env.example') {
      findings.push({ file: rel, line: 0, rule: 'Committed/present .env file' });
      continue;
    }

    if (IGNORE_FILES.has(entry.name)) continue;
    if (!/\.(ts|tsx|js|mjs|cjs|json|html|css|md|txt|bat|yml|yaml)$/i.test(entry.name)) continue;

    const content = await fs.readFile(full, 'utf8');
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      for (const rule of SECRET_PATTERNS) {
        rule.regex.lastIndex = 0;
        if (rule.regex.test(lines[i])) {
          // Report file & line only — never print secret values
          findings.push({ file: rel, line: i + 1, rule: rule.name });
        }
      }
    }
  }
}

await scanDir(ROOT);

if (findings.length > 0) {
  console.error('\n  SECRET SCAN FAILED — potential secrets detected:');
  for (const f of findings) {
    console.error(`  - ${f.file}${f.line ? `:${f.line}` : ''} (${f.rule})`);
  }
  console.error('\n  Remove or rotate before pushing to GitHub.\n');
  process.exit(1);
} else {
  console.log('\n  Secret scan passed: 0 exposed secrets, 0 .env files, 0 key= leaks.\n');
}
