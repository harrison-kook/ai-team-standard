// Git 주소에서 계정·토큰을 지운다(생성 파일·화면 기본값에 비밀값이 들어가지 않게).
'use strict';

/**
 * 계정·토큰을 지운 주소. scheme://사용자정보@호스트 의 사용자정보와 쿼리 문자열을 지운다.
 * ssh 계열은 사용자명만 남긴다(ssh://git@host/...). scp 형식(git@host:group/repo.git)은 그대로 둔다.
 * 지운 뒤에도 사용자정보(:…@)가 남으면 UrlCredentialError 를 던진다.
 */
function stripUrlCredentials(url) {
  const clean = stripOnce(url);
  if (leftoverCredentials(clean)) throw new UrlCredentialError();
  return clean;
}

function stripOnce(url) {
  const m = /^([a-z][a-z0-9+.-]*:\/\/)([^/?#]*)([^?#]*)(?:\?[^#]*)?(#.*)?$/i.exec(String(url));
  if (!m) return url; // scp 형식·로컬 경로
  const [, scheme, authority, rest, hash = ''] = m;
  const at = authority.lastIndexOf('@');
  let host = authority;
  if (at >= 0) {
    host = authority.slice(at + 1);
    // ssh 계열은 접속 사용자명(git 등)이 필요하다. 비밀번호(:뒤)만 지운다
    if (/ssh/i.test(scheme)) host = `${authority.slice(0, at).split(':')[0]}@${host}`;
  }
  return scheme + host + rest + hash;
}

/**
 * 계정·토큰을 지운 뒤에도 사용자정보(`:…@`)가 남았는지 본다(인코딩 안 한 비밀번호의 / · # · ?, scp 형식 user:토큰@).
 * 남았으면 stripUrlCredentials 가 오류를 던진다(비밀값이 생성 파일에 들어가지 않게 멈춘다).
 */
function leftoverCredentials(url) {
  const u = String(url || '');
  if (/^[A-Za-z]:[\\/]/.test(u)) return false; // Windows 로컬 경로
  const rest = u.replace(/^[a-z][a-z0-9+.-]*:\/\//i, ''); // 스킴의 :// 는 빼고 본다
  return /:[^@]*@/.test(rest);
}

/** 정화할 수 없는 주소(비밀값은 메시지에 넣지 않는다) */
class UrlCredentialError extends Error {
  constructor() {
    super(
      '주소에서 계정·토큰을 지우지 못했습니다(비밀번호에 / # ? 같은 문자가 인코딩되지 않았거나 user:토큰@호스트 형식). ' +
        '계정·토큰을 뺀 주소(https://호스트/그룹/저장소.git)를 넣고, 인증은 git 자격 증명(credential helper·SSH 키)으로 하세요.',
    );
    this.name = 'UrlCredentialError';
  }
}

module.exports = { stripUrlCredentials, leftoverCredentials, UrlCredentialError };
