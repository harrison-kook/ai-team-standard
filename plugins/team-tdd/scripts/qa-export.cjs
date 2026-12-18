#!/usr/bin/env node
// 시험 문서(project-docs/qa/*.md)를 모아 제출용 엑셀 두 파일(시험 절차서·시험 결과서)을 만든다. --check 는 형식 검사만.
// 표지·개정 이력은 project-docs/qa/qa-docs.json, 인자가 덮어쓴다. 값이 없으면 <사업명> 같은 자리표시자를 넣고 경고한다.
// 사용법: node tools/tdd/qa-export.cjs [--version 1.0] [--out local/qa-export] [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--features OR1,OR2]
//         [--project-name …] [--organization …] [--author …] [--reviewer …] [--doc-number …] [--date YYYY-MM-DD] [--check]
// 종료 코드: 0 정상, 1 형식 오류(파일을 쓰지 않는다), 2 사용법 오류, 3 파일 쓰기 실패(두 파일 모두 바꾸지 않는다)
'use strict';
const fs = require('fs');
const path = require('path');
const { loadQaDocs, aggregate, isSafeName, stripBom, splitIds } = require('./lib/qa-doc.cjs');
const { buildXlsx } = require('./lib/xlsx.cjs');

const QA_DIR = 'project-docs/qa';
const PLACEHOLDER_RE = /<[^<>\s][^<>]*>/;

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 표지 정보: qa-docs.json + 인자. { cover, warnings } */
function loadCover(dir, args = {}) {
  const warnings = [];
  const file = path.join(dir, 'qa-docs.json');
  let j = {};
  if (fs.existsSync(file)) {
    try {
      j = JSON.parse(stripBom(fs.readFileSync(file, 'utf8')));
    } catch (e) {
      throw new Error(`${QA_DIR}/qa-docs.json 을 읽을 수 없습니다(JSON 형식 오류): ${e.message}`);
    }
    if (j === null || typeof j !== 'object' || Array.isArray(j)) throw new Error(`${QA_DIR}/qa-docs.json 형식 오류: 최상위는 { "projectName": …, … } 같은 객체여야 합니다`);
  } else warnings.push(`${QA_DIR}/qa-docs.json 이 없어 표지에 자리표시자를 넣었습니다(템플릿은 /team-tdd:init-project 로 받는다)`);
  const pick = (k, def) => (args[k] !== undefined && args[k] !== '' ? args[k] : j[k] !== undefined && j[k] !== '' ? j[k] : def);
  const docBase = args.docNumber;
  const dn = docBase ? { procedure: `${docBase}-TP`, result: `${docBase}-TR` } : { procedure: '<문서 번호>-TP', result: '<문서 번호>-TR', ...(j.docNumber || {}) };
  const cover = {
    projectName: pick('projectName', '<사업명>'),
    organization: pick('organization', '<작성 기관>'),
    docNumber: dn,
    version: String(pick('version', '1.0')),
    author: pick('author', '<작성자>'),
    reviewer: pick('reviewer', '<확인자>'),
    date: args.date || today(),
  };
  cover.revisions =
    Array.isArray(j.revisions) && j.revisions.length
      ? j.revisions
      : [{ version: cover.version, date: cover.date, description: '최초 작성', author: cover.author, reviewer: cover.reviewer }];
  if (fs.existsSync(file)) {
    const left = [
      ['사업명', cover.projectName],
      ['작성 기관', cover.organization],
      ['문서 번호', cover.docNumber.procedure + cover.docNumber.result],
      ['작성자', cover.author],
      ['확인자', cover.reviewer],
    ]
      .filter(([, v]) => PLACEHOLDER_RE.test(String(v)))
      .map(([k]) => k);
    if (left.length) warnings.push(`표지에 자리표시자가 남았습니다: ${left.join(', ')} (${QA_DIR}/qa-docs.json 또는 인자로 채우세요)`);
    const cols = { version: '버전', date: '일자', description: '내용', author: '작성자', reviewer: '확인자' };
    const revLeft = [];
    (Array.isArray(j.revisions) ? j.revisions : []).forEach((r, i) => {
      for (const [k, label] of Object.entries(cols)) {
        const v = String((r || {})[k] === undefined ? '' : r[k]);
        if (/YYYY-MM-DD/.test(v) || PLACEHOLDER_RE.test(v)) revLeft.push(`${i + 1}행 ${label}(${v})`);
      }
    });
    if (revLeft.length) warnings.push(`개정 이력에 YYYY-MM-DD·자리표시자가 남았습니다: ${revLeft.join(', ')} (${QA_DIR}/qa-docs.json 의 revisions 를 채우세요)`);
  }
  return { cover, warnings };
}

const H = (v) => ({ v, s: 'header' });
const B = (v) => ({ v: v === null || v === undefined ? '' : v, s: 'body' });
const L = (v) => ({ v, s: 'label' });
const N = (v) => ({ v, s: 'number' });
const T = (v) => ({ v, s: 'title' });
const RATE = (r) => (r === null ? B('해당 없음') : { v: r, s: 'percent' });
const colLetter = (n) => String.fromCharCode(64 + n); // 26열 이하

function coverSheet(cover, docName, docNumber) {
  return {
    name: '표지',
    columns: [18, 60],
    rows: [
      ['<로고>'],
      [],
      [T(cover.projectName)],
      [T(docName)],
      [],
      [L('사업명'), B(cover.projectName)],
      [L('문서명'), B(docName)],
      [L('문서 번호'), B(docNumber)],
      [L('버전'), B(cover.version)],
      [L('작성일'), B(cover.date)],
      [L('작성자'), B(cover.author)],
      [L('확인자'), B(cover.reviewer)],
      [L('작성 기관'), B(cover.organization)],
    ],
    merges: ['A3:B3', 'A4:B4'],
  };
}

function revisionSheet(cover) {
  return {
    name: '개정 이력',
    columns: [10, 14, 50, 16, 16],
    rows: [
      [T('개정 이력')],
      [],
      ['버전', '일자', '내용', '작성자', '확인자'].map(H),
      ...cover.revisions.map((r) => [r.version, r.date, r.description, r.author, r.reviewer].map((v) => B(String(v === undefined ? '' : v)))),
    ],
    freeze: 3,
  };
}

/** 표 시트: 제목, 빈 줄, 머리글(3행), 데이터. 머리글 고정·자동 필터·가로 인쇄 */
function tableSheet(name, columns, headers, rows) {
  const last = 3 + rows.length;
  return {
    name,
    columns,
    rows: [[T(name)], [], headers.map(H), ...rows],
    freeze: 3,
    autoFilter: `A3:${colLetter(headers.length)}${last}`,
    landscape: true,
  };
}

/** 문서들의 시험 환경 표를 합친다(항목마다 서로 다른 값은 모두) */
function mergedEnv(docs) {
  const map = new Map();
  for (const d of docs) {
    for (const e of d.env || []) {
      const k = e['항목'];
      const v = String(e['값'] || '').trim().replace(/\s+/g, ' '); // 공백만 다른 값은 같은 값
      if (!map.has(k)) map.set(k, []);
      if (v && !PLACEHOLDER_RE.test(v) && !map.get(k).includes(v)) map.get(k).push(v);
    }
  }
  return [...map].filter(([, v]) => v.length).map(([k, v]) => `${k}: ${v.join(' / ')}`).join('\n');
}

/** 시험 결과서 "격리 검사" 시트: 문서당 한 행(문서·기능ID·명령·판정·HEAD·기준·원문) */
function isolationSheet(docs) {
  const headers = ['문서', '기능ID', '명령', '판정', 'HEAD', '기준', '원문'];
  const verdict = (v) => ({ v, s: v === 'PASS' ? 'pass' : v === 'FAIL' || v === 'ERROR' ? 'fail' : 'body' });
  const rows = docs.map((d) => {
    const x = d.isolation || { command: '', verdict: '', head: '', base: '', raw: '' };
    return [B(d.file), B((d.meta.features || []).join(', ')), B(x.command), verdict(x.verdict), B(x.head), B(x.base), B(x.raw)];
  });
  return tableSheet('격리 검사', [22, 12, 40, 8, 12, 24, 60], headers, rows.length ? rows : [[B('해당 없음')]]);
}

/** 집계 결과와 표지 정보로 두 통합 문서 정의를 만든다 */
function buildWorkbooks(agg, cover, docs = []) {
  // 범위: 기능ID 칸을 나눠 중복 없이 정렬, 빈 칸이 있으면 끝에 "공통"
  const features = [...new Set(agg.cases.flatMap((c) => splitIds(c['기능ID'])))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (agg.cases.some((c) => !splitIds(c['기능ID']).length)) features.push('공통');
  const caseCols = ['시험ID', '요구사항ID', '기능ID', '화면ID', '시험 항목', '구분', '사전조건', '시험 절차', '입력 데이터', '예상 결과', '자동화 테스트'];
  const overview = {
    name: '시험 개요',
    columns: [16, 90],
    rows: [
      [T('시험 개요')],
      [],
      [L('목적'), B('기능 단위 시험(단위시험)으로 구현이 명세·결정대로 동작하는지 확인한다.')],
      [L('범위'), B(`기능ID: ${features.join(', ') || '없음'}\n시험 케이스 ${agg.cases.length}건`)],
      [L('시험 환경'), B(mergedEnv(docs) || '확인 필요')],
      [L('진입 기준'), B('테스트(test:) 커밋을 구현 전에 리뷰했고, 테스트 격리 검사(check-test-isolation)를 통과했다.')],
      [L('종료 기준'), B('모든 시험 케이스에 판정(Pass·Fail·N/A)이 있고, Fail 은 결함으로 등록했으며, QA 리뷰의 Must 지적이 남아 있지 않다.')],
      [L('판정 기준'), B('Pass: 실제 결과가 예상 결과와 같다\nFail: 실제 결과가 예상 결과와 다르다(결함ID 필수)\nN/A: 이번 범위에서 시험하지 않는다(사유는 실제 결과에)\n빈칸: 미시험')],
    ],
  };
  const caseSheet = tableSheet(
    '시험 케이스',
    [13, 12, 10, 12, 30, 8, 24, 36, 24, 30, 40, 22],
    [...caseCols, '출처'],
    agg.cases.map((c) => [...caseCols.map((k) => B(c[k])), B(c.source)]),
  );
  // 요구사항 추적: (요구사항ID, 기능ID) 묶음
  const trace = new Map();
  for (const c of agg.cases) {
    const key = `${c['요구사항ID'] || '(없음)'}\u0000${c['기능ID']}`;
    if (!trace.has(key)) trace.set(key, []);
    trace.get(key).push(c['시험ID']);
  }
  const traceSheet = tableSheet(
    '요구사항 추적',
    [16, 12, 30, 8],
    ['요구사항ID', '기능ID', '시험ID', '건수'],
    trace.size ? [...trace].map(([k, ids]) => { const [req, f] = k.split('\u0000'); return [B(req), B(f), B(ids.join('\n')), N(ids.length)]; }) : [[B('해당 없음')]],
  );

  const s = agg.summary;
  const sev = ['상', '중', '하'].map((lv) => {
    const list = agg.defects.filter((d) => d['심각도'] === lv);
    const by = (st) => list.filter((d) => d['상태'] === st).length;
    return [B(lv), N(by('열림')), N(by('조치')), N(by('종료')), N(list.length)];
  });
  const summary = {
    name: '결과 요약',
    columns: [14, 10, 10, 10, 10, 10, 10],
    rows: [
      [T('결과 요약')],
      [],
      [H('구분'), H('건수')],
      [L('전체'), N(s.total)],
      [L('Pass'), N(s.pass)],
      [L('Fail'), N(s.fail)],
      [L('N/A'), N(s.na)],
      [L('미시험'), N(s.untested)],
      [L('통과율'), RATE(s.rate)],
      ['통과율 = Pass ÷ (전체 − N/A). 미시험은 분모에 포함한다.'],
      [`격리 검사: 문서 ${docs.length}개 중 PASS ${docs.filter((d) => d.isolation && d.isolation.verdict === 'PASS').length} (시트 "격리 검사")`],
      [],
      ['기능ID', '전체', 'Pass', 'Fail', 'N/A', '미시험', '통과율'].map(H),
      ...agg.byFeature.map((f) => [B(f.feature), N(f.total), N(f.pass), N(f.fail), N(f.na), N(f.untested), RATE(f.rate)]),
      [],
      ['기능ID 가 여럿인 케이스는 시험ID 의 기능ID 한 곳에만 센다(합계 = 전체). 기능ID 가 빈 케이스는 공통.'],
      [],
      ['심각도', '열림', '조치', '종료', '계'].map(H),
      ...sev,
    ],
  };
  const resultCols = ['시험ID', '기능ID', '화면ID', '시험 항목', '구분', '예상 결과', '실제 결과', '판정', '시험일', '시험자', '확인자', '결함ID', '조치', '재시험', '증빙', '출처'];
  const verdict = (v) => ({ v, s: v === 'Pass' ? 'pass' : v === 'Fail' ? 'fail' : 'body' });
  const resultSheet = tableSheet(
    '시험 결과',
    [13, 10, 12, 30, 8, 28, 28, 8, 12, 16, 12, 12, 24, 28, 28, 22],
    resultCols,
    agg.results.map((r) => [
      B(r['시험ID']), B(r['기능ID']), B(r['화면ID']), B(r['시험 항목']), B(r['구분']), B(r['예상 결과']), B(r['실제 결과']),
      verdict(r['판정']), B(r['시험일']), B((r.testers || []).join(', ')), B(r.reviewer), B(r['결함ID']), B(r['조치']), B(r['재시험']), B(r['증빙']), B(r.source),
    ]),
  );
  const defectCols = ['결함ID', '시험ID', '내용', '심각도', '조치', '조치 커밋', '상태'];
  const defectSheet = tableSheet(
    '결함 목록',
    [13, 13, 40, 8, 36, 14, 8, 22],
    [...defectCols, '출처'],
    agg.defects.length ? agg.defects.map((d) => [...defectCols.map((k) => B(d[k])), B(d.source)]) : [[B('없음')]],
  );

  const book = (title, sheets) => ({ title, creator: cover.author, created: cover.date, sheets });
  return {
    procedure: book('시험 절차서', [coverSheet(cover, '시험 절차서', cover.docNumber.procedure), revisionSheet(cover), overview, caseSheet, traceSheet]),
    result: book('시험 결과서', [coverSheet(cover, '시험 결과서', cover.docNumber.result), revisionSheet(cover), summary, isolationSheet(docs), resultSheet, defectSheet]),
  };
}

/** 읽기·검사·엑셀 쓰기. { errors: [{file,line,message}], warnings: [문자열], files: [경로], aggregate } */
function exportQa(opts = {}) {
  const root = opts.root || process.cwd();
  const dir = opts.dir || path.join(root, QA_DIR);
  const loaded = loadQaDocs(dir);
  const { cover, warnings: coverWarnings } = loadCover(dir, opts);
  const filter = { features: opts.features, from: opts.from, to: opts.to };
  const agg = aggregate(loaded.docs, filter);
  const docs = loaded.docs.filter(
    (d) =>
      (!opts.from || String(d.meta.date) >= opts.from) &&
      (!opts.to || String(d.meta.date) <= opts.to) &&
      (!opts.features || !opts.features.length || (d.meta.features || []).some((f) => opts.features.includes(f))),
  );
  const fmt = (w) => (typeof w === 'string' ? w : `${w.file}:${w.line}: ${w.message}`);
  const res = { errors: loaded.errors, warnings: [...loaded.warnings.map(fmt), ...coverWarnings], files: [], aggregate: agg, docs: loaded.docs.length };
  if (res.errors.length) return res;
  // --check 도 버전을 본다(형식 오류가 먼저, 그다음 버전)
  if (!isSafeName(cover.version)) {
    const e = new Error(`버전 "${cover.version}"(--version 또는 ${QA_DIR}/qa-docs.json 의 version)은 파일 이름에 쓸 수 없습니다. 영문·숫자·. _ - 만 쓰고 .. 은 안 됩니다`);
    e.exitCode = 2;
    throw e;
  }
  if (opts.check) return res;
  const books = buildWorkbooks(agg, cover, docs);
  const out = opts.out ? path.resolve(root, opts.out) : path.join(root, 'local', 'qa-export');
  fs.mkdirSync(out, { recursive: true });
  const list = [];
  for (const [kind, name] of [['procedure', '시험절차서'], ['result', '시험결과서']]) {
    const { buffer, warnings } = buildXlsx(books[kind]);
    res.warnings.push(...warnings);
    list.push({ file: path.join(out, `${name}-${cover.version}.xlsx`), buffer });
  }
  writeTogether(list);
  res.files.push(...list.map((x) => x.file));
  return res;
}

/**
 * 여러 파일을 함께 쓴다: 모두 임시 이름으로 쓰고, 옛 파일을 비켜 둔 뒤 이름을 바꾼다.
 * 어느 단계든 실패하면 되돌려 옛 파일을 그대로 두고(한쪽만 바뀌지 않게) exitCode 3 오류를 던진다.
 */
function writeTogether(list) {
  const stamp = `${process.pid}-${Date.now()}`;
  const tmp = (f) => path.join(path.dirname(f), `.${path.basename(f)}.${stamp}.tmp`);
  const bak = (f) => path.join(path.dirname(f), `.${path.basename(f)}.${stamp}.bak`);
  const rm = (f) => {
    try {
      fs.unlinkSync(f);
    } catch {
      // 없으면 그만
    }
  };
  const fail = (file, e) => {
    const err = new Error(`${path.basename(file)} 을 쓰지 못했습니다(${e.code || e.message}). 파일이 엑셀 등 다른 프로그램에서 열려 있으면 닫고 다시 실행하세요. 두 파일 모두 바꾸지 않았습니다`);
    err.exitCode = 3;
    err.file = file;
    return err;
  };
  for (let i = 0; i < list.length; i++) {
    try {
      fs.writeFileSync(tmp(list[i].file), list[i].buffer);
    } catch (e) {
      for (let k = 0; k <= i; k++) rm(tmp(list[k].file));
      throw fail(list[i].file, e);
    }
  }
  const moved = [];
  const placed = [];
  let cur = list[0].file;
  try {
    for (const x of list) {
      cur = x.file;
      if (fs.existsSync(x.file)) {
        fs.renameSync(x.file, bak(x.file));
        moved.push(x.file);
      }
    }
    for (const x of list) {
      cur = x.file;
      fs.renameSync(tmp(x.file), x.file);
      placed.push(x.file);
    }
  } catch (e) {
    for (const f of placed) rm(f);
    for (const f of moved) {
      try {
        fs.renameSync(bak(f), f);
      } catch {
        // 되돌리지 못하면 비켜 둔 파일이 남는다(이름에 .bak)
      }
    }
    for (const x of list) rm(tmp(x.file));
    throw fail(cur, e);
  }
  for (const f of moved) rm(bak(f));
}

module.exports = { buildWorkbooks, exportQa, loadCover, isolationSheet };

function usage() {
  console.error('사용법: node tools/tdd/qa-export.cjs [--version <버전>] [--out <폴더>] [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--features OR1,OR2]');
  console.error('        [--project-name …] [--organization …] [--author …] [--reviewer …] [--doc-number …] [--date YYYY-MM-DD] [--check]');
  console.error('종료 코드: 0 정상, 1 형식 오류, 2 사용법 오류, 3 파일 쓰기 실패(다른 프로그램에서 열린 파일 등)');
  process.exit(2);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const keys = { '--version': 'version', '--out': 'out', '--from': 'from', '--to': 'to', '--features': 'features', '--project-name': 'projectName', '--organization': 'organization', '--author': 'author', '--reviewer': 'reviewer', '--doc-number': 'docNumber', '--date': 'date' };
  const opts = { root: process.cwd() };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--check') opts.check = true;
    else if (keys[a]) {
      const v = args[i + 1];
      if (v === undefined || v.startsWith('--')) usage();
      opts[keys[a]] = v;
      i++;
    } else usage();
  }
  for (const k of ['from', 'to', 'date']) if (opts[k] && !/^\d{4}-\d{2}-\d{2}$/.test(opts[k])) usage();
  if (opts.from && opts.to && opts.from > opts.to) {
    console.error(`--from ${opts.from} 이 --to ${opts.to} 보다 늦습니다`);
    usage();
  }
  if (opts.version !== undefined && !isSafeName(opts.version)) {
    console.error(`--version "${opts.version}" 는 파일 이름에 쓸 수 없습니다(버전은 영문·숫자·. _ - 만, .. 금지)`);
    usage();
  }
  if (opts.features) opts.features = opts.features.split(',').map((x) => x.trim()).filter(Boolean);
  let r;
  try {
    r = exportQa(opts);
  } catch (e) {
    console.error('ERROR: ' + e.message);
    process.exit(e.exitCode || 2);
  }
  for (const w of r.warnings) console.error('WARN: ' + w);
  for (const e of r.errors) console.error(`ERROR: ${e.file}:${e.line}: ${e.message}`);
  const s = r.aggregate.summary;
  const line = `문서 ${r.docs}개, 케이스 ${s.total}건(Pass ${s.pass}, Fail ${s.fail}, N/A ${s.na}, 미시험 ${s.untested})`;
  if (r.errors.length) {
    console.error(`형식 오류 ${r.errors.length}건 — ${opts.check ? '' : '엑셀을 만들지 않았습니다. '}${line}`);
    process.exit(1);
  }
  if (opts.check) console.log(`형식 검사 통과: ${line}`);
  else {
    for (const f of r.files) console.log(`만들었습니다: ${path.relative(opts.root, f)}`);
    console.log(line);
  }
}
