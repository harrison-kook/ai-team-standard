---
title: 생성 골격의 프런트 개발 서버는 /api 를 고른 백엔드의 기본 포트로 넘긴다
date: 2026-12-15
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

오너가 정한 표준 백로그 P1(v0.7.0) 3번. 현상: 생성 골격에 프록시가 없어 API 를 부르는 화면 기능은 new-feature 7단계(실제 실행)에서 항상 막혔다.

1. 카탈로그 백엔드마다 로컬 실행 기본 포트(`port`): Spring Boot(Gradle)·eGovFrame(Maven) 8080(Spring Boot 기본), ASP.NET Core 5000(`dotnet run`에 launchSettings 가 없을 때 Kestrel 기본), FastAPI 8000(uvicorn 기본). 실행 명령(`run`)은 바꾸지 않았다.
2. React·Vue: `vite.config.js`에 `server: { proxy: { '/api': 'http://localhost:<포트>' } }`. Angular: `proxy.conf.json`(`/api` → target, `secure: false`)과 `angular.json` serve `options.proxyConfig`. 백엔드가 없으면 넣지 않는다. Flutter 는 개발 서버 프록시가 없어 넣지 않았다.
3. 생성 CLAUDE.md 기술 스택에 "로컬 실행: 백엔드 http://localhost:<포트>, 프런트 개발 서버는 /api 를 백엔드로" 줄, 생성 안내(notes)에 바꿀 파일.

내가 정한 값(다르게 정하면 바꾼다):

- 프록시 경로는 `/api` 하나(골격 백엔드의 예시 API 가 `/api/health`). 다른 접두어는 프로젝트가 바꾼다.
- 포트 충돌로 백엔드를 다른 포트로 띄울 때는 `compare-screens` 스킬이 확인 동안만 프록시 대상을 임시로 바꾸고 되돌린다(커밋하지 않는다). 환경변수로 대상을 바꾸는 방식은 넣지 않았다(골격을 단순하게).

## 이유

가짜 API 테스트만 통과하고 실제로 띄우면 동작하지 않는 상태를 골격 단계에서 없앤다.

## 영향

- 새로 만드는 프로젝트만 해당. 이미 만든 프로젝트는 프런트 설정 파일에 직접 프록시를 넣어야 한다(플러그인 업데이트로는 바뀌지 않는다).

## 관련

`20261215-standard-undecided-behavior-run-check`
