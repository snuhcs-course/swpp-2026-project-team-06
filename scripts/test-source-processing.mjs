// DEV-452 AC-SRC-5/10/11: recovery actions and private incomplete-page guidance.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
const ts = createRequire(import.meta.url)('typescript');
function load(path) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  const element = (type, props) => ({ type, props });
  vm.runInNewContext(code, { exports, require: (id) => {
    if (id === 'react/jsx-runtime') return { jsx: element, jsxs: element };
    if (id === '@farmclub/ui') return { Button: 'Button', T: 'T', tokens: { color: { border: 'gray' } } };
    if (id === 'react-native') return { View: 'View' };
    throw new Error(id);
  }});
  return exports;
}
const helpers = load('../apps/producer/src/lib/sourceBatch.ts');
const item = (id, more={}) => ({ id, phase: 'EXTRACT', status: 'FAILED', error: 'REQUEST_UNCERTAIN', ...more });
test('DEV-452 AC-SRC-5: retry only unresolved reading; exclude optional assembly and permanent failures', () => {
  const run = { items: [item('a'), item('other'), item('budget', { error: 'BUDGET_EXCEEDED' }), item('auth', { error: 'PROVIDER_AUTH' }), item('skipped', { pagesSkipped: 2 }), item('assembly', { phase: 'ASSEMBLE' }), item('refine', { phase: 'REFINE' })] };
  assert.equal(JSON.stringify(helpers.readingRetryItems(run, ['a', 'budget', 'auth', 'skipped', 'assembly', 'refine']).map(i=>i.id)), '["a"]');
});
test('DEV-452 AC-SRC-5: other target gaps do not block this product, common sources do', () => {
  const review = { processingIssues: [{ itemId: 'a', targetIds: ['a'], common: false }, { itemId: 'b', targetIds: ['b'], common: false }, { itemId: 'all', targetIds: ['a', 'b'], common: true }] };
  assert.equal(JSON.stringify(helpers.processingIssues(review, 'a').map(i=>i.itemId)), '["a","all"]');
  assert.equal(helpers.processingIssues(null).length, 0);
});
test('DEV-452 AC-SRC-11: incomplete notice offers private view and explicit exclusion, never publication', () => {
  const { SourceProcessingNotice } = load('../apps/producer/src/lib/SourceProcessingNotice.tsx');
  let opened = 0;
  const tree = SourceProcessingNotice({ disabled: false, onView: ()=>opened++ });
  const nodes = n => !n || typeof n !== 'object' ? [] : Array.isArray(n) ? n.flatMap(nodes) : [n, ...nodes(n.props?.children)];
  const all = nodes(tree);
  assert.equal(tree.props.accessibilityRole, 'alert');
  assert.match(JSON.stringify(tree), /비공개로 보관/);
  assert.match(JSON.stringify(tree), /해당 자료를 첨부 목록에서 제외/);
  const buttons = all.filter(n=>n.type==='Button');
  assert.equal(buttons.length, 1);
  assert.equal(buttons[0].props.label, '미완성 초안 보기');
  buttons[0].props.onPress();
  assert.equal(opened, 1);
  assert.equal(nodes(SourceProcessingNotice({ disabled: true, onView: ()=>{} })).find(n=>n.type==='Button').props.disabled, true);
});

test('DEV-452 AC-SRC-5: failed PDF pages and skipped page count identify the needed recovery', () => {
  const { SourceProcessingNotice } = load('../apps/producer/src/lib/SourceProcessingNotice.tsx');
  const tree=SourceProcessingNotice({disabled:false,onView:()=>{},sources:[{id:'pdf',filename:'farm.pdf'}],issues:[{itemId:'failed',sourceId:'pdf',pagesSkipped:21,failedPages:[{number:3,code:'INCOMPLETE_OCR'}]}]});
  const text=JSON.stringify(tree);
  assert.match(text,/farm.pdf/);assert.match(text,/21쪽/);assert.match(text,/3/);assert.match(text,/PDF를 나눠/);assert.match(text,/글자 읽기가 끝나지/);
});
test('DEV-452 PM preview 11/29: a photo added after the run keeps the page; new material does not', () => {
  const doc = { id: 'doc', revision: 1, description: '', originalPhoto: false, status: 'PREPARED' };
  const photo = { id: 'photo', revision: 1, description: '', originalPhoto: true, status: 'PREPARED' };
  const run = { status: 'SUCCEEDED', inputs: [{ id: 'doc', revision: 1, description: '' }], items: [{ assetId: 'doc', revision: 1 }] };
  const review = { editorFields: [{ status: 'ready', field: { value: '달아요', photoAssetIds: [] } }] };
  assert.equal(helpers.canEditBatch({ sources: [doc] }, [run], [], review, undefined), true);
  assert.equal(helpers.canEditBatch({ sources: [doc, photo] }, [run], [], review, undefined), true);
  assert.equal(helpers.canEditBatch({ sources: [doc, { ...doc, id: 'doc2' }] }, [run], [], review, undefined), false);
});

// DEV-594: the reading-blocked card names each blocking material and always offers a way out.
const issue = (itemId, sourceId, more = {}) => ({ itemId, sourceId, runId: 'r', phase: 'PREPARE', status: 'FAILED', error: null, pagesSkipped: 0, targetIds: ['t'], common: true, ...more });
const sources = [{ id: 'photo', filename: 'IMG_0001.jpg' }, { id: 'pdf', filename: 'farm.pdf' }, { id: 'memo', filename: 'memo.txt' }];
test('DEV-594: a permanent failure is named with a plain reason', () => {
  const rows = helpers.unreadableMaterials([issue('i1', 'photo', { error: 'IMAGE_LIMIT' })], [], sources);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].source.filename, 'IMG_0001.jpg');
  assert.match(rows[0].reason, /크기가 커서/);
});
test('DEV-594: one row per material; materials no longer attached are left out', () => {
  const rows = helpers.unreadableMaterials([
    issue('a', 'pdf', { phase: 'EXTRACT', error: 'REQUEST_UNCERTAIN' }),
    issue('b', 'pdf', { phase: 'EXTRACT', error: 'REQUEST_UNCERTAIN' }),
    issue('c', 'memo', { phase: 'EXTRACT', error: 'REQUEST_UNCERTAIN' }),
    issue('gone', 'deleted', { error: 'INVALID_IMAGE' }),
  ], ['a', 'b', 'c'], sources);
  assert.equal(JSON.stringify(rows.map(r => r.source.id)), '["pdf","memo"]');
  assert.match(rows[1].reason, /다시 읽으면/);
  assert.equal(helpers.unreadableMaterials([issue('z', 'photo')], [], undefined).length, 0);
});
test('DEV-594: a reason the farmer can act on wins over operator-only, which wins over "read again", in any order', () => {
  const reason = (list, retry) => helpers.unreadableMaterials(list, retry, sources)[0].reason;
  const retryable = issue('r', 'pdf', { phase: 'EXTRACT', error: 'REQUEST_UNCERTAIN' });
  const operator = issue('o', 'pdf', { error: 'BUDGET_EXCEEDED' });
  const broken = issue('b', 'pdf', { error: 'INVALID_OR_ENCRYPTED_PDF' });
  for (const list of [[retryable, operator, broken], [broken, operator, retryable], [operator, broken, retryable]])
    assert.equal(reason(list, ['r']), '파일을 열지 못했어요.');
  for (const list of [[retryable, operator], [operator, retryable]])
    assert.equal(reason(list, ['r']), '운영팀 확인이 필요해요.');
});
test('DEV-594: skipped pages, changed material and operator problems get their own reasons', () => {
  const rows = helpers.unreadableMaterials([
    issue('s', 'pdf', { pagesSkipped: 3 }),
    issue('x', 'memo', { error: 'SOURCE_CHANGED' }),
    issue('y', 'photo', { error: 'BUDGET_EXCEEDED' }),
  ], [], sources);
  assert.equal(JSON.stringify(rows.map(r => r.reason)), JSON.stringify(['분량이나 크기가 커서 다 읽지 못했어요.', '자료가 바뀌어 다시 분석해야 해요.', '운영팀 확인이 필요해요.']));
});
test('DEV-594: the composer card offers removal per material and never a retry button that can only be disabled', () => {
  const src = readFileSync(new URL('../apps/producer/src/lib/NewProductComposer.tsx', import.meta.url), 'utf8');
  const card = src.slice(src.indexOf('testID="reading-blocked"'), src.indexOf('testID="sale-settings-missing"'));
  assert.match(card, /label="이 자료 빼기"/);
  assert.match(card, /readingRetries\.length \? \(\s*<Button compact variant="outline" label="다 못 읽은 부분 다시 읽기"/);
  assert.doesNotMatch(card, /!readingRetries\.length/);
  assert.match(src, /removeUnreadable = \(source: SourceAsset\) =>\s*mutate\(async \(\) => \{\s*if \(editorDirty && !\(await saveEditorFirst\(\)\)\)/);
});
test('DEV-594: the thumbnail uses the light copy when prepared, the uploaded photo when not, and the file kind otherwise', () => {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL('../apps/producer/src/lib/UnreadableThumb.tsx', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, require: (id) => ({ 'react/jsx-runtime': { jsx: () => null, jsxs: () => null }, '@farmclub/api': {}, '@farmclub/ui': { tokens: { color: {} } }, react: {}, 'react-native': {}, './sourcePhoto': {} })[id] ?? (() => { throw new Error(id); })() });
  const from = exports.unreadableThumbSource;
  assert.equal(from({ mime: 'image/jpeg', pageCount: 0 }), 'original');
  assert.equal(from({ mime: 'image/heic', pageCount: 0 }), 'original');
  assert.equal(from({ mime: 'image/jpeg', pageCount: 1 }), 'copy');
  assert.equal(from({ mime: 'image/jpeg', pageCount: 0, productPhoto: { uri: '/photos/a.jpg' } }), 'copy');
  assert.equal(from({ mime: 'application/pdf', pageCount: 3 }), 'copy');
  assert.equal(from({ mime: 'application/pdf', pageCount: 0 }), 'none');
  assert.equal(from({ mime: 'text/plain', pageCount: 1 }), 'none');
});
