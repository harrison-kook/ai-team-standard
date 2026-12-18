// 테스트 소스에서 테스트 이름을 정적으로 뽑는다(빌드·실행 없이, test 커밋 직후에도 된다).
// 지원: JS/TS(Vitest·Jest·Jasmine·node --test), Java·Kotlin(JUnit 4/5), Python(pytest), C#(xUnit·NUnit·MSTest), Dart(Flutter).
// 한계: each·parametrize 같은 데이터 행은 원문 틀 한 행, 변수·보간이 든 이름은 원문 그대로(dynamic), 도우미 함수 안에서 만드는 테스트·상속은 놓친다.
'use strict';
const path = require('path');

const ID = '[A-Za-z_$][\\w$]*';
/** Java·Kotlin·C# 메서드 이름(한글 등 유니코드 식별자 포함, u 플래그로 쓴다) */
const UID = '[\\p{L}_$][\\p{L}\\p{N}_$]*';
const lineOf = (src, idx) => src.slice(0, idx).split('\n').length;

/** 주석은 공백으로, 문자열 내용은 공백으로 바꾼 같은 길이의 사본(구조 찾기용). 글자는 원문에서 같은 위치로 읽는다. */
function mask(src, quotes) {
  let out = '';
  let i = 0;
  const n = src.length;
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') {
      const e = src.indexOf('\n', i);
      const end = e < 0 ? n : e;
      out += blank(src.slice(i, end));
      i = end;
    } else if (c === '/' && src[i + 1] === '*') {
      const e = src.indexOf('*/', i + 2);
      const end = e < 0 ? n : e + 2;
      out += blank(src.slice(i, end));
      i = end;
    } else if (quotes.includes(c)) {
      out += c;
      i++;
      while (i < n && src[i] !== c) {
        if (src[i] === '\\' && i + 1 < n) {
          out += src[i + 1] === '\n' ? ' \n' : '  ';
          i += 2;
          continue;
        }
        if (c !== '`' && src[i] === '\n') break;
        out += src[i] === '\n' ? '\n' : ' ';
        i++;
      }
      if (i < n && src[i] === c) {
        out += c;
        i++;
      }
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

/** m[open] 이 여는 괄호일 때 짝이 되는 닫는 괄호 위치(없으면 끝) */
function matchClose(m, open) {
  const pairs = { '(': ')', '{': '}', '[': ']' };
  const o = m[open];
  const c = pairs[o];
  let depth = 0;
  for (let i = open; i < m.length; i++) {
    if (m[i] === o) depth++;
    else if (m[i] === c && --depth === 0) return i;
  }
  return m.length;
}

/** 뒤로 가며 괄호 깊이 0 에서 ; { } 를 만나는 위치(문장 경계) */
function boundaryBefore(m, idx) {
  let depth = 0;
  for (let i = idx - 1; i >= 0; i--) {
    const ch = m[i];
    if (ch === ')' || ch === ']') depth++;
    else if (ch === '(' || ch === '[') depth--;
    else if (depth <= 0 && (ch === ';' || ch === '{' || ch === '}')) return i;
  }
  return -1;
}

const item = (pathParts, extra = {}) => ({
  name: pathParts.join('::'),
  path: pathParts,
  title: pathParts[pathParts.length - 1],
  dynamic: false,
  note: '',
  doc: '',
  ...extra,
});

// ---------- JS·Dart: describe/it/test, group/test/testWidgets ----------

const JS_SUITES = ['describe', 'context', 'suite', 'fdescribe', 'xdescribe'];
const JS_TESTS = ['it', 'test', 'fit', 'xit'];
const DART_SUITES = ['group'];
const DART_TESTS = ['test', 'testWidgets'];

function callStyle(src, { suites, tests, quotes, dart }) {
  const m = mask(src, quotes);
  const words = [...suites, ...tests].join('|');
  const re = new RegExp(`(?<![\\w$.])(${words})(?![\\w$])`, 'g');
  const out = [];
  const stack = [];
  let hit;
  while ((hit = re.exec(m))) {
    const word = hit[1];
    let pos = hit.index + word.length;
    const mods = [];
    for (;;) {
      while (/\s/.test(m[pos] || '')) pos++;
      if (m[pos] !== '.') break;
      const w = new RegExp(`^\\.\\s*(${ID})`).exec(m.slice(pos));
      if (!w) break;
      pos += w[0].length;
      mods.push(w[1]);
      if (w[1] === 'each') {
        while (/\s/.test(m[pos] || '')) pos++;
        if (m[pos] === '(') pos = matchClose(m, pos) + 1;
        else if (m[pos] === '`') pos = m.indexOf('`', pos + 1) + 1;
      }
    }
    while (/\s/.test(m[pos] || '')) pos++;
    if (m[pos] !== '(') continue;
    const end = matchClose(m, pos);
    let a = pos + 1;
    while (/\s/.test(m[a] || '')) a++;
    let name;
    let dynamic = mods.includes('each');
    if (quotes.includes(m[a])) {
      const q = m[a];
      const close = m.indexOf(q, a + 1);
      name = src.slice(a + 1, close < 0 ? a + 1 : close);
      if (q === '`' && name.includes('${')) dynamic = true;
      if (dart && /\$/.test(name)) dynamic = true;
    } else {
      let depth = 0;
      let e = a;
      for (; e < end; e++) {
        if ('([{'.includes(m[e])) depth++;
        else if (')]}'.includes(m[e])) depth--;
        else if (m[e] === ',' && depth === 0) break;
      }
      name = src.slice(a, e).trim();
      dynamic = true;
    }
    while (stack.length && stack[stack.length - 1].end < hit.index) stack.pop();
    if (suites.includes(word)) {
      stack.push({ name, end });
      continue;
    }
    const notes = [];
    if (mods.includes('each')) notes.push('매개변수(each)');
    for (const k of ['todo', 'skip', 'only']) if (mods.includes(k)) notes.push(k);
    if (word === 'xit') notes.push('skip');
    out.push(item([...stack.map((s) => s.name), name], { dynamic, note: notes.join(', ') }));
  }
  return out;
}

// ---------- Java·Kotlin: JUnit ----------

/** 테스트 표시는 찾았는데 이름을 못 뽑은 곳 */
const noName = (src, idx, mark) => ({ line: lineOf(src, idx), message: `테스트 표시 ${mark} 는 있는데 테스트 이름을 뽑지 못했습니다. 시험 문서에 직접 넣으세요` });

/** m(마스크)에서 [from,to) 안의 @이름("…") 문자열 값을 원문에서 읽는다 */
function annotationValue(m, src, from, to, names) {
  const re = new RegExp(`@(?:[\\w.]+\\.)?(?:${names})\\s*\\(\\s*(?:value\\s*=\\s*)?"`, 'g');
  re.lastIndex = from;
  const h = re.exec(m);
  if (!h || h.index >= to) return null;
  const open = h.index + h[0].length - 1;
  const close = m.indexOf('"', open + 1);
  return src.slice(open + 1, close);
}

/** 클래스 범위: [{ name, display, start, end }] */
function classRanges(m, src, annotationRe) {
  const out = [];
  const re = new RegExp(`\\bclass\\s+(${UID})`, 'gu');
  let h;
  while ((h = re.exec(m))) {
    let p = h.index + h[0].length;
    while (p < m.length && m[p] !== '{' && m[p] !== ';') {
      if (m[p] === '(') p = matchClose(m, p);
      p++;
    }
    if (m[p] !== '{') continue;
    const end = matchClose(m, p);
    const b = boundaryBefore(m, h.index);
    const display = annotationRe ? annotationRe(b + 1, h.index) : null;
    out.push({ name: h[1], display: display || h[1], start: h.index, end });
  }
  return out;
}

const enclosing = (classes, pos) => classes.filter((c) => c.start < pos && pos < c.end).sort((a, b) => a.start - b.start);

function junit(src, kotlin, warnings) {
  const m = mask(src, ['"', "'"]);
  const dn = (from, to) => annotationValue(m, src, from, to, 'DisplayName');
  const classes = classRanges(m, src, dn);
  const re = /@(?:[\w.]+\.)?(Test|ParameterizedTest|RepeatedTest|TestFactory|TestTemplate)\b/g;
  const seen = new Set();
  const out = [];
  let h;
  while ((h = re.exec(m))) {
    let pos = h.index + h[0].length;
    for (;;) {
      while (/\s/.test(m[pos] || '')) pos++;
      if (m[pos] === '(') {
        pos = matchClose(m, pos) + 1;
        continue;
      }
      if (m[pos] !== '@') break;
      const a = /^@[\w.]+/.exec(m.slice(pos));
      pos += a[0].length;
      while (/\s/.test(m[pos] || '')) pos++;
      if (m[pos] === '(') pos = matchClose(m, pos) + 1;
    }
    const rest = m.slice(pos);
    let name;
    let namePos;
    if (kotlin) {
      const k = new RegExp(`^\\s*(?:(?:public|private|internal|protected|override|open|suspend)\\s+)*fun\\s+(?:\`([^\`]+)\`|(${UID}))\\s*\\(`, 'u').exec(rest);
      if (!k) {
        warnings.push(noName(src, h.index, `@${h[1]}`));
        continue;
      }
      name = k[1] || k[2];
      namePos = pos + k[0].indexOf(name);
    } else {
      const j = new RegExp(`^\\s*(?:(?:public|protected|private|static|final|synchronized|abstract)\\s+)*(?:<[^>]*>\\s*)?[\\w.<>\\[\\],?\\s]+?\\s+(${UID})\\s*\\(`, 'u').exec(rest);
      if (!j) {
        warnings.push(noName(src, h.index, `@${h[1]}`));
        continue;
      }
      name = j[1];
      namePos = pos + j[0].lastIndexOf(name);
    }
    if (seen.has(namePos)) continue;
    seen.add(namePos);
    const b = boundaryBefore(m, h.index);
    const shown = dn(b + 1, namePos);
    const display = shown || name;
    const kind = h[1];
    const notes = { ParameterizedTest: '매개변수', RepeatedTest: '반복', TestFactory: '동적 테스트', TestTemplate: '템플릿' };
    out.push({ pos: namePos, it: item([...enclosing(classes, namePos).map((c) => c.display), display], { note: notes[kind] || '', dynamic: kind === 'TestFactory' || (['ParameterizedTest', 'RepeatedTest', 'TestTemplate'].includes(kind) && /\{\w+\}/.test(shown || '')) }) });
  }
  return out.sort((a, b) => a.pos - b.pos).map((x) => x.it);
}

// ---------- C#: xUnit·NUnit·MSTest ----------

function dotnet(src, warnings) {
  const m = mask(src, ['"', "'"]);
  const classes = classRanges(m, src, null);
  const re = /\[\s*(?:[\w.]+\.)?(Fact|Theory|Test|TestCase|TestCaseSource|TestMethod|DataTestMethod)\b/g;
  const seen = new Set();
  const out = [];
  let h;
  while ((h = re.exec(m))) {
    // 앞뒤로 이어진 [특성] 묶음
    let start = h.index;
    for (;;) {
      let p = start - 1;
      while (p >= 0 && /\s/.test(m[p])) p--;
      if (m[p] !== ']') break;
      let depth = 0;
      let q = p;
      for (; q >= 0; q--) {
        if (m[q] === ']') depth++;
        else if (m[q] === '[' && --depth === 0) break;
      }
      start = q;
    }
    let pos = h.index;
    for (;;) {
      while (/\s/.test(m[pos] || '')) pos++;
      if (m[pos] !== '[') break;
      pos = matchClose(m, pos) + 1;
    }
    const j = new RegExp(`^\\s*(?:(?:public|private|protected|internal|static|async|virtual|override|sealed|unsafe)\\s+)*[\\w.<>\\[\\],?\\s]+?\\s+(${UID})\\s*\\(`, 'u').exec(m.slice(pos));
    if (!j) {
      warnings.push(noName(src, h.index, `[${h[1]}]`));
      continue;
    }
    const namePos = pos + j[0].lastIndexOf(j[1]);
    if (seen.has(namePos)) continue;
    seen.add(namePos);
    const region = m.slice(start, pos);
    const read = (re2) => {
      const x = re2.exec(region);
      if (!x) return null;
      const open = start + x.index + x[0].length - 1;
      return src.slice(open + 1, m.indexOf('"', open + 1));
    };
    const display = read(/DisplayName\s*=\s*"/) || read(/Description\s*=\s*"/) || read(/\bTestMethod\s*\(\s*"/) || j[1];
    const notes = [];
    const rows = (word) => (region.match(new RegExp(`\\[\\s*(?:[\\w.]+\\.)?${word}\\s*\\(`, 'g')) || []).length;
    if (/\bTheory\b/.test(region) || rows('InlineData') || rows('MemberData') || rows('DataRow') || /\bTestCaseSource\b/.test(region)) {
      const n = rows('InlineData') + rows('DataRow');
      notes.push(n ? `매개변수(데이터 ${n}개)` : '매개변수');
    }
    if (rows('TestCase')) notes.push(`TestCase ${rows('TestCase')}개`);
    out.push({ pos: namePos, it: item([...enclosing(classes, namePos).map((c) => c.display), display], { note: notes.join(', ') }) });
  }
  return out.sort((a, b) => a.pos - b.pos).map((x) => x.it);
}

// ---------- Python: pytest ----------

const PY_ID = '[\\p{L}_][\\p{L}\\p{N}_]*';

function pytest(src) {
  const lines = src.split(/\r?\n/);
  const out = [];
  const stack = [];
  let inTriple = false;
  const indentOf = (l) => /^\s*/.exec(l)[0].replace(/\t/g, '    ').length;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const triples = (l.match(/"""|'''/g) || []).length;
    if (inTriple) {
      if (triples % 2 === 1) inTriple = false;
      continue;
    }
    if (!l.trim() || l.trim().startsWith('#')) continue;
    const ind = indentOf(l);
    while (stack.length && stack[stack.length - 1].indent >= ind) stack.pop();
    const cls = new RegExp(`^\\s*class\\s+(${PY_ID})`, 'u').exec(l);
    const def = new RegExp(`^\\s*(?:async\\s+)?def\\s+(${PY_ID})\\s*\\(`, 'u').exec(l);
    if (cls) stack.push({ name: cls[1], indent: ind, isTest: /^Test/.test(cls[1]) });
    else if (def) {
      const name = def[1];
      const parent = stack[stack.length - 1];
      if (/^test/.test(name) && (!parent || parent.isTest)) {
        // 데코레이터(같은 들여쓰기의 바로 앞 @ 줄)
        let note = '';
        for (let k = i - 1; k >= 0 && lines[k].trim().startsWith('@'); k--) if (/parametrize/.test(lines[k])) note = '매개변수';
        // 서명 끝(:) 다음 첫 줄의 독스트링
        let k = i;
        while (k < lines.length && !/\)\s*(->[^:]*)?:\s*(#.*)?$/.test(lines[k])) k++;
        let doc = '';
        for (let d = k + 1; d < lines.length; d++) {
          if (!lines[d].trim()) continue;
          const ds = /^\s*[rRuU]?("""|''')(.*?)(?:\1.*)?$/.exec(lines[d]);
          if (ds) doc = ds[2].trim();
          break;
        }
        out.push(item(parent ? [parent.name, name] : [name], { note, doc }));
      }
      stack.push({ name, indent: ind, isTest: false, isDef: true });
    }
    if (triples % 2 === 1) inTriple = true;
  }
  return out;
}

const BY_EXT = {
  js: 'js', jsx: 'js', ts: 'js', tsx: 'js', mjs: 'js', cjs: 'js', mts: 'js', cts: 'js', vue: 'js',
  java: 'java', kt: 'kotlin', kts: 'kotlin', py: 'python', cs: 'csharp', dart: 'dart',
};

/**
 * 파일 확장자로 언어를 골라 테스트 목록과 경고: { tests: [{ name(경로를 :: 로), path, title, dynamic, note, doc }], warnings: [{ line, message }] }
 * 경고: 테스트 표시(@Test·[Fact] 등)는 찾았는데 이름을 뽑지 못한 곳(조용히 빠지지 않게).
 */
function extractTestsWithWarnings(source, file) {
  const lang = BY_EXT[path.extname(String(file)).slice(1).toLowerCase()];
  const src = String(source);
  const warnings = [];
  let tests;
  switch (lang) {
    case 'js':
      tests = callStyle(src, { suites: JS_SUITES, tests: JS_TESTS, quotes: ["'", '"', '`'] });
      break;
    case 'dart':
      tests = callStyle(src, { suites: DART_SUITES, tests: DART_TESTS, quotes: ["'", '"'], dart: true });
      break;
    case 'java':
      tests = junit(src, false, warnings);
      break;
    case 'kotlin':
      tests = junit(src, true, warnings);
      break;
    case 'csharp':
      tests = dotnet(src, warnings);
      break;
    case 'python':
      tests = pytest(src);
      break;
    default:
      tests = [];
  }
  return { tests, warnings };
}

/** 테스트 목록만(경고는 extractTestsWithWarnings) */
const extractTests = (source, file) => extractTestsWithWarnings(source, file).tests;

/** 테스트 이름의 낱말로 구분(정상·오류·경계·권한)을 추정한다. 사람이 확인한다. */
function guessKind(name) {
  const s = String(name);
  if (/권한|미로그인|로그인하지|로그인 안|인증|401|403|forbidden|unauthori[sz]ed|permission/i.test(s)) return '권한';
  if (/경계|최대|최소|빈 |빈값|빈 값|^빈|초과|미만|이상|이하|길이|boundary|\bmax|\bmin|empty|limit/i.test(s)) return '경계';
  if (/오류|에러|실패|거부|잘못|없는|없으면|400|404|409|422|error|invalid|fail|reject|throw/i.test(s)) return '오류';
  return '정상';
}

module.exports = { extractTests, extractTestsWithWarnings, guessKind };
