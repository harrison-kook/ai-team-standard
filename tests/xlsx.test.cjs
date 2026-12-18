// 표준 모듈 xlsx 작성(lib/xlsx.cjs): CRC32, zip, 통합 문서 파트·셀·서식·병합·고정·인쇄. 되읽기는 테스트 안의 작은 zip·XML 읽기로 한다.
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');

const { crc32, zip, colName, buildXlsx, STYLE } = require('../plugins/team-tdd/scripts/lib/xlsx.cjs');

/** zip 되읽기: 중앙 디렉터리 → 로컬 헤더 → inflateRaw. CRC 도 확인한다. */
function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  assert.ok(eocd >= 0, 'EOCD');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map();
  for (let k = 0; k < count; k++) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50, '중앙 디렉터리 서명');
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nlen).toString('utf8');
    assert.equal(buf.readUInt32LE(off), 0x04034b50, '로컬 헤더 서명');
    const lnlen = buf.readUInt16LE(off + 26);
    const lxlen = buf.readUInt16LE(off + 28);
    const raw = buf.slice(off + 30 + lnlen + lxlen, off + 30 + lnlen + lxlen + csize);
    const data = method === 8 ? zlib.inflateRawSync(raw) : raw;
    assert.equal(data.length, usize, `${name} 크기`);
    assert.equal(crc32(data), crc, `${name} CRC`);
    out.set(name, data);
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

/** XML 이 잘 짜였는지(태그 짝, 날 < & 없음) */
function assertWellFormed(xml, name) {
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"'), `${name} XML 선언`);
  const stack = [];
  const re = /<[^>]*>|[^<]+/g;
  let m;
  while ((m = re.exec(xml))) {
    const t = m[0];
    if (!t.startsWith('<')) {
      assert.ok(!/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(t), `${name}: 날 & — ${t.slice(0, 40)}`);
      continue;
    }
    if (t.startsWith('<?')) continue;
    if (t.startsWith('</')) {
      const n = t.slice(2, -1).trim();
      assert.equal(stack.pop(), n, `${name}: 닫는 태그 ${n}`);
    } else if (!t.endsWith('/>')) stack.push(/^<([^\s>/]+)/.exec(t)[1]);
  }
  assert.deepEqual(stack, [], `${name}: 닫히지 않은 태그`);
}

test('crc32: 알려진 값과 같고, zlib.crc32 가 있는 Node 면 그것과도 같다', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
  assert.equal(crc32(Buffer.alloc(0)), 0);
  const buf = Buffer.from('한글 시험 결과서 ' + 'x'.repeat(1000));
  if (typeof zlib.crc32 === 'function') assert.equal(crc32(buf), zlib.crc32(buf));
});

test('colName: 0→A, 25→Z, 26→AA, 701→ZZ, 702→AAA', () => {
  assert.deepEqual([0, 25, 26, 701, 702].map(colName), ['A', 'Z', 'AA', 'ZZ', 'AAA']);
});

test('zip: 되읽으면 이름·내용이 같고(압축), 같은 입력이면 같은 바이트', () => {
  const entries = [
    { name: 'a.txt', data: Buffer.from('hello '.repeat(100)) },
    { name: 'dir/b.xml', data: Buffer.from('<x>한글</x>') },
    { name: 'empty', data: Buffer.alloc(0) },
  ];
  const z = zip(entries);
  const back = unzip(z);
  assert.deepEqual([...back.keys()], ['a.txt', 'dir/b.xml', 'empty']);
  for (const e of entries) assert.ok(back.get(e.name).equals(e.data), e.name);
  assert.ok(zip(entries).equals(z), '결정적 출력');
  assert.ok(z.length < 600, '압축됨');
});

const BOOK = {
  creator: '<작성자>',
  created: '2026-12-18',
  sheets: [
    {
      name: '시험 결과',
      columns: [14, 40, 10],
      rows: [
        [{ v: '시험 결과서', s: 'title' }],
        [],
        [{ v: '시험ID', s: 'header' }, { v: '실제 결과', s: 'header' }, { v: '판정', s: 'header' }],
        [{ v: 'TC-OR1-001', s: 'body' }, { v: '저장됨\n목록 갱신 <a> & "b"', s: 'body' }, { v: 'Pass', s: 'pass' }],
        [{ v: 'TC-OR1-002', s: 'body' }, { v: 'x\u0001y', s: 'body' }, { v: 'Fail', s: 'fail' }],
        ['통과율', { v: 0.5, s: 'percent' }, { v: 3, s: 'number' }],
        [null, 7],
      ],
      merges: ['A1:C1'],
      freeze: 3,
      autoFilter: 'A3:C5',
      landscape: true,
    },
    { name: '결함 목록', columns: [10], rows: [[{ v: '결함ID', s: 'header' }]] },
  ],
};

test('buildXlsx: 필수 파트와 Content_Types·관계가 시트 수와 맞고 모든 XML 이 잘 짜였다', () => {
  const { buffer, warnings } = buildXlsx(BOOK);
  assert.deepEqual(warnings, []);
  const files = unzip(buffer);
  for (const p of ['[Content_Types].xml', '_rels/.rels', 'docProps/core.xml', 'docProps/app.xml', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/sharedStrings.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']) {
    assert.ok(files.has(p), p);
  }
  for (const [name, data] of files) if (name.endsWith('.xml') || name.endsWith('.rels')) assertWellFormed(data.toString('utf8'), name);
  const ct = files.get('[Content_Types].xml').toString();
  assert.match(ct, /PartName="\/xl\/worksheets\/sheet1\.xml"/);
  assert.match(ct, /PartName="\/xl\/worksheets\/sheet2\.xml"/);
  assert.match(ct, /PartName="\/xl\/sharedStrings\.xml"/);
  const wb = files.get('xl/workbook.xml').toString();
  assert.match(wb, /<sheet name="시험 결과" sheetId="1" r:id="rId1"\/>/);
  assert.match(wb, /<sheet name="결함 목록" sheetId="2" r:id="rId2"\/>/);
  const rels = files.get('xl/_rels/workbook.xml.rels').toString();
  assert.match(rels, /Id="rId1"[^>]*Target="worksheets\/sheet1\.xml"/);
  assert.match(rels, /Target="styles\.xml"/);
  assert.match(rels, /Target="sharedStrings\.xml"/);
  const core = files.get('docProps/core.xml').toString();
  assert.match(core, /<dc:creator>&lt;작성자&gt;<\/dc:creator>/);
  assert.match(core, /2026-12-18T00:00:00Z/);
});

/** sharedStrings 의 n 번째 문자열 */
function sharedStrings(files) {
  const xml = files.get('xl/sharedStrings.xml').toString();
  return [...xml.matchAll(/<si><t(?: xml:space="preserve")?>([\s\S]*?)<\/t><\/si>/g)].map((m) =>
    m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'),
  );
}
/** 시트 XML 에서 셀 r → { s, t, v } */
function cells(xml) {
  const out = {};
  for (const m of xml.matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const attrs = m[2];
    out[m[1]] = {
      s: Number((/ s="(\d+)"/.exec(attrs) || [])[1] || 0),
      t: (/ t="(\w+)"/.exec(attrs) || [])[1],
      v: (/<v>([\s\S]*?)<\/v>/.exec(m[3] || '') || [])[1],
    };
  }
  return out;
}

test('buildXlsx: 문자열은 sharedStrings(한글·줄바꿈·특수문자 그대로, 제어문자 제거), 숫자는 숫자 셀, 빈 셀은 없음', () => {
  const files = unzip(buildXlsx(BOOK).buffer);
  const ss = sharedStrings(files);
  const c = cells(files.get('xl/worksheets/sheet1.xml').toString());
  const str = (ref) => {
    assert.equal(c[ref].t, 's', `${ref} 는 문자열 셀`);
    return ss[Number(c[ref].v)];
  };
  assert.equal(str('A1'), '시험 결과서');
  assert.equal(str('B4'), '저장됨\n목록 갱신 <a> & "b"');
  assert.equal(str('B5'), 'xy');
  assert.equal(str('A6'), '통과율');
  assert.equal(c.B6.t, undefined);
  assert.equal(c.B6.v, '0.5');
  assert.equal(c.C6.v, '3');
  assert.equal(c.B7.v, '7');
  assert.equal(c.A7, undefined, 'null 은 셀을 만들지 않는다');
});

test('buildXlsx: 스타일 번호(제목·머리글·본문·Pass·Fail·백분율·숫자), styles.xml 에 굵게·채우기·테두리·줄바꿈·0.0%', () => {
  const files = unzip(buildXlsx(BOOK).buffer);
  const c = cells(files.get('xl/worksheets/sheet1.xml').toString());
  assert.equal(c.A1.s, STYLE.title);
  assert.equal(c.A3.s, STYLE.header);
  assert.equal(c.A4.s, STYLE.body);
  assert.equal(c.C4.s, STYLE.pass);
  assert.equal(c.C5.s, STYLE.fail);
  assert.equal(c.B6.s, STYLE.percent);
  assert.equal(c.C6.s, STYLE.number);
  assert.equal(c.A6.s, STYLE.default);
  assert.equal(new Set(Object.values(STYLE)).size, Object.keys(STYLE).length, '스타일 번호가 겹치지 않는다');
  const st = files.get('xl/styles.xml').toString();
  assert.match(st, /formatCode="0\.0%"/);
  assert.match(st, /<b\/>/);
  assert.match(st, /<patternFill patternType="solid">/);
  assert.match(st, /<left style="thin">/);
  assert.match(st, /wrapText="1"/);
  const xfs = /<cellXfs count="(\d+)">([\s\S]*?)<\/cellXfs>/.exec(st);
  assert.equal(Number(xfs[1]), (xfs[2].match(/<xf /g) || []).length);
  assert.ok(Number(xfs[1]) > Math.max(...Object.values(STYLE)), 'STYLE 번호가 cellXfs 안에 있다');
});

test('buildXlsx: 열 너비·머리글 고정·병합·자동 필터·가로 인쇄(너비 맞춤)', () => {
  const xml = unzip(buildXlsx(BOOK).buffer).get('xl/worksheets/sheet1.xml').toString();
  assert.match(xml, /<col min="1" max="1" width="14" customWidth="1"\/>/);
  assert.match(xml, /<col min="2" max="2" width="40" customWidth="1"\/>/);
  assert.match(xml, /<pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"\/>/);
  assert.match(xml, /<mergeCells count="1"><mergeCell ref="A1:C1"\/><\/mergeCells>/);
  assert.match(xml, /<autoFilter ref="A3:C5"\/>/);
  assert.match(xml, /<pageSetup [^>]*orientation="landscape"/);
  assert.match(xml, /fitToWidth="1"/);
  assert.match(xml, /fitToHeight="0"/);
  assert.match(xml, /<pageSetUpPr fitToPage="1"\/>/);
  // 순서: sheetPr → dimension → sheetViews → sheetFormatPr → cols → sheetData → autoFilter → mergeCells → pageMargins → pageSetup
  const order = ['<sheetPr', '<dimension', '<sheetViews', '<cols', '<sheetData', '<autoFilter', '<mergeCells', '<pageMargins', '<pageSetup'].map((t) => xml.indexOf(t));
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'OOXML 요소 순서');
  const other = unzip(buildXlsx(BOOK).buffer).get('xl/worksheets/sheet2.xml').toString();
  assert.ok(!/<pane /.test(other) && !/<mergeCells/.test(other) && !/<autoFilter/.test(other));
  assert.match(other, /orientation="portrait"/);
});

test('buildXlsx: 셀 글자가 32767 자를 넘으면 자르고 경고, 같은 입력이면 같은 바이트', () => {
  const long = { sheets: [{ name: 'a', rows: [['x'.repeat(40000)]] }] };
  const r = buildXlsx(long);
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0], /32767/);
  assert.equal(sharedStrings(unzip(r.buffer))[0].length, 32767);
  assert.ok(buildXlsx(BOOK).buffer.equals(buildXlsx(BOOK).buffer));
});

test('buildXlsx: 시트 이름이 31자를 넘거나 []:*?/\\ 가 있거나 겹치면 오류', () => {
  assert.throws(() => buildXlsx({ sheets: [{ name: 'a'.repeat(32), rows: [] }] }), /31/);
  assert.throws(() => buildXlsx({ sheets: [{ name: 'a/b', rows: [] }] }), /시트 이름/);
  assert.throws(() => buildXlsx({ sheets: [{ name: 'a', rows: [] }, { name: 'A', rows: [] }] }), /겹/);
  assert.throws(() => buildXlsx({ sheets: [] }), /시트/);
});

/** 시트 XML 의 열 너비: { 1: 14, 2: 40, … } */
const colWidths = (xml) => Object.fromEntries([...xml.matchAll(/<col min="(\d+)" max="\d+" width="([\d.]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]));

test('buildXlsx: 자동 필터 머리글 열은 머리글 글자(한글 2, 그 밖 1) + 필터 단추 자리(4 이상)보다 좁지 않다, 넓은 열은 그대로', () => {
  const rows = [[{ v: '시험 케이스', s: 'title' }], [], ['요구사항ID', '시험 항목', '구분', '시험자'].map((v) => ({ v, s: 'header' })), ['RQ-01', 'a', '정상', '작업자'].map((v) => ({ v, s: 'body' }))];
  const book = { sheets: [{ name: 'a', columns: [5, 50, 4, 6], rows, autoFilter: 'A3:D4' }, { name: 'b', columns: [5, 50, 4, 6], rows }] };
  const out = unzip(buildXlsx(book).buffer);
  const w = colWidths(out.get('xl/worksheets/sheet1.xml').toString());
  assert.ok(w[1] >= 10 + 4, `요구사항ID 열 ${w[1]}`);
  assert.equal(w[2], 50, '넓은 열은 그대로');
  assert.ok(w[3] >= 4 + 4, `구분 열 ${w[3]}`);
  assert.ok(w[4] >= 6 + 4, `시험자 열 ${w[4]}`);
  assert.deepEqual(colWidths(out.get('xl/worksheets/sheet2.xml').toString()), { 1: 5, 2: 50, 3: 4, 4: 6 }, '필터가 없으면 준 너비 그대로');
});

test('buildXlsx: 모든 시트가 "텍스트로 저장된 숫자" 경고를 끈다(ignoredErrors numberStoredAsText, 시트 범위, pageSetup 뒤)', () => {
  const out = unzip(buildXlsx(BOOK).buffer);
  for (const name of ['xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']) {
    const xml = out.get(name).toString();
    const dim = /<dimension ref="([^"]+)"\/>/.exec(xml)[1];
    assert.match(xml, new RegExp(`<ignoredErrors><ignoredError sqref="${dim}" numberStoredAsText="1"/></ignoredErrors></worksheet>$`), name);
    assert.ok(xml.indexOf('<pageSetup') < xml.indexOf('<ignoredErrors'), `${name}: pageSetup 뒤`);
    assertWellFormed(xml, name);
  }
});

test('buildXlsx: 문자열 안의 _x0041_ 꼴은 _x005F_x 로 이스케이프해 글자 그대로 보인다', () => {
  const files = unzip(buildXlsx({ sheets: [{ name: 'S', rows: [['a_x0041_b', '_x00e9_', 'x_y']] }] }).buffer);
  const xml = files.get('xl/sharedStrings.xml').toString();
  assert.ok(xml.includes('a_x005F_x0041_b'), xml);
  assert.ok(xml.includes('_x005F_x00e9_'), xml);
  assert.ok(xml.includes('x_y'), xml);
});
