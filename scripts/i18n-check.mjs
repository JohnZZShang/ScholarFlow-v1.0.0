import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.cwd(), 'web', 'src');
const files = [];
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'i18n') continue;
      walk(full);
    } else if (/\.(jsx?|tsx?)$/.test(entry.name)) files.push(full);
  }
};
walk(ROOT);

const keys = new Set();
const literal = /t\(\s*(['"])((?:\\.|(?!\1)[^\\])*?)\1/g;
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  for (const match of text.matchAll(literal)) {
    const key = match[2].replace(/\\'/g, "'").replace(/\\"/g, '"');
    if (/[\u4e00-\u9fa5]/.test(key)) keys.add(key);
  }
}

const catalog = new Set();
const en = fs.readFileSync(path.join(ROOT, 'i18n.en.js'), 'utf8');
for (const match of en.matchAll(/^\s*(?:'([^']+)'|"([^"]+)"|([\u4e00-\u9fa5A-Za-z_$][^:]*?))\s*:/gm)) {
  catalog.add((match[1] || match[2] || match[3] || '').trim());
}
const partsDir = path.join(ROOT, 'i18n', 'parts');
for (const name of fs.readdirSync(partsDir)) {
  if (!name.endsWith('.json')) continue;
  const data = JSON.parse(fs.readFileSync(path.join(partsDir, name), 'utf8'));
  for (const key of Object.keys(data)) catalog.add(key);
}

const missing = [...keys].filter((k) => !catalog.has(k)).sort();
const unused = [...catalog].filter((k) => /[\u4e00-\u9fa5]/.test(k) && !keys.has(k)).sort();

console.log(`used keys: ${keys.size}`);
console.log(`catalog keys (incl. common): ${catalog.size}`);
console.log(`missing: ${missing.length}`);
for (const key of missing.slice(0, 60)) console.log('  -', key);
console.log(`unused Chinese keys: ${unused.length}`);
for (const key of unused.slice(0, 30)) console.log('  ·', key);
if (missing.length) process.exitCode = 1;
