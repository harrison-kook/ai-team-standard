// git 상태 점검 공통 로직: push 대상(upstream) 위험, git 작성자(user.name·user.email) 누락.
// 세션 시작 안내(session-context), push 확인 hook(guard-push), 새 프로젝트 첫 커밋(new-project/write)이 함께 쓴다.
// 외부 패키지 없이 Node 18+ 에서 돈다.
'use strict';

/**
 * 셸 명령에서 대상 브랜치(refspec)를 주지 않은 `git push`를 찾는다.
 * 그런 push 는 upstream·push.default 설정에 따라 엉뚱한 브랜치(예: main)로 갈 수 있다.
 * @returns 찾은 명령 조각(문자열), 없으면 ''
 */
function barePush(command) {
  throw new Error('구현 전');
}

/**
 * 현재 브랜치의 upstream 이 이름이 다른 브랜치(예: feature/x 의 upstream 이 origin/main)인지 본다.
 * @returns { branch, upstream } 또는 null(upstream 없음·이름 같음·git 저장소 아님·분리된 HEAD)
 */
function upstreamMismatch(cwd) {
  throw new Error('구현 전');
}

/**
 * 커밋 작성자로 쓸 user.name·user.email 이 없으면 빠진 키 목록을 돌려준다.
 * git 설정(저장소·전역·시스템)과 환경변수(GIT_AUTHOR_*·GIT_COMMITTER_*·EMAIL)를 함께 본다.
 * @returns 예: ['user.email'], 모두 있으면 []
 */
function missingIdentity(cwd, env = process.env) {
  throw new Error('구현 전');
}

module.exports = { barePush, upstreamMismatch, missingIdentity };
