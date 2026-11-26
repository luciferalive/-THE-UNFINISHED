import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampInt, emailOk, isUrl, len, splitList, usernameOk, validateProjectStep, type ProjectForm } from '../src/lib/validation.ts';
import { safeIlike, timeAgo, hash } from '../src/lib/utils.ts';

const base: ProjectForm = { title: 'A project', short_description: 'Ten chars or more here', description: '', category: 'software', completion: 40, technologies: '', skills: '', problems: '', abandonment_reason: '', objectives: '', mode: 'collaboration', github_url: '', website_url: '', demo_url: '', resources_summary: '', ownership_declaration: true, license: '', usage_rights: '', transfer_conditions: '' };

test('basic validators', () => {
  assert.equal(len('abc', 3, 5), true); assert.equal(len('  ab ', 3, 5), false);
  assert.equal(isUrl(''), true); assert.equal(isUrl('https://x.io'), true); assert.equal(isUrl('javascript:alert(1)'), false); assert.equal(isUrl('notaurl'), false);
  assert.equal(usernameOk('good_name1'), true); assert.equal(usernameOk('Bad Name'), false); assert.equal(usernameOk('ab'), false);
  assert.equal(emailOk('a@b.co'), true); assert.equal(emailOk('a@b'), false);
  assert.equal(clampInt(150, 0, 100), 100); assert.equal(clampInt(NaN, 0, 100), 0);
  assert.deepEqual(splitList('a, b ,a,, c'), ['a', 'b', 'c']);
});
test('step 1 and 3 validation', () => {
  assert.deepEqual(validateProjectStep(1, base), {});
  assert.ok(validateProjectStep(1, { ...base, title: 'x' }).title);
  assert.ok(validateProjectStep(1, { ...base, category: '' }).category);
  assert.ok(validateProjectStep(3, { ...base, mode: '' }).mode);
});
test('ownership declaration is mandatory', () => assert.ok(validateProjectStep(5, { ...base, ownership_declaration: false }).ownership_declaration));
test('adoption requires licence and usage rights (never assumed free)', () => {
  const a = validateProjectStep(5, { ...base, mode: 'adoption' }); assert.ok(a.license && a.usage_rights);
  assert.deepEqual(validateProjectStep(5, { ...base, mode: 'adoption', license: 'MIT', usage_rights: 'Fork and continue, keep credit.' }), {});
});
test('links validated in resources step', () => assert.ok(validateProjectStep(4, { ...base, github_url: 'ftp://x' }).github_url));
test('search input is sanitised for PostgREST filters', () => {
  assert.equal(safeIlike('a,b(c)%d_'), 'a b c  d'); assert.ok(safeIlike('x'.repeat(200)).length <= 80);
});
test('utils', () => { assert.equal(timeAgo(new Date().toISOString()), 'just now'); assert.equal(hash('a'), hash('a')); assert.notEqual(hash('a'), hash('b')); });
