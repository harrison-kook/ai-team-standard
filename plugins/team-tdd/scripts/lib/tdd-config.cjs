// tdd.config.json 공통 로직: 설정 읽기, 경로 판별(테스트/구현), Red 확인 명령 만들기.
// 역할 hook(guard-tests), 격리 검사(check-test-isolation)가 함께 쓴다. 외부 패키지 없이 Node 18+ 에서 돈다.
'use strict';
const fs = require('fs');
const path = require('path');

const CONFIG_FILE = 'tdd.config.json';

/** glob 을 정규식으로 바꾼다. 지원: ** (0개 이상 폴더), * (폴더 구분자 제외), ?, {a,b} */
function globToRegExp(glob) {
  return new RegExp('^' + globBody(glob) + '$');
}

function globBody(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        if (glob[i + 2] === '/') {
          re += '(?:.*/)?';
          i += 2;
        } else {
          re += '.*';
          i += 1;
        }
      } else {
        re += '[^/]*';
      }
    } else if (c === '?') {
      re += '[^/]';
    } else if (c === '{') {
      const end = glob.indexOf('}', i);
      if (end < 0) {
        re += '\\{';
        continue;
      }
      const options = glob.slice(i + 1, end).split(',').map(globBody);
      re += '(?:' + options.join('|') + ')';
      i = end;
    } else {
      re += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
    }
  }
  return re;
}

const toPosix = (p) => String(p).replace(/\\/g, '/').replace(/^\.\//, '');

function matchAny(file, globs) {
  if (!globs || globs.length === 0) return false;
  const p = toPosix(file);
  return globs.some((g) => globToRegExp(toPosix(g)).test(p));
}

/** 프로젝트 루트의 tdd.config.json 을 읽는다. 없으면 null, 형식이 틀리면 알기 쉬운 오류. */
function loadConfig(projectDir) {
  const file = path.join(projectDir, CONFIG_FILE);
  if (!fs.existsSync(file)) return null;
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`${CONFIG_FILE} 을 읽을 수 없습니다(JSON 형식 오류): ${e.message}`);
  }
  if (!Array.isArray(raw.profiles) || raw.profiles.length === 0) {
    throw new Error(`${CONFIG_FILE} 에 profiles 배열이 없습니다`);
  }
  raw.profiles = raw.profiles.map((p, i) => {
    const name = p.name || `profiles[${i}]`;
    if (!Array.isArray(p.main) || p.main.length === 0) throw new Error(`${CONFIG_FILE} 의 ${name} 에 main(구현 경로) 이 없습니다`);
    if (!Array.isArray(p.test) || p.test.length === 0) throw new Error(`${CONFIG_FILE} 의 ${name} 에 test(테스트 경로) 가 없습니다`);
    // run: 로컬에서 앱을 띄우는 명령(선택). 화면 기능의 실제 실행 확인에 쓴다.
    if (p.run !== undefined && (typeof p.run !== 'string' || !p.run.trim())) throw new Error(`${CONFIG_FILE} 의 ${name} 의 run(실행 명령)은 빈 값이 아닌 문자열이어야 합니다`);
    return { dir: '.', ...p, name };
  });
  return raw;
}

/** 파일이 어느 프로필의 테스트인지 구현인지 판별한다. 테스트 경로를 먼저 본다. */
function classify(file, config) {
  for (const profile of config.profiles) {
    if (matchAny(file, profile.test)) return { kind: 'test', profile };
  }
  for (const profile of config.profiles) {
    if (matchAny(file, profile.main)) return { kind: 'main', profile };
  }
  return { kind: null, profile: null };
}

/** Red 명령 템플릿에 넣을 값: file(프로필 폴더 기준), class(classRoots 를 뺀 점 표기), name(확장자 뺀 파일 이름) */
function testItem(file, profile) {
  const p = toPosix(file);
  const dir = toPosix(profile.dir || '.').replace(/\/$/, '');
  const rel = dir === '.' || dir === '' ? p : p.startsWith(dir + '/') ? p.slice(dir.length + 1) : p;
  let classPath = rel;
  for (const root of profile.classRoots || []) {
    const r = toPosix(root);
    if (p.startsWith(r)) {
      classPath = p.slice(r.length);
      break;
    }
  }
  const noExt = (s) => s.replace(/\.[^./]+$/, '');
  return {
    file: rel,
    class: noExt(classPath).replace(/\//g, '.'),
    name: noExt(path.posix.basename(rel)),
  };
}

/** {each:TPL} 는 항목마다 TPL 을 공백으로, {join:SEP:TPL} 은 SEP 로 잇는다. TPL 안에서 {file} {class} {name} */
function expandTemplate(template, items) {
  const fill = (tpl, item) => tpl.replace(/\{(file|class|name)\}/g, (_, k) => item[k]);
  return template.replace(/\{(each|join):((?:[^{}]|\{[^{}]*\})*)\}/g, (_, kind, body) => {
    if (kind === 'each') return items.map((it) => fill(body, it)).join(' ');
    const sep = body.indexOf(':');
    const separator = body.slice(0, sep);
    return items.map((it) => fill(body.slice(sep + 1), it)).join(separator);
  });
}

/** 바뀐 파일 중 프로필별 Red 확인 대상 테스트. red 명령이 없는 프로필은 뺀다. */
function redTargets(files, config) {
  const targets = [];
  for (const profile of config.profiles) {
    if (!profile.red) continue;
    const picked = files.filter(
      (f) =>
        classify(f, config).profile === profile &&
        matchAny(f, profile.test) &&
        (!profile.redInclude || matchAny(f, profile.redInclude)) &&
        !matchAny(f, profile.redExclude),
    );
    if (picked.length) targets.push({ profile, items: picked.map((f) => testItem(f, profile)) });
  }
  return targets;
}

/**
 * 테스트 러너 출력에서 테스트 단위 실패·통과 수 요약을 찾는다(프리셋 러너: vitest, jest, node --test, pytest,
 * Gradle, Maven surefire, dotnet test, flutter test, Karma). 실행 자체의 실패(모듈 없음·컴파일 오류·러너 오류)와
 * 테스트 실패(Red)를 가르는 근거다.
 * @returns { failed, passed, runner } 또는 null(요약을 찾지 못함)
 */
function parseTestSummary(output) {
  // eslint-disable-next-line no-control-regex
  const text = String(output || '').replace(/\x1b\[[0-9;]*m/g, '');
  const num = (re, line) => {
    const m = re.exec(line);
    return m ? Number(m[1]) : 0;
  };
  const last = (re) => {
    let m;
    let found = null;
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    while ((m = g.exec(text))) found = m;
    return found;
  };
  // Maven surefire: 마지막 "Tests run" 줄이 전체 합계. 예외로 끝난 테스트(Errors)도 실패로 센다(스텁의 "구현 전" 예외).
  let m = last(/Tests run:\s*(\d+),\s*Failures:\s*(\d+),\s*Errors:\s*(\d+)(?:,\s*Skipped:\s*(\d+))?/);
  if (m) {
    const failed = Number(m[2]) + Number(m[3]);
    return { runner: 'surefire', failed, passed: Number(m[1]) - failed - Number(m[4] || 0) };
  }
  // Gradle: "38 tests completed, 4 failed(, 2 skipped)"
  m = last(/(\d+) tests? completed, (\d+) failed(?:, (\d+) skipped)?/);
  if (m) return { runner: 'gradle', failed: Number(m[2]), passed: Number(m[1]) - Number(m[2]) - Number(m[3] || 0) };
  // dotnet test: "Failed:     4, Passed:    34"
  m = last(/Failed:\s*(\d+),\s*Passed:\s*(\d+)/);
  if (m) return { runner: 'dotnet', failed: Number(m[1]), passed: Number(m[2]) };
  // Karma: "Executed 38 of 38 (4 FAILED)" / "Executed 38 of 38 SUCCESS"
  m = last(/Executed (\d+) of \d+(?: \((\d+) FAILED\)| SUCCESS)?/);
  if (m) return { runner: 'karma', failed: Number(m[2] || 0), passed: Number(m[1]) - Number(m[2] || 0) };
  // flutter test: "+34 -4: Some tests failed." / "+38: All tests passed!"
  m = last(/\+(\d+)(?: ~\d+)?(?: -(\d+))?: (?:Some tests failed|All tests passed)/);
  if (m) return { runner: 'flutter', failed: Number(m[2] || 0), passed: Number(m[1]) };
  // jest: "Tests:       4 failed, 34 passed, 38 total"
  m = last(/^\s*Tests:\s+(.*)$/m);
  if (m) return { runner: 'jest', failed: num(/(\d+) failed/, m[1]), passed: num(/(\d+) passed/, m[1]) };
  // vitest: "Tests  4 failed | 34 passed (38)", 로드 실패면 "Tests  no tests"
  m = last(/^\s*Tests\s{2,}(.*)$/m);
  if (m) return { runner: 'vitest', failed: num(/(\d+) failed/, m[1]), passed: num(/(\d+) passed/, m[1]) };
  // node --test: spec "ℹ fail 4" / TAP "# fail 4"
  m = last(/^(?:ℹ|#) fail (\d+)\s*$/m);
  if (m) return { runner: 'node', failed: Number(m[1]), passed: Number((last(/^(?:ℹ|#) pass (\d+)\s*$/m) || [0, 0])[1]) };
  // pytest: "==== 4 failed, 34 passed in 0.52s ====". 수집 오류(error)는 실패 테스트로 세지 않는다.
  m = last(/^=+ (.*\b(?:failed|passed|errors?|no tests ran)\b.*) in [\d.]+s/m);
  if (m) return { runner: 'pytest', failed: num(/(\d+) failed/, m[1]), passed: num(/(\d+) passed/, m[1]) };
  return null;
}

module.exports = { parseTestSummary, CONFIG_FILE, globToRegExp, matchAny, loadConfig, classify, testItem, expandTemplate, redTargets, toPosix };
