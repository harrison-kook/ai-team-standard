---
title: 생성기 package-lock.json — verify 와 상관없이 npm install --package-lock-only 로 만든다
date: 2026-12-18
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

PM 확정(2026-12-18, v0.9.2 A-3).

1. JS 프런트(package.json 있고 lock 없음)마다 생성기가 첫 커밋 전에 `npm install --package-lock-only --no-audit --no-fund`를 돌려 `package-lock.json`을 첫 커밋에 넣는다. "만든 뒤 테스트를 돌려 본다"(verify) 칸과 상관없다.
2. 실패해도 생성·첫 커밋은 계속한다. 결과 단계 `package-lock (<폴더>)`를 실패로 보이고, 그 폴더에서 `npm install` 뒤 lock 을 커밋하라고 안내한다. 생성 안내(notes)에도 같은 문구.
3. 화면에 끄는 칸은 두지 않는다. API 옵션 `lock: false`만 둔다(오프라인 자동화용). npm 명령은 `opts.npm` 또는 환경변수 `TEAM_TDD_NPM`으로 바꿀 수 있다(테스트용, 기본 `npm`).
4. CI 프로필의 `npm ci`는 그대로 둔다(lock 이 없을 때 `npm install`로 대신하는 안은 쓰지 않는다).

## 이유

파일럿은 verify 를 꺼서 lock 없이 첫 커밋 → CI `npm ci` 실패 → 따로 lock 커밋을 했다. CI 가 `npm install`로 대신하면 실행마다 의존성이 달라지고(재현성), 캐시 키(`package-lock.json` 해시)가 비며, init-project 로 표준을 입힌 기존 프로젝트 CI 도 바뀐다. `--package-lock-only`는 tarball 을 받지 않아 빠르다. 레지스트리 주소는 생성 PC 의 `.npmrc`를 따른다(일반 lock 과 같다).

확인(2026-12-18): verify 끔으로 만든 GitHub·GitLab 표본 모두 lock 이 첫 커밋에 있고, 새 clone 에서 `npm ci && npm test`(npm 11) 통과, Docker `node:22`(npm 10.9)에서 `npm ci` + vitest 통과.

## 영향

`scripts/new-project/write.cjs`(`ensurePackageLock`), `generate.cjs` 안내, `ui.html` 칸 설명. 생성 시간이 프런트마다 수 초~수십 초 늘고, 생성에 네트워크(npm 레지스트리)가 필요하다(없으면 단계 실패 안내).

## 관련

`20261218-standard-generator-skeleton-v092`
