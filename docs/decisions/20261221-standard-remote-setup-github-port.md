---
title: 원격 연결 안내(remote-setup)에 표준 저장소 GitHub 이식을 실제로 따라 해 본 결과를 반영한다
date: 2026-12-21
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

표준 저장소를 GitHub 로 옮기며 `templates/project-docs/guide/remote-setup.md`(GitHub 절)를 실제 순서와 대조했다. 대조 항목 18개 가운데 생성 프로젝트에도 해당하는 것을 문서에 넣는다(team-tdd 0.9.4).

1. `gh repo create ... --push`는 guard-push hook 이 **막지 않는다**. hook 은 `git push` 명령만 판정한다(재현: `gh repo create o/r --public --source . --remote origin --push` → 종료 0, `git push -u origin main` → 종료 2). 문서에 "사람이 한다"만 쓰지 않고 이 실제 동작과 "Claude 에게 시키지 않는다"를 함께 쓴다. hook 판정에 `gh repo create --push`를 넣을지는 다음 판 후보로 남긴다.
2. 공개 저장소로 할 계획이어도 먼저 비공개로 만들어 첫 push·내용을 확인한 뒤 `gh repo edit <owner>/<repo> --visibility public --accept-visibility-change-consequences`로 바꾸는 순서를 권한다(공개 뒤에는 되돌릴 수 없다).
3. `gh repo create --source .`는 실행 폴더에 `origin`이 이미 있으면 실패한다는 주의를 넣는다.
4. 첫 push 확인은 화면 대신 로컬 `git rev-parse`와 `gh api repos/<owner>/<repo>/commits/<브랜치> --jq .sha` 해시 비교로 한다.
5. 워크플로 파일 없이 첫 push 한 경우(기존 이력을 옮길 때): Actions 가 돌지 않아 필수 체크가 화면 목록에 없다 → 보호는 API 로 걸고, 워크플로는 첫 PR 에서 처음 돈다.
6. PR 필수는 API 로 `"required_pull_request_reviews":{"required_approving_review_count":0}`. 기본 JSON(`null`)은 PR 을 강제하지 않는다는 점을 적는다.
7. 공개 저장소의 Actions 설정: 기본 `GITHUB_TOKEN` 읽기 전용, Actions 의 PR 승인 끔, 포크 PR 실행 승인 필요, secret scanning 확인.
8. 플러그인(마켓플레이스) 설치 확인 단계(7단계)와 체크리스트 항목을 더한다. 설치 예시는 git HTTPS 형식(`https://github.com/<owner>/<repo>.git`)이다. 짧은 `owner/repo` 형식은 SSH 를 먼저 시도한다.

넣지 않은 것: 생성 프로젝트에 해당하지 않는 대조 항목(표준 저장소 자체의 필수 체크 이름, filter-repo 정리 이력, 생성기 첫 커밋 전제의 차이 등)은 이 저장소의 결정 `20261221-repo-github-port`와 이식 작업 문서에만 둔다.

## 이유

Dev3 가 remote-setup.md 를 그대로 따라 해 보니 문서와 실제 동작이 다른 곳(hook 이 `--push`를 막는다고 읽히는 문구)과 빠진 단계(비공개→공개, 워크플로 없는 첫 push, 설치 확인)가 있었다. 이런 순서는 한 번 틀리면 되돌리기 어렵다(공개 전환, 필수 체크 대기).

## 영향

- 템플릿 변경이라 플러그인 버전을 0.9.4 로 올린다. 기존 프로젝트는 `init-project` 갱신 때 받는다.
- GitLab 절은 7단계(설치 확인)만 더했다.

## 관련

`20261218-standard-remote-setup-guide`, `20261221-repo-github-port`
