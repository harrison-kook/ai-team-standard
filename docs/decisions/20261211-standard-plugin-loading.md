---
title: 플러그인 설치는 PC 마다 CLI 로 한다 — 생성 화면의 마켓플레이스 주소 기본값, 미로드 안내
date: 2026-12-11
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

오너가 승인한 긴급 수정(2026-12-11, 파일럿 프로젝트의 작업 세션에 `team-tdd:*` 스킬이 없어 SKILL.md 를 직접 읽어 쓴 일).

원인(확인함): 플러그인이 그 PC 에 설치·등록된 적이 없었다. `claude plugin list`·`claude plugin marketplace list`에 `ai-team-standard`·`team-tdd`가 없고, 파일럿 저장소에는 `.claude/settings.json`이 없었다(생성 화면에서 마켓플레이스 주소를 비워 두면 만들지 않는다). 그 폴더에서 `claude -p`로 물으면 `team-tdd:` 스킬이 없고, `--plugin-dir <표준>/plugins/team-tdd`를 주면 10개가 모두 보인다. 작업 도구가 띄운 세션 특유의 문제가 아니라 설치 누락이다.

1. 팀원 설치 안내(`templates/project-docs/guide/team-setup.md`)는 어느 세션에서나 되는 CLI 두 줄(`claude plugin marketplace add <주소>`, `claude plugin install team-tdd@ai-team-standard`, 사용자 범위)을 기본으로 하고, `claude plugin list`로 확인하게 한다. 마켓플레이스 주소를 알면 생성기가 채운다(`{{MARKETPLACE_URL}}`). 설치할 수 없을 때의 임시 방법으로 `--plugin-dir`를 적는다.
2. 생성되는 `CLAUDE.md`에 "세션 맥락에 '팀 공통 규칙 (team-tdd 플러그인)'이 없거나 `team-tdd:` 스킬이 없으면 사용자에게 알리고 설치 안내로 보낸다, 스킬을 흉내 내지 않는다"를 넣는다. CLAUDE.md 는 플러그인 없이도 읽히므로 미로드를 알릴 수 있는 유일한 자리다.
3. 생성 화면의 마켓플레이스 주소 칸을 **화면을 띄운 표준 저장소의 origin 주소로 미리 채운다**. 표준 저장소 폴더 자체가 git 최상위가 아니면(플러그인 설치본 등) 비운다.
   - **계정·토큰 제거는 기본값과 화면 입력값 모두에 적용한다.** 사용자가 칸에 직접 입력하거나 붙여 넣은 주소도 생성기(`generate.cjs`의 입력 정리 단계)가 같은 함수(`new-project/url.cjs`의 `stripUrlCredentials`)로 지운 뒤 `team-setup.md`·`.claude/settings.json`에 넣는다. 지웠으면 생성 결과 안내에 한 줄 남긴다. 오류로 막지 않은 이유: 사내 Git 에서 복사한 clone 주소에 토큰이 붙어 오는 일이 흔하고, 지운 주소로도 각 PC 의 자격 증명(credential helper·SSH 키)으로 받을 수 있어 사용자에게 다시 입력시킬 이유가 없다.
   - 제거 규칙: `스킴://사용자정보@호스트`에서 사용자정보는 첫 `/` 앞의 마지막 `@`까지 본다. http 계열(`https`, `git+https` 등)은 사용자정보를 통째로 지우고, ssh 계열은 사용자명만 남긴다(`ssh://git@…`). 쿼리 문자열(`?private_token=…`)은 지운다. scp 형식(`git@host:group/repo.git`)과 로컬 경로는 그대로 둔다.
   - `.claude/settings.json`에는 주소를 `JSON.stringify`로 넣는다(역슬래시가 든 로컬 경로도 올바른 JSON).
   - `init-project` 스킬도 주소를 제안할 때 계정·토큰을 지운다.

내가 정한 값(다르게 정하면 바꾼다):

- 설치 범위는 사용자(user)를 권한다. project 범위는 저장소별 설정이고, 작업 도구가 만드는 다른 경로의 worktree 나 비대화형 세션에서 따로 신경 써야 한다. 사용자 범위는 PC 의 모든 폴더에서 로드된다.
- `.claude/settings.json`(extraKnownMarketplaces·enabledPlugins)은 계속 주소가 있을 때만 만든다. 대화형 세션에서 등록·설치를 안내하는 보조 수단일 뿐, 설치를 대신하지 않는다고 문서에 적었다.
- 설치 여부를 검사하는 스크립트는 만들지 않았다. 플러그인 hook 은 플러그인이 없으면 돌지 않고, `claude plugin list` 한 줄이 같은 일을 한다.

## 이유

설치 단계가 "저장소를 열면 등록된다 → 설치는 직접"이라 설정 파일이 없거나 비대화형 세션이면 아무 안내도 없었다. 플러그인이 없는 세션은 공통 규칙·역할 hook 도 없이 일하므로, 조용히 진행하지 말고 알려야 한다.

## 영향

- 이미 만든 저장소: `CLAUDE.md` 머리 인용에 미로드 안내 한 줄을, `project-docs/guide/team-setup.md` 2절을 새 템플릿으로 손으로 바꾼다. 각 PC 에서 1번 두 줄로 설치한다.
- 확인: `npm test` 145개 통과, `claude plugin validate` 두 곳 통과. 플러그인 버전 0.5.1.

## 관련

`20261207-standard-plugin`, `20261208-new-project-ui`, `20261211-standard-ci-lfs`
