---
title: 생성기 마켓플레이스 주소 — 표준 저장소 주소를 설치 정보에서 얻고, ref 는 쓰지 않는다
date: 2026-12-18
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

PM 확정(2026-12-18, v0.9.2 A-1).

1. `.claude/settings.json`·`team-setup.md`의 마켓플레이스 주소는 **team-tdd 플러그인을 받는 표준 저장소 주소**다. 만들 프로젝트의 저장소 주소가 아니다. 생성기에 주소를 박지 않는다.
2. 기본값 순서: 화면 입력 > 화면을 띄운 표준 저장소 체크아웃의 origin > 설치본이면 같은 `plugins` 폴더의 `known_marketplaces.json`(설치 경로 `plugins/cache/<마켓플레이스>/<플러그인>/<버전>`의 마켓플레이스 이름으로 찾는다. `git` → url, `github` → `https://github.com/<repo>.git`). 계정·토큰은 지우고, 읽을 수 없으면 빈 값(지금처럼 settings.json 을 만들지 않는다).
3. 주소의 마지막 경로 이름(`.git` 제외, 대소문자 무시)이 프로젝트 이름과 같으면 검증 오류로 막는다.
4. `extraKnownMarketplaces` source 에 `ref`를 쓰지 않는다. 표준 저장소의 기본 브랜치를 따른다. 고정 태그는 릴리스 태그 절차가 생긴 뒤의 백로그.
5. `team-setup.md` 2절: 프로젝트 플랫폼과 상관없이 같은 표준 저장소에서 받는다. 표준 저장소에 접근할 수 없는 GitHub 프로젝트 팀원은 표준 담당이 알려 주는 GitHub 미러 주소를 대신 쓰고 settings.json 주소도 맞춘다(회사·주소 이름은 적지 않는다).
6. 마켓플레이스 이름(`ai-team-standard`)은 표준 저장소 `marketplace.json`의 `name`으로 정해지므로 설치 정보에서 따로 얻지 않는다(분석의 "이름도 설치 정보에서" 안은 쓰지 않음).

## 이유

파일럿(GitHub)에서 생성 프로젝트의 settings.json·team-setup 이 그 프로젝트 자신을 가리켜 새 팀원이 플러그인을 설치할 수 없었다. 원인은 설치본(`plugins/cache/...`)이 git 저장소가 아니라 기본값이 늘 비어 있었고, 사용자가 칸에 프로젝트 주소를 넣은 것이다. `ref: main`은 표준 저장소 브랜치라 틀린 값은 아니었으나, 프로젝트 기본 브랜치와 헷갈렸다.

확인(2026-12-18, 이 PC): 격리된 `CLAUDE_CONFIG_DIR`·새 빈 폴더에서 `claude plugin marketplace add <표준 저장소 주소> --scope project` → `claude plugin install team-tdd@ai-team-standard --scope project` 성공. Claude Code 가 직접 쓴 project settings 도 `ref` 없는 `{ "source": "git", "url": … }` 형식이었다. settings.json 만 있는 폴더에서 CLI `plugin install`은 마켓플레이스를 등록하지 않는다(대화형 신뢰 확인 뒤에만 등록 — `ref` 유무와 무관, team-setup 이 이미 안내).

## 영향

- `scripts/new-project/write.cjs`(`marketplaceFromInstall`), `server.cjs`(기본값 순서), `generate.cjs`(검증), `templates/claude/settings.json`(ref 제거), `ui.html`(칸 설명), `templates/project-docs/guide/team-setup.md`, `skills/init-project/SKILL.md` 7번.
- 이미 만든 프로젝트는 settings.json·team-setup 의 주소를 표준 저장소 주소로 사람이 고친다.

## 관련

`20261218-standard-github-support`
