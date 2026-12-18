---
title: 원격 저장소 연결은 자동화하지 않고 안내 문서(remote-setup.md)로 한다(v0.9.3)
date: 2026-12-18
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

오너 결정(2026-12-18): 생성 화면의 원격 저장소 자동 연결은 하지 않는다. 팀원이 문서만 보고 연결할 수 있게 자세한 안내를 둔다.

- 새 템플릿 `templates/project-docs/guide/remote-setup.md`를 생성 결과에 넣는다(`{{DEFAULT_BRANCH}}`만 채운다). 생성 README "시작하기", CLAUDE.md 상세 문서 표, `team-setup.md`, 표준 저장소 `docs/getting-started.md`("만든 뒤 할 일"), `init-project` 템플릿 목록에서 가리킨다.
- GitHub·GitLab 을 나눠 순서대로: 1 준비(`gh auth status`·`glab auth status`) 2 빈 저장소 만들기(README·`.gitignore`를 더하면 안 되는 이유, GitHub Free 비공개 저장소의 보호·자동 머지 제약) 3 첫 push 4 저장소 설정 5 기본 브랜치 보호 6 첫 CI 확인, 공통 실패 표, 체크리스트. 명령과 화면 메뉴 경로를 함께 적는다.
- **첫 push 는 사람이 자기 터미널에서 한 번 한다.** `guard-push` hook 은 Claude Code 의 Bash·PowerShell 도구 호출만 보고(PreToolUse), 그중 기본 브랜치로 가는 `git push`를 막는다. 사람이 연 터미널은 보지 않는다. hook 은 `gh repo create … --push`를 git push 로 해석하지 않지만(실험: 종료 0), 우회 경로로 안내하지 않고 "사람이 한다"로 쓴다. 첫 push 는 보호 설정 전에 한다(첫 커밋을 PR 로 올리면 격리 검사가 골격 테스트를 새 테스트로 잡는다).
- GitHub 설정은 파일럿 값: `allow_auto_merge`·`delete_branch_on_merge` true, classic 브랜치 보호 `required_status_checks.contexts ["team-tdd"]`(strict false), `enforce_admins` false, 필수 리뷰 없음. 필수 체크는 워크플로의 결과 모음 작업 `team-tdd` 하나(생성 워크플로에서 작업 이름 확인). 화면 검색 목록에는 체크가 한 번 돈 뒤 보이고, API 로는 미리 넣을 수 있다.
- GitLab: `glab repo create <group>/<repo> --private --defaultBranch <기본 브랜치>`(`--readme` 없이), 설정 `only_allow_merge_if_pipeline_succeeds`·`remove_source_branch_after_merge`(`glab api -X PUT projects/:id`), 보호 브랜치 push 0(No one)·merge 40(Maintainer)(`protected_branches` 삭제 후 생성).
- 첫 CI 실패 표: `gradlew` Permission denied(0.9.2 이전 생성본·직접 추가), `npm ci` lock 없음, `workflow` scope, 첫 커밋 PR 격리 검사 FAIL, eGovFrame 저장소 차단, 로컬 JDK 툴체인. npm 11 의 설치 스크립트 건너뜀 경고는 무시해도 된다.

## 이유

파일럿(GitHub)에서 저장소 생성·첫 push·설정·보호를 PM 이 손으로 했고, 첫 CI 가 gradlew 실행 권한·lock 파일 없음으로 실패했다. 자동 연결은 계정·권한·요금제·사내 호스트마다 달라 생성기에 넣지 않는다.

## 영향

- 명령 옵션은 이 PC 의 `gh` 2.108.0·`glab` 1.135.0 `--help`로 확인했다(`gh repo create --public/--private/--source/--remote/--push`, `gh api -X/-F/--input/--jq`, `gh run list -L`·`gh run view --log-failed`, `glab repo create --defaultBranch/--private/--readme/--remoteName`, `glab api -X/-f`·`:id` 자리표시, `glab ci list/view`, `glab mr merge --auto-merge --sha`).
- 확인하지 못한 것: GitHub·GitLab 화면 메뉴 이름(문서의 메뉴 경로는 일반 GitHub·GitLab 화면 기준), GitLab REST(`projects/:id` 설정·`protected_branches`)의 실제 호출(파일럿 기록 없음), GitLab 첫 push 때 기본 브랜치 자동 보호 동작.

## 관련

`20261218-standard-generator-skeleton-v092`, `20261218-standard-generator-package-lock`, `20261218-standard-github-support`
