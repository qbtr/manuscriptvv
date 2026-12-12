import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root = path.dirname(fileURLToPath(import.meta.url));
// Use literal replacement callbacks so dollar signs in application code stay intact.
let html = await readFile(path.join(root, 'src', 'index.html'), 'utf8');
for (const [marker, file] of [['/*__STYLES__*/','matrix.css'],['/*__CORE__*/','core.js'],['/*__JOURNAL__*/','journal-core.js'],['/*__APPEARANCE__*/','appearance.js'],['/*__APP__*/','app-v2.js']]) {
  const source = await readFile(path.join(root, 'src', file), 'utf8');
  if (/<\/script/i.test(source)) throw new Error('A source file contains a premature script closing tag.');
  html = html.replace(marker, () => source);
}
await mkdir(path.join(root, 'dist'), {recursive: true});
await writeFile(path.join(root, 'dist', 'index.html'), html, 'utf8');
await writeFile(path.join(root, 'index.html'), html, 'utf8');
console.log('Built a standalone, offline-capable HTML editor (' + Buffer.byteLength(html).toLocaleString() + ' bytes).');
