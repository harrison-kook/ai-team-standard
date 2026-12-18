#!/usr/bin/env node
// 시험 문서 초안: 기준 브랜치 대비 새로 더한 테스트의 이름으로 project-docs/qa/<YYYYMMDD>-<기능ID>.md 의 시험 케이스·결과 표를 채운다.
// 테스트 소스를 정적으로 읽는다(빌드·실행 없음). 구분은 이름의 낱말로 추정하고, 사전조건·절차·입력·예상 결과는 "확인 필요"로 둔다.
// 사용법: node tools/tdd/qa-draft.cjs origin/<기본 브랜치> [--feature <기능ID>] [--append] [--date YYYY-MM-DD]
// 종료 코드: 0 정상, 1 오류(같은 파일이 있음 등), 2 사용법 오류(기능ID 가 파일 이름에 쓸 수 없는 값 포함)
//   --feature  기능ID(없으면 브랜치 이름 <접두어>/<기능ID>-<계정>-<YYMMDD> 에서)
//   --append   새 파일을 만들지 않고, 그 기능의 최신 시험 문서에 없는 테스트만 붙일 행으로 출력한다(파일은 바꾸지 않는다)
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { loadConfig, classify, matchAny } = require('./lib/tdd-config.cjs');
const { parseQaDoc, escapeCell, featureOfBranch, isSafeName } = require('./lib/qa-doc.cjs');
const { extractTests, extractTestsWithWarnings, guessKind } = require('./lib/test-names.cjs');

const QA_DIR = 'project-docs/qa';

function git(root, ...args) {
  return execFileSync('git', ['-c', 'core.quotepath=false', ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
}
const tryGit = (root, ...args) => {
  try {
    return git(root, ...args);
  } catch {
    return null;
  }
};

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 기준...HEAD 에서 더하거나 바꾼 테스트 파일(프로필 test 경로·redInclude 안): [{ file, old }] — 이름을 바꾼(R) 파일은 old 가 옛 경로 */
function changedTestFiles(root, base, config) {
  const out = git(root, 'diff', '--name-status', '-M', '--diff-filter=AMR', `${base}...HEAD`);
  return out
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => {
      const parts = l.split('\t');
      return parts[0].startsWith('R') ? { file: parts[2], old: parts[1] } : { file: parts[1], old: parts[1] };
    })
    .filter(({ file: f }) => {
      const c = classify(f, config);
      if (c.kind !== 'test') return false;
      const p = c.profile;
      return (!p.redInclude || matchAny(f, p.redInclude)) && !matchAny(f, p.redExclude || []);
    })
    .sort((a, b) => a.file.localeCompare(b.file));
}

/** 새로 더한 테스트: [{ file, t }], 기존 테스트 수, 이름을 못 뽑은 곳 [{ file, line, message }] */
function newTests(root, base, config) {
  const found = [];
  const warnings = [];
  let skipped = 0;
  for (const { file: f, old: oldPath } of changedTestFiles(root, base, config)) {
    const head = tryGit(root, 'show', `HEAD:${f}`) || '';
    const before = tryGit(root, 'show', `${base}:${oldPath}`) || '';
    const old = new Set(extractTests(before, oldPath).map((t) => t.name));
    const cur = extractTestsWithWarnings(head, f);
    for (const w of cur.warnings) warnings.push({ file: f, ...w });
    for (const t of cur.tests) {
      if (old.has(t.name)) skipped++;
      else found.push({ file: f, t });
    }
  }
  return { found, skipped, warnings };
}

const row = (cells) => `| ${cells.map(escapeCell).join(' | ')} |`;

function caseRow(id, feature, { file, t }) {
  const title = (t.doc || t.title) + (t.dynamic ? ' (동적 이름)' : '');
  const steps = '확인 필요 — 구분은 테스트 이름으로 추정했다' + (t.note ? ` / 메모: ${t.note}` : '');
  return row([id, '', feature, '', title, guessKind(t.title), '확인 필요', steps, '확인 필요', '확인 필요', `${file}::${t.name}`]);
}
const resultRow = (id) => row([id, '', '', '', '', '', '', '']);
const caseId = (feature, n) => `TC-${feature}-${String(n).padStart(3, '0')}`;

function templateText(root) {
  for (const p of [path.join(root, QA_DIR, '_template.md'), path.join(__dirname, '..', 'templates', 'project-docs', 'qa', '_template.md')]) {
    if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
  }
  throw new Error(`${QA_DIR}/_template.md 가 없습니다. /team-tdd:init-project 로 템플릿을 받으세요`);
}

/** 초안을 만든다. 파일은 쓰지 않는다(CLI 가 쓴다). */
function draft(opts) {
  const root = opts.root || process.cwd();
  const base = opts.base;
  if (!base) throw new Error('기준 브랜치가 필요합니다(예: origin/<기본 브랜치>)');
  const config = loadConfig(root);
  if (!config) throw new Error('tdd.config.json 이 없습니다');
  const branch = git(root, 'rev-parse', '--abbrev-ref', 'HEAD').trim();
  const feature = opts.feature || featureOfBranch(branch);
  if (!feature) throw new Error(`브랜치 이름(${branch})에서 기능ID 를 찾지 못했습니다(<접두어>/<기능ID>-<계정>-<YYMMDD>). --feature <기능ID> 로 주세요`);
  if (!isSafeName(feature)) {
    const from = opts.feature ? '--feature' : `브랜치 ${branch} 에서 추정`;
    const e = new Error(`기능ID "${feature}"(${from}) 는 파일 이름에 쓸 수 없습니다. 영문·숫자·. _ - 만 쓰고 .. 은 안 됩니다. --feature <기능ID> 로 주세요`);
    e.exitCode = 2;
    throw e;
  }
  const date = opts.date || today();
  const { found, skipped, warnings } = newTests(root, base, config);

  if (opts.append) {
    const dir = path.join(root, QA_DIR);
    const docs = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(`-${feature}.md`) && !f.startsWith('_')).sort() : [];
    if (!docs.length) throw new Error(`${QA_DIR} 에 ${feature} 시험 문서가 없습니다. --append 없이 새로 만드세요`);
    const name = docs[docs.length - 1];
    const doc = parseQaDoc(fs.readFileSync(path.join(dir, name), 'utf8'), name);
    const have = new Set(doc.cases.map((c) => c['자동화 테스트']));
    let n = Math.max(0, ...doc.cases.map((c) => (new RegExp(`^TC-${feature.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d{3})$`).exec(c['시험ID']) || [])[1]).filter(Boolean).map(Number));
    const add = found.filter((x) => !have.has(`${x.file}::${x.t.name}`));
    const ids = add.map(() => caseId(feature, ++n));
    const appendRows = add.length
      ? ['## 시험 케이스 에 붙일 행:', ...add.map((x, i) => caseRow(ids[i], feature, x)), '', '## 시험 결과 에 붙일 행:', ...ids.map(resultRow)].join('\n')
      : '';
    return { file: `${QA_DIR}/${name}`, feature, content: null, added: add.map((x, i) => ({ id: ids[i], file: x.file, name: x.t.name })), skipped: skipped + (found.length - add.length), appendRows, warnings };
  }

  const ids = found.map((_, i) => caseId(feature, i + 1));
  const caseRows = found.map((x, i) => caseRow(ids[i], feature, x));
  const resultRows = ids.map(resultRow);
  const head = git(root, 'rev-parse', '--short', 'HEAD').trim();
  let placeholder = 0;
  const lines = templateText(root).split(/\r?\n/);
  const out = [];
  let inFront = false;
  let frontDone = false;
  for (const l of lines) {
    if (!frontDone && l === '---') {
      inFront = !inFront;
      if (!inFront) frontDone = true;
      out.push(l);
      continue;
    }
    if (inFront) {
      if (/^title:/.test(l)) out.push(`title: ${feature} 시험`);
      else if (/^date:/.test(l)) out.push(`date: ${date}`);
      else if (/^features:/.test(l)) out.push(`features: [${feature}]`);
      else if (/^branch:/.test(l)) out.push(`branch: ${branch}`);
      else if (/^mr:/.test(l)) out.push('mr: 작성 전');
      else out.push(l);
      continue;
    }
    if (l.startsWith('| TC-<기능ID>-001 |')) {
      out.push(...(placeholder++ === 0 ? caseRows : resultRows));
      continue;
    }
    if (/^\| 기준 커밋 \|/.test(l)) {
      out.push(`| 기준 커밋 | ${head} |`);
      continue;
    }
    out.push(l);
  }
  return {
    file: `${QA_DIR}/${date.replace(/-/g, '')}-${feature}.md`,
    feature,
    content: out.join('\n'),
    added: found.map((x, i) => ({ id: ids[i], file: x.file, name: x.t.name })),
    skipped,
    appendRows: '',
    warnings,
  };
}

module.exports = { draft };

function usage() {
  console.error('사용법: node tools/tdd/qa-draft.cjs origin/<기본 브랜치> [--feature <기능ID>] [--append] [--date YYYY-MM-DD]');
  process.exit(2);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const opts = { root: process.cwd() };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--append') opts.append = true;
    else if (a === '--feature' || a === '--date') {
      if (!args[i + 1]) usage();
      opts[a.slice(2)] = args[++i];
    } else if (a.startsWith('--')) usage();
    else if (!opts.base) opts.base = a;
    else usage();
  }
  if (!opts.base) usage();
  if (opts.date && !/^\d{4}-\d{2}-\d{2}$/.test(opts.date)) usage();
  let r;
  try {
    r = draft(opts);
  } catch (e) {
    console.error('ERROR: ' + e.message);
    process.exit(e.exitCode || 1);
  }
  for (const w of r.warnings) console.error(`WARN: ${w.file}:${w.line}: ${w.message}`);
  if (opts.append) {
    if (!r.appendRows) console.log(`붙일 테스트가 없습니다(${r.file} 에 모두 있음).`);
    else console.log(`${r.file} 에 아래 행을 붙이세요(새 테스트 ${r.added.length}개). 파일은 바꾸지 않았습니다.\n\n${r.appendRows}`);
    process.exit(0);
  }
  const target = path.join(opts.root, r.file);
  if (fs.existsSync(target)) {
    console.error(`ERROR: ${r.file} 이 이미 있습니다. 덮어쓰지 않습니다. 새 테스트만 붙이려면 --append`);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, r.content);
  console.log(`만들었습니다: ${r.file} (새 테스트 ${r.added.length}개, 기존 테스트 ${r.skipped}개 제외)`);
  console.log('사전조건·시험 절차·입력 데이터·예상 결과와 구분(이름으로 추정)을 다듬고, 시험 후 결과 표를 채우세요.');
}
