// 생성 화면(ui.html)이 쓰는 순수 함수. 서버가 ui.html 의 자리표시 주석(UI_LOGIC) 자리에 이 파일을 그대로 넣고(브라우저),
// 테스트는 require 한다(Node). 브라우저에서도 돌아야 하므로 require 를 쓰지 않는다.
'use strict';

/**
 * '프로젝트 만들기' 버튼이 왜 안 눌리는지 버튼 옆에 보일 안내.
 * @param {string[]} errors 미리보기 검증 오류
 * @returns {null | { count: number, first: string, text: string }} 오류가 없으면 null(안내를 숨긴다)
 */
function blockedReason(errors) {
  const list = (errors || []).filter(Boolean);
  if (list.length === 0) return null;
  const first = String(list[0]);
  return { count: list.length, first, text: `아직 만들 수 없습니다 — 확인할 것 ${list.length}개 남음: ${first}` };
}

/**
 * 프로젝트를 만든 뒤 보일 원격 저장소 안내(플랫폼별).
 * @param {string} platform 'gitlab'(없으면 이것) 또는 'github'
 */
function remoteHint(platform) {
  const base = '다음: 그 폴더를 Claude Code 로 열고 project-docs/guide/team-setup.md 를 따라 팀원 설정을 합니다. ';
  if (platform === 'github') return base + 'GitHub 원격 저장소는 직접 만들어 연결하세요. 워크플로 파일(.github/workflows/)을 push 하려면 gh auth refresh -s workflow 로 토큰에 workflow 권한을 더하세요.';
  return base + 'GitLab 원격 저장소는 직접 만들어 연결하세요.';
}

if (typeof module !== 'undefined' && module.exports) module.exports = { blockedReason, remoteHint };
