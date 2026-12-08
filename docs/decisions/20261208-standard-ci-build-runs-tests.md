---
title: CI 빌드 작업이 모든 프리셋에서 테스트를 돌리게 하고, Karma 는 root 컨테이너에서 --no-sandbox 로 띄운다
date: 2026-12-08
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

사용자가 정한 것(2026-12-08):

1. CI 테스트 누락은 프리셋의 `buildCommand`에 테스트를 넣는 방법으로 고친다(CI 생성기는 그대로 `buildCommand` 하나만 돌린다).

내가 정한 값(다르게 정하면 바꾼다):

- `buildCommand`를 바꾼 프리셋:
  - `dotnet`: `dotnet build` → `dotnet test`(빌드도 한다)
  - `js-vitest`·`js-jest`: `npm run build` → `npm test && npm run build`
  - `angular`(Karma): `npx ng build` → `npx ng test --watch=false --browsers=ChromeHeadless && npx ng build`
- Gradle(`./gradlew build`)·Maven(`./mvnw -q verify`)은 빌드 단계가 테스트를 포함해 그대로 둔다. 나머지 프리셋은 `buildCommand`에 `testCommand`가 들어 있어야 한다(`tests/profiles.test.cjs`가 확인).
- `angular`(Karma) 프리셋의 CI 는 `--no-sandbox`를 붙여 chromium 을 실행하는 래퍼(`/usr/local/bin/chromium-ci`)를 만들고 `CHROME_BIN`을 그 래퍼로 둔다. 프로젝트 파일(karma.conf)은 바꾸지 않고, 로컬 개발 환경에도 영향이 없다.
- 이미 표준을 적용한 프로젝트는 `tdd.config.json`에 예전 명령이 복사돼 있어 프리셋만 고쳐서는 바뀌지 않는다. `init-project` 갱신 모드가 프로필 명령을 프리셋과 비교해, 다르면 바꿀지 묻는다.

## 이유

CI 빌드 작업은 `buildCommand`만 돌리는데 위 4개 프리셋은 빌드만 해서, 테스트가 깨진 MR 도 파이프라인을 통과했다. 격리 검사는 구현 전 Red 만 보고 최종 코드의 Green 은 보지 않는다.

Karma 는 Docker 로 확인한 결과(Angular CLI 20 `ng new`, `node:22`), GitLab Docker 러너처럼 root 로 돌면 ChromeHeadless 가 "Running as root without --no-sandbox is not supported"로 뜨지 않았다. 그래서 테스트를 넣기만 하면 CI 가 늘 실패한다. 더 큰 문제는 격리 검사의 Red 확인이 이 브라우저 실행 실패를 Red 로 잘못 판정한다는 점이다(종료 코드 1).

## 영향

- 확인(2026-12-08, Docker):
  - React·Vue(`node:22`): `npm test && npm run build` → Vitest 1/1, 빌드 성공
  - ASP.NET Core .NET 8·9·10: `dotnet test` 1/1(이전 검사, `20261208-standard-skeleton-verify`)
  - Angular Karma(CLI 20, `node:22`, root): 생성한 CI 명령 그대로 → 래퍼 없이는 브라우저 실행 실패, 래퍼를 쓰면 Karma 2/2 성공 후 `ng build` 성공. 일부러 실패하는 테스트로 Red 가 진짜 테스트 실패로 나는 것도 확인
  - 생성한 `.gitlab-ci.yml`은 `glab ci lint` 통과
- 참고: Docker 확인 중 `node:22` 이미지의 `apt-get` 이 두 번 종료 코드 100 으로 실패했다가 다시 하면 성공했다(일시적 저장소 오류로 보임). CI 에서 같은 일이 생기면 작업이 실패로 드러나므로(잘못 통과하지 않음) 재시도는 넣지 않았다.
- 이전에 만든 `angular` 프로젝트의 격리 검사 Red 통과 기록은 브라우저 실행 실패였을 수 있다.
- 플러그인 버전 0.3.1.

## 관련

`20261208-standard-skeleton-verify`
