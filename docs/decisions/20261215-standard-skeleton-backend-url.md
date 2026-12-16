---
title: 생성 골격의 /api 프록시 대상은 BACKEND_URL 환경변수(없으면 기본 포트), 화면 대조는 같은 hash 면 reload 후 확인
date: 2026-12-15
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

파일럿 2차 P1(v0.8.0) 3·5번.

1. React·Vue `vite.config.js`: `server: { proxy: { '/api': process.env.BACKEND_URL || 'http://localhost:<기본 포트>' } }`. Angular: `proxy.conf.json` 대신 `proxy.conf.cjs`(`module.exports`, 같은 식), `angular.json` serve `proxyConfig`도 그 파일. 백엔드를 다른 포트로 띄우면 `BACKEND_URL=http://localhost:<포트> npm run dev -- --port <프런트 포트>`(PowerShell `$env:BACKEND_URL='…'; …`). 생성 안내·CLAUDE.md·`compare-screens`에 사용법. 설정 파일을 임시로 고치는 방식은 이전 골격(고정 대상)에만 쓴다.
2. `compare-screens`: hash 라우팅 앱에서 같은 hash 로 이동하면 SPA 상태(입력값·결과·팝업·스토어)가 남으므로 상태마다 reload 한 뒤 확인하고 찍는다.

내가 정한 값(다르게 정하면 바꾼다):

- 변수 이름 `BACKEND_URL`, 값은 주소 전체(포트만이 아니라 호스트도 바꿀 수 있게).
- Angular 는 JSON 이 환경변수를 읽지 못해 `.cjs`로 바꿨다. `@angular/build:dev-server`는 JS 프록시 설정을 읽는다. 생성 테스트는 파일을 require 해 대상을 확인했지만 실제 `ng serve`로 띄워 보지는 않았다(확인 필요).
- Flutter 는 개발 서버 프록시가 없어 그대로.

## 이유

포트 충돌로 다른 포트에 띄울 때마다 설정 파일을 고치고 되돌리면 실수로 커밋되기 쉽다.

## 영향

- 새로 만드는 프로젝트만 해당. 이미 만든 프로젝트는 `vite.config.js`의 대상 문자열을 `process.env.BACKEND_URL || '…'`로 직접 바꾸고, Angular 는 `proxy.conf.cjs`를 만들고 `angular.json`의 `proxyConfig`를 바꾼다.

## 관련

`20261215-standard-skeleton-api-proxy`, `20261215-standard-screen-compare-db-script`
