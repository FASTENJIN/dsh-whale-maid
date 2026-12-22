import { readFile, writeFile } from 'node:fs/promises';
const base = new URL('../', import.meta.url);
const path = new URL('lib/client.js', base);
let source = await readFile(path, 'utf8');
for (const [name, file] of [['runtime','src/companion.js'],['style','src/companion.css']]) {
  const start = `/* companion-${name}:start */`, end = `/* companion-${name}:end */`;
  const content = await readFile(new URL(file, base), 'utf8');
  const a = source.indexOf(start), b = source.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error('Build marker missing: ' + name);
  source = source.slice(0,a + start.length) + '\n' + content + '\n' + source.slice(b);
}
await writeFile(path, source);
console.log('Embedded companion runtime and styles.');
