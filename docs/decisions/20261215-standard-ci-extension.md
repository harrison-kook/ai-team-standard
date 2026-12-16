---
title: 생성 CI 확장 지점은 tdd.config.json 의 profiles[].ci 와 .gitlab-ci.local.yml, 격리 검사 작업은 Node 18 미만이면 멈춘다
date: 2026-12-15
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

파일럿 2차 P1(v0.8.0) 4번. 현상: `gen-gitlab-ci` 생성본을 손으로 고치면(DB 서비스·변수·스크립트) 재생성 때 사라졌다. JVM·python 이미지의 격리 검사 작업은 apt 로 nodejs 를 깔아 Node 버전이 이미지마다 달랐다. PM 이 추천안을 확인했다.

1. 프로필의 선택 항목 `ci`: `services`(이미지 문자열 또는 `{ "name": … }` 객체), `variables`, `scriptBefore`·`scriptAfter`(빌드·격리 검사 명령 앞뒤), `isolationImage`(격리 검사 작업만 쓰는 이미지). `services`·`variables`·스크립트는 그 프로필의 빌드 작업과 `test-isolation-<프로필>` 작업에 함께 넣는다(격리 검사도 테스트를 돌린다). 형식이 틀리면 생성기가 오류.
2. 생성본 위쪽에 `include: local .gitlab-ci.local.yml`(`rules: exists`, 파일이 없으면 무시). 새 작업이나 생성 작업에 **없는** 키를 더할 때 쓴다. GitLab 은 include 한 파일보다 `.gitlab-ci.yml`의 값을 우선하므로 생성 작업의 키는 덮어쓸 수 없다(가이드에 적었다, PM 지시). 숨은 템플릿 `extends` 방식은 같은 우선 규칙 때문에 덮어쓰기가 헷갈려 넣지 않았다.
3. 격리 검사 작업 `before_script`: node 설치 뒤 Node 18 미만이면 `isolationImage`를 안내하며 멈춘다. node 이미지 프로필은 고른 `node:<버전>` 태그 그대로다(세부 태그 고정은 하지 않는다, PM 확인).
4. 비밀값(PM 지시): `tdd.config.json`은 커밋되므로 이름이 `PASSWORD`·`PASSWD`·`TOKEN`·`SECRET`·`API_KEY`·`PRIVATE_KEY`·`CREDENTIAL`을 포함(대소문자 무시)하는 변수에 값이 직접 적혀 있으면 생성기(표준 오류)와 격리 검사가 WARN 을 낸다(최상위 `ci.variables`와 `profiles[].ci.variables`). `$VAR`·`${VAR}` 참조는 통과, 경고에 값은 넣지 않는다. 가이드에 "비밀값은 GitLab CI 변수로". (QA, 2026-12-16) 이름과 상관없이 값의 주소에 사용자정보(`스킴://사용자:비밀번호@`, 비밀번호 자리가 `$VAR` 참조뿐이면 통과)가 있어도 WARN 이고, `profiles[].ci.services[]` 객체의 `variables`도 같은 규칙으로 본다. 규칙은 `new-project/url.cjs`의 `leftoverCredentials`와 같지만 `tools/tdd`에 함께 복사되지 않아 `lib/tdd-config.cjs`에 따로 둔다.
5. (이월, 2026-12-16) 격리 검사 종료 2 허용 `profiles[].ci.isolationAllowEnvError`(참거짓, 기본 `false`). `true`면 생성 CI 의 그 프로필 `test-isolation-<프로필>` 작업에만 `allow_failure: { exit_codes: [2] }`를 넣는다(환경 오류 ERROR 는 경고로 넘어가고 FAIL, 종료 1 은 그대로 막는다). 빌드 작업·다른 프로필에는 넣지 않는다. 참거짓이 아니면 생성기와 `loadConfig`(격리 검사·hook)가 오류. 가이드 권장 순서: 1) CI 용 격리 검사 명령(`isolation`)·건너뛰기로 외부 의존 테스트를 빼고 건너뜀 WARN 대로 로컬 Red 첨부, 2) 종료 2 허용은 최후 수단이고 이때 MR 설명에 로컬 Red 결과 첨부. init-project 는 먼저 제안하지 않고 1) 로도 안 될 때만 묻는다. MR 템플릿의 로컬 Red 첨부 항목과 review-mr 점검에 이 경우를 더했다.

내가 정한 값(다르게 정하면 바꾼다):

- 스크립트 앞뒤 이름은 GitLab 의 `before_script`·`after_script`(항상 도는 뒷정리)와 헷갈리지 않게 `scriptBefore`·`scriptAfter`.
- 비밀값은 경고만 하고 생성은 한다(테스트용 고정값일 수 있다).
- 한계: `scriptBefore`·`scriptAfter`·`setup` 명령 안에 적은 비밀값(예: `mysql -pabc`)은 검사하지 않는다(명령 문법이 제각각이라 오탐이 많다). 리뷰에서 본다.
- (QA, 2026-12-16) `scriptBefore`·`scriptAfter` 줄은 따옴표 문자열(JSON 형태)로 쓴다. 따옴표 없이 쓰면 `echo a: b`는 매핑, `echo hi # note`는 잘림, `*.sh`·`"q" a`·`%x`·`@x`·백틱·`> x`는 YAML 오류였다. 프리셋의 `setup`·`buildCommand`는 기존 출력(`- ./gradlew build`)을 테스트가 고정하고 있어 이번에는 그대로 두었다.
- `scriptAfter`는 같은 `script` 안이라 앞 명령이 실패하면 돌지 않는다. 정리용은 `after_script`(가이드에 적었다).
- `include:rules:exists`는 GitLab 15 대 이후 기능이다. 그보다 오래된 GitLab 이면 빈 `.gitlab-ci.local.yml`을 두거나 include 줄을 지운다.

## 이유

생성본은 언제든 다시 만들 수 있어야 한다. 손으로 고칠 곳을 생성본 밖으로 빼면 재생성해도 남는다.

## 영향

- `isolationAllowEnvError`는 기본 `false`라 기존 프로젝트는 그대로다. 쓰려면 `tdd.config.json`에 넣고 `.gitlab-ci.yml`을 다시 만든다.
- 플러그인 업데이트(0.8.0) 뒤 init-project 로 `.gitlab-ci.yml`을 다시 만들어야 include·Node 확인·`profiles[].ci`가 들어간다. 손으로 고친 생성본은 그 내용을 `profiles[].ci`·`.gitlab-ci.local.yml`로 옮긴 뒤 재생성한다.

## 관련

`20261208-standard-ci-build-runs-tests`, `20261211-standard-ci-lfs`
