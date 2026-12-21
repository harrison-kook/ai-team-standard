---
title: 이 저장소를 GitHub 공개 저장소로 옮기고, 함께 운영하는 동안 GitLab 은 따라가는 미러로 둔다
date: 2026-12-21
area: repo
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

오너가 정한 것(2026-12-18~21):

1. 이 저장소를 GitHub 공개 저장소 `https://github.com/harrison-kook/ai-team-standard`로 옮긴다.
2. 함께 운영하는 동안 작업·PR 은 GitHub 에서 한다. GitLab 은 GitHub 를 따라가는 미러다. 원본 확정은 아직 하지 않았고, GitLab 보관 전환도 지금 하지 않는다.
3. 이력은 main 만 옮긴다. 공개 전에 git-filter-repo 로 정리한다: 작성자·커미터는 GitHub noreply 주소(`<id>+<login>@users.noreply.github.com`)로, 사내 프로젝트 이름은 "사내 프로젝트"로, 브랜치 이름 등에 쓴 개인 계정명은 `<이름>`으로 바꾼다. 원래 GitLab 이력은 바꾸지 않는다.
4. git-filter-repo 는 이 PC 사용자 범위에 1회성 도구로 설치한다. 이 저장소의 의존성으로 넣지 않는다.

내가 정한 값(다르게 정하면 바꾼다):

- GitHub CI 는 `.github/workflows/ci.yml`이다. `.gitlab-ci.yml`의 `test` 잡과 같은 검사(`node:22`, git 사용자 설정, `npm test`)를 PR 과 main push 에서 돌린다. `claude plugin validate`는 CI 이미지에 `claude`가 없어 지금처럼 로컬에서 한다.
- 기본 브랜치 보호의 필수 체크는 집계 잡 **`team-tdd-standard`** 하나다. 생성 프로젝트의 `team-tdd`와 이름을 다르게 해 헷갈리지 않게 했다. 이 이름을 바꾸면 보호 설정도 함께 바꾼다(안 바꾸면 필수 체크가 계속 대기한다).
- `.gitlab-ci.yml`과 `.gitlab/merge_request_templates/Default.md`는 미러 기간 동안 둔다. PR 템플릿 `.github/pull_request_template.md`는 GitLab MR 템플릿과 같은 항목이다.
- 설치 안내(`docs/getting-started.md`, `README.md`)는 GitHub 주소를 git HTTPS 형식(`https://github.com/harrison-kook/ai-team-standard.git`)으로 쓴다. 짧은 형식(`owner/repo`)은 SSH 를 먼저 시도해 SSH 키가 없는 PC 에서 실패할 수 있다. GitLab 주소는 "보관 전까지" 함께 적되 `<gitlab-host>` 자리표시로 둔다.

## 이유

공개 저장소면 팀원·외부 파일럿 프로젝트가 인증 없이 플러그인을 받고, 브랜치 보호·자동 머지를 무료로 쓴다. 공개하면 회수할 수 없어 작성자 이메일(회사 도메인)과 사내 프로젝트 이름을 먼저 정리한다. 원본 확정 전이라 GitLab 을 바로 닫지 않고 미러로 둔다.

## 영향

- `CLAUDE.md`의 자동 머지 예외와 결정 `20261211-repo-auto-merge`에 GitHub 갈래(`gh pr merge <번호> --auto --merge --match-head-commit <HEAD 해시>`, 저장소 설정·필수 체크 확인 뒤)를 더했다.
- 정리한 이력은 해시가 모두 바뀐다. 기존 GitLab 이력의 커밋 해시를 적어 둔 문서는 GitHub 에서는 그 해시를 찾을 수 없다(GitLab 에는 남는다).
- 저장소 생성·첫 push·보호 설정·미러 방식은 이 결정 밖의 작업으로 오너가 정한다.

## 관련

`20261211-repo-auto-merge`, `20261218-standard-github-support`, `20261218-standard-generator-marketplace-url`, `20261218-standard-remote-setup-guide`
