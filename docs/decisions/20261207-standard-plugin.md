---
title: 팀 공통 규칙을 언어 무관 Claude Code 플러그인(team-tdd)과 초기화 스킬로 표준화한다
date: 2026-12-07
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

사용자가 정한 것(2026-12-07):

1. 개발 소스를 뺀 규칙 기반(TDD 흐름, 역할 분리 hook, 테스트 격리 검사, 결정·미결 기록, MR 협업 스킬)을 표준화해, 개발 언어(Java·.NET·Python·JavaScript/TypeScript 등)와 무관하게 팀원이 CLAUDE.md 를 읽고 같은 방식으로 함께 일하게 한다.
2. 배포 형태는 **Claude Code 플러그인 + 초기화 스킬**이다. 스킬·hook 은 플러그인으로 한 곳에서 배포·업데이트하고, 새 프로젝트에서는 초기화 스킬이 CLAUDE.md·project-docs·CI 골격·언어 설정 파일을 만든다.
3. 저장소는 로컬(`c:\git\ai-team-standard`)에 만들어 커밋까지 하고, GitLab 프로젝트 생성(이름·그룹·공개 범위)과 push 는 사용자가 한다.
4. 기존 사내 프로젝트는 그대로 둔다(표준은 새 프로젝트부터).
5. 처음부터 지원할 언어: Java(Gradle/Maven), .NET(C#), Python, JavaScript/TypeScript. 객체지향 언어 위주로, 프런트는 다양하게.

내가 정한 값(다르게 정하면 바꾼다):

- 이름: 마켓플레이스 `ai-team-standard`, 플러그인 `team-tdd`.
- 언어 차이는 프로젝트 루트의 `tdd.config.json`(프로필별 테스트·구현 경로, 테스트·빌드·Red 확인 명령)에 모은다. 프리셋 9종: java-gradle, java-maven, kotlin-gradle, dotnet, python-pytest, js-vitest(React·Vue·Svelte 등), js-jest, angular, flutter.
- 플러그인은 CLAUDE.md·`.claude/rules`를 배포할 수 없어서(공식 문서), 공통 규칙은 SessionStart hook 이 세션 맥락에 넣고 프로젝트 CLAUDE.md 에는 프로젝트 전용 내용만 둔다. 둘이 다르면 프로젝트 CLAUDE.md 가 우선한다.
- CI 에는 플러그인이 없으므로 격리 검사·목록 스크립트는 초기화 때 프로젝트의 `tools/tdd/`로 복사한다.
- 스크립트는 셸 대신 Node(18+, 외부 패키지 없음)로 쓴다(Windows·Linux·CI 이미지 공통). 프로필 명령은 POSIX 셸로 실행하고, Windows 에서는 Git for Windows 의 bash 를 찾아 쓴다.
- 협업 플랫폼은 GitLab(glab, MR 템플릿, GitLab CI) 기준이다.
- 사내 프로젝트 운영에서 얻은 규칙을 일반화해 넣었다: 구현 커밋이 없는 MR 은 Red 확인 생략, 알 수 없는 `AI_ROLE` 값은 오타로 보고 차단, 역할 세션인데 설정이 없으면 차단, CI 는 MR 에서 바뀐 프로필만 빌드, JUnit 결과는 영문 이름으로 복사해 올림.

## 이유

사내 프로젝트에서 쓰던 규칙의 절반 이상이 언어와 무관한 작업 방식이었고, Java·React 에 묶인 부분은 경로·명령뿐이었다. 플러그인으로 두면 규칙을 고칠 때 모든 프로젝트가 업데이트로 받는다.

## 영향

- 새 프로젝트는 플러그인 설치 → `/team-tdd:init-project`로 시작한다.
- 확인: 단위·통합 테스트 58개, `claude plugin validate`(플러그인·마켓플레이스) 통과, 생성한 CI 예시 `glab ci lint` 통과, 실제 Claude 세션에서 공통 규칙 주입과 implementer 의 테스트 수정 차단 확인.
- 아직 실제 프로젝트에 적용해 보지 않았다(init-project 의 첫 사용이 시험이다).

## 관련

사내 프로젝트의 `20261204-dev-test-isolation`, `20261207-gitlab-ci-pipeline`, `20261207-shared-test-context`(출발점)
