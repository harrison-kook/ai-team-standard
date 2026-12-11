// Git 주소에서 계정·토큰을 지운다(생성 파일·화면 기본값에 비밀값이 들어가지 않게).
'use strict';

/**
 * 계정·토큰을 지운 주소. scheme://사용자정보@호스트 의 사용자정보와 쿼리 문자열을 지운다.
 * ssh 계열은 사용자명만 남긴다(ssh://git@host/...). scp 형식(git@host:group/repo.git)은 그대로 둔다.
 */
function stripUrlCredentials(url) {
  return url; // 스텁
}

module.exports = { stripUrlCredentials };
