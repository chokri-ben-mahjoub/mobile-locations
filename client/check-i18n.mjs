// Arrête la construction si un texte affiché ou un message du serveur n'est pas traduit en arabe et en anglais.
import fs from 'node:fs';
import path from 'node:path';
import { parseAst } from 'rolldown/parseAst';

const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const parse = (file) => parseAst(fs.readFileSync(file, 'utf8'), { lang: file.endsWith('x') ? 'tsx' : 'ts' });
const visit = (node, found) => {
  if (!node || typeof node.type !== 'string') return;
  found(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => visit(child, found));
    else if (value && typeof value === 'object') visit(value, found);
  }
};

const keys = new Set();
const collect = (a) => {
  if (a?.type === 'Literal' && typeof a.value === 'string') keys.add(a.value);
  if (a?.type === 'ConditionalExpression') { collect(a.consequent); collect(a.alternate); }
};
for (const file of walk('src').filter((f) => /\.tsx?$/.test(f))) {
  visit(parse(file), (n) => { if (n.type === 'CallExpression' && n.callee.name === 't') collect(n.arguments[0]); });
}
// Vercel ne reçoit que le dossier client : les messages du serveur sont contrôlés en local et sur GitHub.
if (fs.existsSync('../server/src')) {
  for (const file of walk('../server/src').filter((f) => !f.includes(`${path.sep}db${path.sep}`))) {
    const code = fs.readFileSync(file, 'utf8');
    // Tout texte entre apostrophes qui commence par une majuscule et finit par un point est un message.
    for (const m of code.matchAll(/'([A-ZÉÀ0-9][^'\n]*\.)'/g)) keys.add(m[1]);
  }
}

let failed = false;
for (const lang of ['ar', 'en']) {
  const translated = new Set();
  visit(parse(`src/${lang}.ts`), (n) => { if (n.type === 'Property') translated.add(n.key.value); });
  const missing = [...keys].filter((key) => !translated.has(key));
  if (missing.length) { console.error(`Traductions manquantes (${lang}) :\n${missing.join('\n')}`); failed = true; }
}
if (failed) process.exit(1);
console.log(`Traductions complètes (${keys.size} textes, arabe et anglais).`);
