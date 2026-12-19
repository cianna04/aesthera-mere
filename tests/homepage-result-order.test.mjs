import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
const projectRoot = fileURLToPath(new URL('..', import.meta.url));

function load(relative) {
  const source = fs.readFileSync(path.join(projectRoot, relative), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const exports = {};
  new Function('require', 'exports', code)((name) => name.startsWith('@/') ? load(`${name.slice(2)}.ts`) : (() => { throw new Error(`Unexpected test import: ${name}`); })(), exports);
  return exports;
}
const { saveHomepageResultOrder } = load('lib/save-homepage-result-order.ts');
const { homepageOrderReferences, isHomepageOrder } = load('lib/homepage-result-order.ts');
const fixture = () => ['aa', 'bb', 'cc'].map((id, index) => ({ id, title: id, source_pages: [], label_evidence: '', is_published: true,
  photos: [{ before: `/${id}-before`, after: `/${id}-after`, view: 'Front', showOnHomepage: true, homepageOrder: index + 1 },
    { before: `/${id}-other-before`, after: `/${id}-other-after`, view: 'Side', showOnHomepage: false }],
}));
const refs = (rows) => homepageOrderReferences(rows.map((row) => ({ ...row, isPublished: row.is_published })));

function database(rows, options = {}) {
  const state = structuredClone(rows);
  let failed = false;
  return { state, from() {
    const filters = [];
    let update;
    const query = {
      select() { return query; }, order() { return query; },
      update(value) { update = value; return query; },
      eq(key, value) { filters.push([key, value]); return query; },
      async maybeSingle() {
        const row = state.find((item) => filters.every(([key, value]) => key === 'photos'
          ? JSON.stringify(item.photos) === value : item[key] === value));
        if (update && row && row.id === options.failId && !failed) {
          failed = true;
          if (options.concurrentEdit) state[0].photos[0].view = 'Edited by another editor';
          return { data: null, error: { message: 'Test failure' } };
        }
        if (!row) return { data: null, error: null };
        if (update) row.photos = structuredClone(update.photos);
        return { data: structuredClone(row), error: null };
      },
      then(resolve, reject) { return Promise.resolve({ data: structuredClone(state), error: null }).then(resolve, reject); },
    };
    return query;
  } };
}

test('validates complete unique comparison references', () => {
  const order = refs(fixture());
  assert.equal(isHomepageOrder(order), true);
  assert.equal(isHomepageOrder([order[0], order[0]]), false);
  assert.equal(isHomepageOrder([{ ...order[0], photoIndex: -1 }]), false);
  assert.equal(isHomepageOrder([]), false);
});

test('saves the complete order while preserving photo data, selection, publication, and gallery order', async () => {
  const rows = fixture(), db = database(rows), before = refs(rows), order = [before[2], before[0], before[1]];
  const result = await saveHomepageResultOrder(db, order, before);
  assert.equal(result.status, 200);
  assert.deepEqual(refs(db.state), order);
  assert.deepEqual(db.state.map((row) => row.id), rows.map((row) => row.id));
  for (let i = 0; i < rows.length; i++) {
    assert.equal(db.state[i].is_published, rows[i].is_published);
    assert.deepEqual({ ...db.state[i].photos[0], homepageOrder: 0 }, { ...rows[i].photos[0], homepageOrder: 0 });
    assert.deepEqual(db.state[i].photos[1], rows[i].photos[1]);
  }
});

test('rejects stale, incomplete, duplicated, and changed photo references before writing', async () => {
  const rows = fixture(), before = refs(rows);
  for (const [order, previous, status] of [
    [[...before].reverse(), [...before].reverse(), 409],
    [before.slice(1), before, 400],
    [[before[0], before[0], before[2]], before, 400],
    [[{ ...before[0], before: '/replacement' }, ...before.slice(1)], before, 400],
  ]) {
    const db = database(rows);
    assert.equal((await saveHomepageResultOrder(db, order, previous)).status, status);
    assert.deepEqual(db.state, rows);
  }
});

test('restores earlier writes if a later group fails to save', async () => {
  const rows = fixture(), db = database(rows, { failId: 'cc' }), before = refs(rows);
  const result = await saveHomepageResultOrder(db, [...before].reverse(), before);
  assert.equal(result.status, 409);
  assert.deepEqual(db.state, rows);
});

test('rollback never overwrites a newer edit made by another editor', async () => {
  const rows = fixture(), db = database(rows, { failId: 'cc', concurrentEdit: true }), before = refs(rows);
  const result = await saveHomepageResultOrder(db, [...before].reverse(), before);
  assert.equal(result.status, 409);
  assert.match(result.error, /Another editor/);
  assert.equal(db.state[0].photos[0].view, 'Edited by another editor');
});

test('selected drafts can be arranged without being published', async () => {
  const rows = fixture();
  rows[1].is_published = false;
  const allRefs = homepageOrderReferences(rows.map((row) => ({ ...row, isPublished: row.is_published })), true);
  assert.equal(allRefs.length, 3);
  assert.equal(refs(rows).length, 2);
  const db = database(rows), order = [...allRefs].reverse();
  assert.equal((await saveHomepageResultOrder(db, order, allRefs)).status, 200);
  assert.deepEqual(homepageOrderReferences(db.state.map((row) => ({ ...row, isPublished: row.is_published })), true), order);
  assert.equal(db.state[1].is_published, false);
  assert.deepEqual(refs(db.state), [order[0], order[2]]);
});

test('an entirely draft homepage selection can still be arranged', async () => {
  const rows = fixture().map((row) => ({ ...row, is_published: false }));
  const before = homepageOrderReferences(rows.map((row) => ({ ...row, isPublished: false })), true);
  const db = database(rows);
  assert.equal((await saveHomepageResultOrder(db, [...before].reverse(), before)).status, 200);
  assert.deepEqual(refs(db.state), []);
  assert.ok(db.state.every((row) => row.is_published === false));
});
