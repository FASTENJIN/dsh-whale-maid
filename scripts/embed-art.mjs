import { readFile, writeFile } from 'node:fs/promises';

const client = new URL('../lib/client.js', import.meta.url);
const art = await readFile(new URL('../assets/whale-maid-hd.webp', import.meta.url));
const source = await readFile(client, 'utf8');
if (!/const MASCOT_ART = "[^"]*";/.test(source)) throw new Error('Mascot marker missing');
await writeFile(client, source.replace(/const MASCOT_ART = "[^"]*";/,
  `const MASCOT_ART = "data:image/webp;base64,${art.toString('base64')}";`));
console.log(`Embedded mascot: ${Math.round(art.length / 1024)} KB`);
