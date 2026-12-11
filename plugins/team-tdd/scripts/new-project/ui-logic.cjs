// 생성 화면(ui.html)이 쓰는 순수 함수. 서버가 ui.html 의 /*__UI_LOGIC__*/ 자리에 이 파일을 그대로 넣고(브라우저),
// 테스트는 require 한다(Node). 브라우저에서도 돌아야 하므로 require 를 쓰지 않는다.
'use strict';

/**
 * '프로젝트 만들기' 버튼이 왜 안 눌리는지 버튼 옆에 보일 안내.
 * @param {string[]} errors 미리보기 검증 오류
 * @returns {null | { count: number, first: string, text: string }} 오류가 없으면 null(안내를 숨긴다)
 */
function blockedReason(errors) {
  throw new Error('아직 구현하지 않았다');
}

if (typeof module !== 'undefined' && module.exports) module.exports = { blockedReason };
