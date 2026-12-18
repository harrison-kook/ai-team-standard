// 표준 모듈만으로 xlsx(zip + SpreadsheetML)를 만든다. 서식: 굵게·테두리·채우기·열 너비·머리글 고정·병합·줄바꿈·백분율·자동 필터·인쇄 설정.
// 날짜는 텍스트로 넣는다(일련번호 날짜 없음). 수식·이미지는 넣지 않는다. 같은 입력이면 같은 바이트가 나온다.
//
// 통합 문서 정의:
//   { creator, created: 'YYYY-MM-DD', title,
//     sheets: [{ name, columns: [너비…], rows: [[셀…]…], merges: ['A1:C1'], freeze: <고정할 위쪽 행 수>, autoFilter: 'A3:K9', landscape: true }] }
//   자동 필터가 있으면 머리글 열 너비에 필터 단추 자리를 더한다. 숫자로 보이는 텍스트 셀의 경고 표시는 끈다(ignoredErrors).
//   셀: 문자열 | 숫자 | null(빈 셀) | { v: 문자열·숫자, s: 'title'|'header'|'body'|'label'|'percent'|'number'|'pass'|'fail' }
'use strict';
const zlib = require('zlib');

// ---------- CRC32·zip ----------

// Node 18 에는 zlib.crc32 가 없어(v20.15·v22.2 부터) 직접 구현한다.
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** CRC-32(IEEE) */
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const DOS_TIME = 0;
const DOS_DATE = (0 << 9) | (1 << 5) | 1; // 1980-01-01 고정(결정적 출력)

/** [{ name, data: Buffer }] → zip Buffer (deflate, ZIP64 없음) */
function zip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const data = Buffer.isBuffer(e.data) ? e.data : Buffer.from(String(e.data), 'utf8');
    const comp = zlib.deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // 이름 UTF-8
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, comp);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += 30 + name.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

// ---------- SpreadsheetML ----------

/** 0 → A, 25 → Z, 26 → AA */
function colName(i) {
  let s = '';
  let n = i + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

const MAX_CELL = 32767;
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_PKG_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';

const cleanText = (s) => String(s).replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F￾￿]/g, '');
const esc = (s) => cleanText(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** 셀 글자: Excel 은 _xHHHH_ 를 글자 코드로 읽으므로 앞의 _ 를 _x005F_ 로 써서 글자 그대로 보이게 한다 */
const escText = (s) => esc(s).replace(/_x([0-9A-Fa-f]{4})_/g, '_x005F_x$1_');

/** 'AB' → 27(0부터) */
function colIndex(letters) {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

const WIDE_RE = /[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/;
/** 굵은 10pt 기준 대략의 글자 너비(열 너비 단위): 한글·전각 2, 그 밖 1.1. 여러 줄이면 가장 긴 줄 */
function textWidth(s) {
  return Math.max(0, ...cleanText(s).split('\n').map((line) => [...line].reduce((w, ch) => w + (WIDE_RE.test(ch) ? 2 : 1.1), 0)));
}
// 필터 단추 자리: 머리글은 가운데 정렬이라 단추(약 2.3) 만큼 양쪽에 비워 둔다.
const FILTER_BUTTON_ROOM = 5;

/** 자동 필터 머리글 행의 열은 머리글 글자 + 단추 자리보다 좁지 않게 넓힌다 */
function columnWidths(sh) {
  const widths = [...(sh.columns || [])];
  const m = /^([A-Z]+)(\d+):([A-Z]+)\d+$/.exec(sh.autoFilter || '');
  if (!m) return widths;
  const header = (sh.rows || [])[Number(m[2]) - 1] || [];
  for (let i = colIndex(m[1]); i <= colIndex(m[3]); i++) {
    const cell = header[i];
    const v = cell !== null && typeof cell === 'object' ? cell.v : cell;
    const need = Math.ceil(textWidth(v === null || v === undefined ? '' : v) + FILTER_BUTTON_ROOM);
    widths[i] = Math.max(widths[i] === undefined ? 8.43 : widths[i], need);
  }
  return widths;
}

/** 스타일 이름 → cellXfs 번호 */
const STYLE = { default: 0, title: 1, header: 2, body: 3, label: 4, percent: 5, number: 6, pass: 7, fail: 8 };

const BORDER = '<border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border>';
const fill = (rgb) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
const TOP_WRAP = '<alignment vertical="top" wrapText="1"/>';

const STYLES_XML =
  XML_HEAD +
  `<styleSheet xmlns="${NS_MAIN}">` +
  '<numFmts count="1"><numFmt numFmtId="164" formatCode="0.0%"/></numFmts>' +
  '<fonts count="3">' +
  '<font><sz val="10"/><name val="맑은 고딕"/><family val="3"/><charset val="129"/></font>' +
  '<font><b/><sz val="10"/><name val="맑은 고딕"/><family val="3"/><charset val="129"/></font>' +
  '<font><b/><sz val="16"/><name val="맑은 고딕"/><family val="3"/><charset val="129"/></font>' +
  '</fonts>' +
  '<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  fill('D9D9D9') + fill('E2EFDA') + fill('FCE4D6') + fill('F2F2F2') +
  '</fills>' +
  `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${BORDER}</borders>` +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="9">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
  `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">${TOP_WRAP}</xf>` +
  `<xf numFmtId="0" fontId="1" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${TOP_WRAP}</xf>` +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>' +
  `<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1">${TOP_WRAP}</xf>` +
  `<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1">${TOP_WRAP}</xf>` +
  '</cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  '</styleSheet>';

function checkSheetNames(sheets) {
  if (!Array.isArray(sheets) || !sheets.length) throw new Error('시트가 하나 이상 있어야 합니다');
  const seen = new Set();
  for (const s of sheets) {
    const name = String(s.name || '');
    if (!name || name.length > 31) throw new Error(`시트 이름 "${name}" 은 1~31자여야 합니다`);
    if (/[[\]:*?/\\]/.test(name) || /^'|'$/.test(name)) throw new Error(`시트 이름 "${name}" 에 쓸 수 없는 글자([]:*?/\\ 또는 앞뒤 ')가 있습니다`);
    const key = name.toLowerCase();
    if (seen.has(key)) throw new Error(`시트 이름 "${name}" 이 겹칩니다(대소문자 구분 없음)`);
    seen.add(key);
  }
}

/** 통합 문서 정의 → { buffer, warnings } */
function buildXlsx(book) {
  const sheets = (book && book.sheets) || [];
  checkSheetNames(sheets);
  const warnings = [];
  const strings = [];
  const index = new Map();
  const sst = (s) => {
    let t = cleanText(s);
    if (t.length > MAX_CELL) {
      warnings.push(`셀 글자가 ${MAX_CELL}자를 넘어 잘랐습니다(${t.length}자): ${t.slice(0, 30)}…`);
      t = t.slice(0, MAX_CELL);
    }
    if (!index.has(t)) {
      index.set(t, strings.length);
      strings.push(t);
    }
    return index.get(t);
  };

  const sheetXml = sheets.map((sh) => {
    const rows = sh.rows || [];
    let maxCol = 1;
    const rowXml = [];
    rows.forEach((row, ri) => {
      const cellsXml = [];
      (row || []).forEach((cell, ci) => {
        if (cell === null || cell === undefined) return;
        const obj = typeof cell === 'object' ? cell : { v: cell };
        if (obj.v === null || obj.v === undefined) {
          if (!obj.s) return;
        }
        const s = STYLE[obj.s || 'default'];
        if (s === undefined) throw new Error(`모르는 스타일 "${obj.s}"`);
        const ref = colName(ci) + (ri + 1);
        const sAttr = s ? ` s="${s}"` : '';
        maxCol = Math.max(maxCol, ci + 1);
        if (obj.v === null || obj.v === undefined) cellsXml.push(`<c r="${ref}"${sAttr}/>`);
        else if (typeof obj.v === 'number' && Number.isFinite(obj.v)) cellsXml.push(`<c r="${ref}"${sAttr}><v>${obj.v}</v></c>`);
        else cellsXml.push(`<c r="${ref}"${sAttr} t="s"><v>${sst(obj.v)}</v></c>`);
      });
      if (cellsXml.length) rowXml.push(`<row r="${ri + 1}">${cellsXml.join('')}</row>`);
    });
    const lastRow = Math.max(rows.length, 1);
    const freeze = Number(sh.freeze) || 0;
    const pane = freeze > 0 ? `<pane ySplit="${freeze}" topLeftCell="A${freeze + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${freeze + 1}" sqref="A${freeze + 1}"/>` : '';
    const widths = columnWidths(sh);
    const colXml = widths.map((w, i) => (w === undefined ? '' : `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)).join('');
    const cols = colXml ? `<cols>${colXml}</cols>` : '';
    const dim = `A1:${colName(maxCol - 1)}${lastRow}`;
    const merges = (sh.merges || []).length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
    return (
      XML_HEAD +
      `<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_REL}">` +
      '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
      `<dimension ref="${dim}"/>` +
      `<sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews>` +
      '<sheetFormatPr defaultRowHeight="16.5"/>' +
      cols +
      `<sheetData>${rowXml.join('')}</sheetData>` +
      (sh.autoFilter ? `<autoFilter ref="${sh.autoFilter}"/>` : '') +
      merges +
      '<pageMargins left="0.5" right="0.5" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>' +
      `<pageSetup paperSize="9" orientation="${sh.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>` +
      // 버전 1.0·응답 코드 401 처럼 숫자로 보이는 글자는 일부러 텍스트로 넣는다 — Excel 의 "텍스트로 저장된 숫자" 표시를 끈다.
      `<ignoredErrors><ignoredError sqref="${dim}" numberStoredAsText="1"/></ignoredErrors>` +
      '</worksheet>'
    );
  });

  const sheetRef = (name) => `'${String(name).replace(/'/g, "''")}'`;
  const filters = sheets
    .map((sh, i) => (sh.autoFilter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${esc(sheetRef(sh.name))}!${sh.autoFilter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>` : ''))
    .join('');
  const workbook =
    XML_HEAD +
    `<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_REL}">` +
    '<bookViews><workbookView/></bookViews>' +
    `<sheets>${sheets.map((sh, i) => `<sheet name="${esc(sh.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>` +
    (filters ? `<definedNames>${filters}</definedNames>` : '') +
    '</workbook>';
  const n = sheets.length;
  const wbRels =
    XML_HEAD +
    `<Relationships xmlns="${NS_PKG_REL}">` +
    sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS_REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
    `<Relationship Id="rId${n + 1}" Type="${NS_REL}/styles" Target="styles.xml"/>` +
    `<Relationship Id="rId${n + 2}" Type="${NS_REL}/sharedStrings" Target="sharedStrings.xml"/>` +
    '</Relationships>';
  const sharedXml =
    XML_HEAD +
    `<sst xmlns="${NS_MAIN}" count="${strings.length}" uniqueCount="${strings.length}">` +
    strings.map((s) => `<si><t xml:space="preserve">${escText(s)}</t></si>`).join('') +
    '</sst>';
  const contentTypes =
    XML_HEAD +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
    '</Types>';
  const rootRels =
    XML_HEAD +
    `<Relationships xmlns="${NS_PKG_REL}">` +
    `<Relationship Id="rId1" Type="${NS_REL}/officeDocument" Target="xl/workbook.xml"/>` +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
    `<Relationship Id="rId3" Type="${NS_REL}/extended-properties" Target="docProps/app.xml"/>` +
    '</Relationships>';
  const core =
    XML_HEAD +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    (book.title ? `<dc:title>${esc(book.title)}</dc:title>` : '') +
    (book.creator ? `<dc:creator>${esc(book.creator)}</dc:creator>` : '') +
    (/^\d{4}-\d{2}-\d{2}$/.test(book.created || '') ? `<dcterms:created xsi:type="dcterms:W3CDTF">${book.created}T00:00:00Z</dcterms:created>` : '') +
    '</cp:coreProperties>';
  const app = XML_HEAD + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>team-tdd</Application></Properties>';

  const buffer = zip([
    { name: '[Content_Types].xml', data: Buffer.from(contentTypes) },
    { name: '_rels/.rels', data: Buffer.from(rootRels) },
    { name: 'docProps/core.xml', data: Buffer.from(core) },
    { name: 'docProps/app.xml', data: Buffer.from(app) },
    { name: 'xl/workbook.xml', data: Buffer.from(workbook) },
    { name: 'xl/_rels/workbook.xml.rels', data: Buffer.from(wbRels) },
    { name: 'xl/styles.xml', data: Buffer.from(STYLES_XML) },
    { name: 'xl/sharedStrings.xml', data: Buffer.from(sharedXml) },
    ...sheetXml.map((x, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: Buffer.from(x) })),
  ]);
  return { buffer, warnings };
}

module.exports = { crc32, zip, colName, buildXlsx, STYLE, textWidth };
