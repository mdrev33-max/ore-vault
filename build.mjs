import { build } from 'esbuild';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const bundle = await build({
  entryPoints: ['src/main.ts'], bundle: true, write: false, minify: true,
  target: 'es2022', format: 'iife', legalComments: 'inline', metafile: true,
});
const packages = new Set();
for (const input of Object.keys(bundle.metafile.inputs)) {
  const dirs = input.replaceAll('\\', '/').split('/');
  const start = dirs.lastIndexOf('node_modules') + 1;
  if (start) packages.add(dirs.slice(0, start + (dirs[start].startsWith('@') ? 2 : 1)).join('/'));
}
const licenses = [];
for (const dir of packages) {
  const files = (await readdir(dir)).filter(name => /^licen[sc]e(?:[.-]|$)/i.test(name));
  for (const file of files) licenses.push(await readFile(dir + '/' + file, 'utf8'));
}
const shell = await readFile('template.html', 'utf8');
const vaultImage = await readFile('assets/vault.webp');
const page = shell.replace('__VAULT_IMAGE__', 'data:image/webp;base64,' + vaultImage.toString('base64'));
const script = bundle.outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script');
const notices = JSON.stringify(licenses).replaceAll('<', '\\u003c');
await writeFile('index.html', page.replace('<!-- CLIENT -->', () =>
  '<script type="application/json" id="third-party-licenses">' + notices + '</script><script>' + script + '</script>'));
