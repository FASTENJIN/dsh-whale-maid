import { readFile, stat } from 'node:fs/promises';
import assert from 'node:assert/strict';

const root = new URL('../', import.meta.url);
const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
const iconUrl = new URL(pkg.icon, root);
assert(iconUrl.href.startsWith(root.href), 'Icon must be inside the package');
const info = await stat(iconUrl);
assert(info.size <= 256 * 1024, `Plugin icon exceeds host limit: ${info.size} bytes`);
const icon = await readFile(iconUrl);
assert.equal(icon.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Expected a PNG icon');
assert(pkg.files.includes(pkg.icon.replace(/^\.\//, '')), 'Plugin icon must ship in the package');
console.log(`Metadata OK: PNG icon ${Math.ceil(info.size / 1024)} KiB / 256 KiB`);
