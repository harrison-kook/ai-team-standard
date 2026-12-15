// git 상태 점검 공통 로직: push 대상(upstream) 위험, git 작성자(user.name·user.email) 누락.
// 세션 시작 안내(session-context), push 확인 hook(guard-push), 새 프로젝트 첫 커밋(new-project/write)이 함께 쓴다.
// 외부 패키지 없이 Node 18+ 에서 돈다.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// git 다음에 값을 하나 더 받는 전역 옵션
const GIT_OPTS_WITH_VALUE = ['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--config-env'];
// push 다음에 값을 하나 더 받는 옵션
const PUSH_OPTS_WITH_VALUE = ['-o', '--push-option', '--repo', '--receive-pack', '--exec'];
// 브랜치 대상이 아니라 정해진 묶음을 보내는 옵션(대상 없는 push 로 보지 않는다)
const PUSH_SET_OPTS = ['--all', '--branches', '--mirror', '--tags'];
// 그중 로컬 브랜치를 모두 보내는 옵션(기본 브랜치가 로컬에 있으면 기본 브랜치도 간다)
const PUSH_BRANCH_SET_OPTS = ['--all', '--branches', '--mirror'];

// push 다음에 오는 삭제 옵션(뒤의 이름이 지울 원격 브랜치다)
const PUSH_DELETE_OPTS = ['-d', '--delete'];

/**
 * 셸 명령에서 `git push` 조각을 찾아 나눈다. Bash·PowerShell 문법을 함께 본다
 * (PowerShell 호출 연산자 `& git push`, `;`로 이은 명령, 앞의 `VAR=값`, git 전역 옵션).
 * 따옴표 안까지 정확히 해석하지는 않는다(흔한 형태만 본다). 토큰 앞뒤를 감싼 따옴표("main", 'main')는 벗긴다.
 * @returns [{ segment, positionals, setOpt, branchSetOpt, del }] positionals 는 원격 이름과 refspec 들,
 *   branchSetOpt 는 로컬 브랜치를 모두 보내는 옵션(--all·--branches·--mirror) 이름 또는 ''
 */
function pushCommands(command) {
  const found = [];
  for (const segment of String(command || '').split(/&&|\|\||[;|\n]/)) {
    const tokens = segment
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((t) => t.replace(/^(['"])(.+)\1$/, '$2'));
    let i = tokens[0] === '&' ? 1 : 0; // PowerShell 호출 연산자
    while (i < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[i])) i++; // 앞의 VAR=값
    if (!/^(?:.*[\\/])?git(?:\.exe)?$/.test(tokens[i] || '')) continue;
    i++;
    while (i < tokens.length && tokens[i].startsWith('-')) i += GIT_OPTS_WITH_VALUE.includes(tokens[i]) ? 2 : 1;
    if (tokens[i] !== 'push') continue;
    const positionals = [];
    let setOpt = false;
    let branchSetOpt = '';
    let del = false;
    for (i++; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.startsWith('-')) {
        if (PUSH_SET_OPTS.includes(t)) setOpt = true;
        if (!branchSetOpt && PUSH_BRANCH_SET_OPTS.includes(t)) branchSetOpt = t;
        if (PUSH_DELETE_OPTS.includes(t)) del = true;
        if (PUSH_OPTS_WITH_VALUE.includes(t)) i++;
        continue;
      }
      if (/^\d?>/.test(t) || t === '2>&1') break; // 리다이렉션부터는 인자가 아니다
      positionals.push(t);
    }
    found.push({ segment: segment.trim(), positionals, setOpt, branchSetOpt, del });
  }
  return found;
}

/**
 * 셸 명령에서 대상 브랜치(refspec)를 주지 않은 `git push`를 찾는다.
 * 그런 push 는 upstream·push.default 설정에 따라 엉뚱한 브랜치(예: main)로 갈 수 있다.
 * @returns 찾은 명령 조각(문자열), 없으면 ''
 */
function barePush(command) {
  const p = pushCommands(command).find((x) => !x.setOpt && x.positionals.length <= 1); // 없음 또는 원격 이름만
  return p ? p.segment : '';
}

/**
 * 기본 브랜치 이름 목록. tdd.config.json 의 defaultBranch, 없으면 CLAUDE.md 의 "기본 브랜치: `이름`" 줄,
 * 둘 다 없으면 ['main', 'master'].
 */
function defaultBranches(cwd) {
  const root = gitOut(cwd, ['rev-parse', '--show-toplevel']) || cwd;
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(root, 'tdd.config.json'), 'utf8'));
    if (typeof cfg.defaultBranch === 'string' && cfg.defaultBranch.trim()) return [cfg.defaultBranch.trim()];
  } catch (e) {
    // 없거나 못 읽으면 CLAUDE.md 로
  }
  try {
    const m = /기본 브랜치\s*[:：]\s*`([^`\s]+)`/.exec(fs.readFileSync(path.join(root, 'CLAUDE.md'), 'utf8'));
    if (m) return [m[1]];
  } catch (e) {
    // 없으면 기본값
  }
  return ['main', 'master'];
}

/**
 * 셸 명령에서 기본 브랜치로 가는 `git push`를 찾는다.
 * 대상이 기본 브랜치인 push(`git push origin main`, `HEAD:main`, `refs/heads/main`, 삭제 포함)와
 * 현재 브랜치가 기본 브랜치일 때 대상 없는 push·`HEAD` push, 기본 브랜치가 로컬에 있을 때 `--all`·`--branches`,
 * `--mirror`는 늘(로컬에 없는 브랜치를 원격에서 지워 원격 기본 브랜치를 지울 수 있다).
 * @param {string} command
 * @param {{ current: string, defaults: string[], local?: string[] }} ctx 현재 브랜치 이름(분리된 HEAD 면 ''), 기본 브랜치 목록, 로컬 브랜치 이름들
 * @returns { segment, branch, setOpt? } 또는 null(setOpt 는 막은 --all·--mirror 등)
 */
function defaultBranchPush(command, { current = '', defaults = [], local = [] } = {}) {
  const isDefault = (name) => !!name && defaults.includes(name);
  for (const p of pushCommands(command)) {
    if (p.branchSetOpt) {
      const branch = defaults.find((d) => local.includes(d)) || (p.branchSetOpt === '--mirror' ? defaults[0] : '');
      if (branch) return { segment: p.segment, branch, setOpt: p.branchSetOpt };
      continue;
    }
    if (p.setOpt) continue;
    const refspecs = p.positionals.slice(1);
    if (refspecs.length === 0) {
      if (isDefault(current)) return { segment: p.segment, branch: current };
      continue;
    }
    for (const spec of refspecs) {
      const r = spec.replace(/^\+/, '');
      let dest = p.del ? r : r.includes(':') ? r.slice(r.indexOf(':') + 1) : r;
      if (dest === 'HEAD' || dest === '@') dest = current;
      dest = dest.replace(/^refs\/heads\//, '');
      if (isDefault(dest)) return { segment: p.segment, branch: dest };
    }
  }
  return null;
}

/** 기본 브랜치 대상 push 를 막을 때 보여 줄 문장 */
function defaultBranchHelp({ branch, setOpt }) {
  if (setOpt === '--mirror') {
    return (
      `\`--mirror\` 는 로컬 브랜치를 모두 보내고 로컬에 없는 원격 브랜치를 지웁니다. 기본 브랜치(${branch})를 덮어쓰거나 지울 수 있습니다. ` +
      '보낼 브랜치를 지정해 `git push -u origin <브랜치>` 로 push 한 뒤 MR 로 합칩니다. 머지는 사람이 합니다.'
    );
  }
  if (setOpt) {
    return (
      `\`${setOpt}\` 는 로컬의 기본 브랜치(${branch})도 보냅니다. 기본 브랜치에는 직접 push 하지 않습니다. ` +
      '보낼 브랜치를 지정해 `git push -u origin <브랜치>` 로 push 한 뒤 MR 로 합칩니다. 머지는 사람이 합니다.'
    );
  }
  return (
    `기본 브랜치(${branch})에는 직접 push 하지 않습니다. 작업 브랜치를 만들어(\`git switch --no-track -c <브랜치> origin/${branch}\`) ` +
    '커밋을 옮기고, `git push -u origin <브랜치>` 뒤 MR 로 합칩니다. 머지는 사람이 합니다.'
  );
}

function gitOut(cwd, args, env) {
  try {
    return execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch (e) {
    return '';
  }
}

/**
 * 현재 브랜치의 upstream 이 이름이 다른 브랜치(예: feature/x 의 upstream 이 origin/main)인지 본다.
 * @returns { branch, upstream } 또는 null(upstream 없음·이름 같음·git 저장소 아님·분리된 HEAD)
 */
function upstreamMismatch(cwd) {
  const branch = gitOut(cwd, ['symbolic-ref', '-q', '--short', 'HEAD']);
  if (!branch) return null;
  const merge = gitOut(cwd, ['config', '--get', `branch.${branch}.merge`]);
  if (!merge) return null;
  const name = merge.replace(/^refs\/heads\//, '');
  if (name === branch) return null;
  const remote = gitOut(cwd, ['config', '--get', `branch.${branch}.remote`]);
  return { branch, upstream: remote && remote !== '.' ? `${remote}/${name}` : name };
}

/**
 * 커밋 작성자로 쓸 user.name·user.email 이 없으면 빠진 키 목록을 돌려준다.
 * git 설정(저장소·전역·시스템)과 환경변수(GIT_AUTHOR_*·GIT_COMMITTER_*·EMAIL)를 함께 본다.
 * @returns 예: ['user.email'], 모두 있으면 []
 */
function missingIdentity(cwd, env = process.env) {
  const missing = [];
  const fromEnv = (k) => !!(env[`GIT_AUTHOR_${k}`] && env[`GIT_COMMITTER_${k}`]);
  if (!fromEnv('NAME') && !gitOut(cwd, ['config', '--get', 'user.name'], env)) missing.push('user.name');
  if (!fromEnv('EMAIL') && !env.EMAIL && !gitOut(cwd, ['config', '--get', 'user.email'], env)) missing.push('user.email');
  return missing;
}

/** 빠진 작성자 설정을 채우는 방법(사람에게 보여 줄 문장) */
function identityHelp(missing) {
  return (
    `git 작성자(${missing.join(', ')})가 설정되지 않아 커밋이 막히거나 잘못된 작성자로 남을 수 있습니다. 터미널에서 설정하세요: ` +
    '`git config --global user.name "이름"`, `git config --global user.email "메일 주소"` (확인: `git config user.email`).'
  );
}

/** upstream 이 다른 이름일 때 바로잡는 방법 */
function upstreamHelp({ branch, upstream }) {
  return (
    `현재 브랜치 ${branch} 의 upstream 이 ${upstream} 입니다. 대상 없이 \`git push\` 하면 ${upstream} 으로 갈 수 있습니다. ` +
    `\`git branch --unset-upstream\` 으로 지우고, push 는 \`git push -u origin ${branch}\` 처럼 대상을 주세요.`
  );
}

module.exports = { barePush, pushCommands, defaultBranches, defaultBranchPush, defaultBranchHelp, upstreamMismatch, missingIdentity, identityHelp, upstreamHelp };
