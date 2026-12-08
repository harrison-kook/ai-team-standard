---
title: 생성기의 모든 골격을 Docker 로 검증하고, Angular 는 최소 골격(Angular 22 + Vitest)을 만든다
date: 2026-12-08
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

사용자가 정한 것(2026-12-08):

1. "골격 미검증"으로 표시되던 스택(ASP.NET Core, FastAPI, Flutter)을 검증해 표시를 없앤다. PC 에 SDK 를 설치하지 않고 Docker 의 공식 언어 이미지에서 확인한다.
2. Angular 는 공식 생성기 안내 README 대신 **다른 프런트처럼 최소 골격**을 만들고 같은 방식으로 검증한다.

내가 정한 값(다르게 정하면 바꾼다):

- Angular 골격은 `ng new`(Angular CLI 22.3.0) 기본 구성을 줄인 것이다. 라우터·favicon·prettier·.vscode 는 뺐다. 버전 선택지는 확인한 22 하나(`^22.3.0`, TypeScript `~6.0.2`)다.
- Angular 21 이후 `ng new` 의 기본 테스트는 Karma 가 아니라 unit-test 빌더(`@angular/build:unit-test`) + Vitest·jsdom 이다. 그래서 새 프리셋 **`angular-vitest`** 를 두고, 기존 `angular`(Karma, ChromeHeadless) 프리셋은 이미 있는 Karma 프로젝트를 위해 그대로 둔다. `init-project` 는 `angular.json` 의 `test` 빌더로 둘을 고른다.
- `angular-vitest` 의 `buildCommand` 는 `ng test --watch=false && ng build` 다. CI 빌드 작업이 `buildCommand` 만 돌리므로 테스트를 함께 넣었다. 브라우저가 필요 없어 CI 에서 chromium 을 설치하지 않는다.
- 검증 방법: 생성기로 프로젝트를 만들고 프로필의 CI 이미지(`ciImage`)에서 프리셋 `ci.setup` 다음 `buildCommand` 를 실행했다. 생성 직후에는 `package-lock.json` 이 없어 `npm ci` 대신 `npm install` 을 썼다(React·Vue 와 같다). `dotnet` 프리셋의 `buildCommand`(`dotnet build`)는 테스트를 돌리지 않아 `dotnet test` 를 따로 돌렸다.

## 이유

미검증 표시가 있으면 팀원이 그 스택을 고르기 망설이고, 첫 빌드 오류를 각자 고치게 된다. Docker 로 확인하면 PC 에 SDK 가 없어도 되고, 팀 CI 와 같은 이미지라 결과를 믿을 수 있다. Angular 는 안내 README 만으로는 첫 커밋부터 CI 가 실패해서, 다른 프런트처럼 바로 빌드·테스트되는 골격이 필요했다.

## 영향

- 확인(2026-12-08, Docker): 모두 통과.
  - ASP.NET Core .NET 8·9·10(`mcr.microsoft.com/dotnet/sdk:<버전>.0`): `dotnet build`, `dotnet test` 1/1
  - FastAPI Python 3.12·3.13(`python:<버전>`): `pip install -r requirements.txt`, pytest 1 passed
  - Flutter stable(`ghcr.io/cirruslabs/flutter:stable`): `flutter analyze` 문제 없음, `flutter test` 1/1
  - Angular 22 Node 22·24·26(`node:<버전>`): `ng test` 1/1, `ng build` 성공. `--include` 로 테스트 하나만 돌리는 Red 명령도 확인
- 카탈로그의 모든 스택이 `verified: true` 다. 미검증 표시 기능은 새 스택·버전을 넣을 때를 위해 남긴다.
- FastAPI 테스트에서 경고가 하나 나온다: Starlette 가 `httpx` 대신 `httpx2` 를 권한다(`StarletteDeprecationWarning`). 실패는 아니라 그대로 두었다.
- 함께 발견한 것(이번 변경에서 고치지 않음): CI 빌드 작업은 `buildCommand` 만 돌리는데, `dotnet`(`dotnet build`)·`js-vitest`·`js-jest`(`npm run build`)·`angular`(`ng build`) 프리셋은 이 명령이 테스트를 돌리지 않는다. 그 프로필은 CI 에서 전체 테스트가 돌지 않는다(격리 검사는 바뀐 테스트의 Red 만 본다).
- 플러그인 버전 0.3.0.

## 관련

`20261208-new-project-ui`
