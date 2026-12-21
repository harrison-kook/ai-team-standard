---
title: 이 저장소에서는 Claude 가 MR 을 만들 때 파이프라인 통과 시 자동 머지를 예약한다
date: 2026-12-11
area: repo
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

사용자가 정한 것(2026-12-11):

1. **이 저장소(ai-team-standard)에서만** Claude 가 MR 을 만들 때 `glab mr merge <번호> --auto-merge` 로 자동 머지를 예약한다. 그러면 파이프라인이 통과할 때 GitLab 이 머지한다. 사람이 머지 버튼을 따로 누르지 않는다.
2. push 와 MR 생성은 지금처럼 사용자가 요청하거나 허락했을 때만 한다. 자동 머지 예약은 사용자가 MR 생성을 요청했을 때 그 요청에 포함된 것으로 본다.
3. 파이프라인이 실패하면 머지되지 않는다. Claude 는 실패를 고쳐서 통과시키려고 다시 push 하지 않는다. 결과를 사용자에게 알리고 지시를 기다린다.

내가 정한 값(다르게 정하면 바꾼다):

- 예약할 때 원본 브랜치 삭제를 함께 건다(MR 을 만들 때 `--remove-source-branch`).
- 머지가 끝난 뒤의 로컬 정리(`main` 최신화, 작업 브랜치 삭제)는 사용자가 요청할 때 한다.

## GitHub 갈래 (2026-12-21 추가)

GitHub 이식(`20261221-repo-github-port`) 뒤 작업·PR 은 GitHub 에서 한다. 같은 규칙을 GitHub 에서는 다음 순서로 한다.

1. 사용자가 PR 생성을 요청했을 때만 예약한다(위 2번과 같다).
2. 예약 전에 확인한다: 저장소 설정의 자동 머지 허용(`gh api repos/harrison-kook/ai-team-standard --jq .allow_auto_merge`가 `true`), 기본 브랜치 보호의 필수 체크가 `team-tdd-standard`(`.github/workflows/ci.yml`의 집계 잡), PR 의 체크가 시작됐다(`gh pr checks <번호>`).
3. 모두 맞으면 `gh pr merge <번호> --auto --merge --match-head-commit <HEAD 해시>`로 예약한다. HEAD 가 바뀌면 GitHub 가 예약을 거부한다. 하나라도 안 맞으면 예약하지 않는다. 사용자에게 알리고 사람이 머지한다.
4. 체크가 실패하면 위 3번과 같다(고치려고 다시 push 하지 않고 알린다). 머지 뒤 브랜치 삭제는 저장소 설정(`delete_branch_on_merge`)이 한다.
5. GitLab 은 보관 전까지 미러라 GitLab 에서는 MR 을 만들지 않는다. 다만 GitLab 에서 MR 을 만들라는 요청이 따로 있으면 위 GitLab 순서를 쓴다.

## 이유

MR !5(README 한 줄 수정)에서 파이프라인이 통과한 뒤에도 머지를 기다려야 했다. 이 저장소는 사용자 혼자 관리하고, 모든 MR 이 파이프라인(`npm test`)을 거친다. 그래서 사람이 머지 버튼을 누르는 단계를 없애기로 했다.

## 영향

- 이 저장소의 `CLAUDE.md` 에 예외로 적는다.
- 팀 공통 규칙(`plugins/team-tdd/rules/core.md` 의 "머지는 사람이 한다")과 템플릿은 **바꾸지 않는다**. 이 플러그인을 쓰는 다른 프로젝트는 지금 규칙 그대로다. 그래서 플러그인 버전도 올리지 않는다.
- 이 결정 자체를 담은 MR 은 자동 머지를 걸지 않는다. 사람이 머지하며, 머지한 뒤의 MR 부터 적용한다.

## 관련

`20261207-standard-plugin`, `20261221-repo-github-port`
