// new-project: 시험 문서 템플릿과 tools/tdd 의 시험 문서 스크립트를 함께 만든다
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { generate } = require('../plugins/team-tdd/scripts/new-project/generate.cjs');
const PLUGIN = path.resolve(__dirname, '../plugins/team-tdd');

const base = {
  projectName: 'order-portal',
  displayName: '주문 포털',
  overview: '주문 접수',
  defaultBranch: 'main',
  branchLevel: '2-3',
  idRule: '',
  db: 'none',
  docs: [{ name: '기능구성도 v0.7', purpose: '기능 목록', featureIds: true }],
  backend: { stack: 'none' },
  frontends: [{ stack: 'react', name: 'web' }],
};
const file = (result, p) => {
  const f = result.files.find((x) => x.path === p);
  assert.ok(f, `${p} 가 없다`);
  return f.content;
};

test('new-project: project-docs/qa 의 템플릿·README·qa-docs.json 을 플러그인 원본 그대로 만든다', () => {
  for (const platform of ['gitlab', 'github']) {
    const r = generate({ ...base, platform });
    for (const p of ['_template.md', 'README.md', 'qa-docs.json']) {
      assert.equal(file(r, `project-docs/qa/${p}`), fs.readFileSync(path.join(PLUGIN, 'templates/project-docs/qa', p), 'utf8'), `${platform} ${p}`);
    }
  }
});

test('new-project: tools/tdd 에 qa-draft·qa-export 와 lib(qa-doc·test-names·xlsx)를 플러그인과 똑같이 복사하고 README 에 적는다', () => {
  const r = generate(base);
  for (const [p, src] of [
    ['tools/tdd/qa-draft.cjs', 'scripts/qa-draft.cjs'],
    ['tools/tdd/qa-export.cjs', 'scripts/qa-export.cjs'],
    ['tools/tdd/lib/qa-doc.cjs', 'scripts/lib/qa-doc.cjs'],
    ['tools/tdd/lib/test-names.cjs', 'scripts/lib/test-names.cjs'],
    ['tools/tdd/lib/xlsx.cjs', 'scripts/lib/xlsx.cjs'],
  ]) {
    assert.equal(file(r, p), fs.readFileSync(path.join(PLUGIN, src), 'utf8'), p);
  }
  const readme = file(r, 'tools/tdd/README.md');
  assert.match(readme, /qa-draft\.cjs/);
  assert.match(readme, /qa-export\.cjs/);
});

test('tools/tdd 복사본은 플러그인 밖에서도 돈다: qa-draft·qa-export 는 ./lib 만 require 한다', () => {
  for (const s of ['scripts/qa-draft.cjs', 'scripts/qa-export.cjs', 'scripts/lib/qa-doc.cjs', 'scripts/lib/test-names.cjs', 'scripts/lib/xlsx.cjs']) {
    const text = fs.readFileSync(path.join(PLUGIN, s), 'utf8');
    for (const m of text.matchAll(/require\(['"]([^'"]+)['"]\)/g)) {
      const dep = m[1];
      const builtin = !dep.startsWith('.');
      if (builtin) {
        assert.ok(require('node:module').builtinModules.includes(dep.replace(/^node:/, '')), `${s}: 표준 모듈만 — ${dep}`);
        continue;
      }
      const ok = s.startsWith('scripts/lib/') ? /^\.\/[\w-]+\.cjs$/.test(dep) : /^\.\/lib\/[\w-]+\.cjs$/.test(dep);
      assert.ok(ok, `${s}: tools/tdd 에 같이 복사되는 파일만 — ${dep}`);
    }
  }
});
