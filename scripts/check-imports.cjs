// Verifies that every local import resolves to a file and that each named import is actually exported there.
// (Cheap static check usable without installing dependencies.)
const ts = require(process.env.TS_PATH || 'typescript'); const fs = require('fs'); const path = require('path');
const files = []; (function w(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (['node_modules', '.next', '.git'].includes(f)) continue; const s = fs.statSync(p); if (s.isDirectory()) w(p); else if (/\.(ts|tsx)$/.test(f)) files.push(p); } })('.');
const exportsOf = (f) => { const src = ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), 99, true, f.endsWith('x') ? 4 : 3); const out = new Set(); let def = false;
  src.forEachChild((n) => { const mods = (ts.canHaveModifiers(n) ? ts.getModifiers(n) : []) || []; const ex = mods.some((m) => m.kind === ts.SyntaxKind.ExportKeyword); const isDef = mods.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);
    if (ex && isDef) def = true;
    else if (ex) { if (n.name) out.add(n.name.text); if (n.declarationList) n.declarationList.declarations.forEach((d) => d.name.elements ? d.name.elements.forEach((e) => out.add(e.name.text)) : out.add(d.name.text)); }
    if (ts.isExportAssignment(n)) def = true; if (ts.isExportDeclaration(n) && n.exportClause && n.exportClause.elements) n.exportClause.elements.forEach((e) => out.add(e.name.text)); });
  return { out, def }; };
const resolve = (from, spec) => { const base = spec.startsWith('@/') ? path.join('src', spec.slice(2)) : path.resolve(path.dirname(from), spec); for (const e of ['.ts', '.tsx', '/index.ts', '/index.tsx', '']) if (fs.existsSync(base + e) && fs.statSync(base + e).isFile()) return base + e; return null; };
let bad = 0;
for (const f of files) { const src = ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), 99, true, f.endsWith('x') ? 4 : 3);
  src.forEachChild((n) => { if (!ts.isImportDeclaration(n)) return; const spec = n.moduleSpecifier.text; if (!(spec.startsWith('@/') || spec.startsWith('.'))) return;
    if (spec.endsWith('.css')) return; const t = resolve(f, spec); if (!t) { console.log(`${f}: cannot resolve ${spec}`); bad++; return; }
    const ex = exportsOf(t); const c = n.importClause; if (!c) return;
    if (c.name && !ex.def) { console.log(`${f}: ${spec} has no default export`); bad++; }
    if (c.namedBindings && ts.isNamedImports(c.namedBindings)) for (const e of c.namedBindings.elements) { const nm = (e.propertyName || e.name).text; if (!ex.out.has(nm)) { console.log(`${f}: '${nm}' is not exported by ${spec}`); bad++; } } }); }
console.log(`${files.length} files checked, ${bad} import problems`); process.exit(bad ? 1 : 0);
