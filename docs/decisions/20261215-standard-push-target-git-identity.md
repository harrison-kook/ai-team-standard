---
title: 브랜치는 --no-track 으로 만들고 대상 없는 push 를 막는다, git 작성자 누락을 먼저 알린다
date: 2026-12-15
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

오너가 지시한 파일럿 P0 수정(2026-12-15).

현상 1: `new-feature`가 `origin/<기본 브랜치>`에서 브랜치를 만들면 upstream 이 기본 브랜치가 되어, 대상 없는 `git push`가 기본 브랜치로 갈 수 있었다.
현상 5: `user.name`·`user.email`이 없는 PC·CI 에서 커밋이 막히고, 생성기 첫 커밋 테스트가 그 환경에서 실패했다.

1. 브랜치를 만드는 안내는 `git switch --no-track -c <브랜치> origin/<기본 브랜치>`, 첫 push 는 `git push -u origin <브랜치>`(대상을 준다)로 쓴다: `new-feature` 3단계, 공통 규칙 3장, `write-mr-description`, `init-project`(`chore/team-tdd-init`). `sync-with-main`·`after-merge`는 브랜치를 만들지 않아 바꾸지 않았다.
2. PreToolUse(Bash·PowerShell) hook `guard-push`(matcher `Bash|PowerShell`, 입력은 같은 `tool_input.command`): 대상 없는 `git push`(인자 없음 또는 원격 이름만)인데 현재 브랜치의 upstream 이 이름이 다른 브랜치면 **막고**(종료 코드 2) `git branch --unset-upstream`과 `git push -u origin <브랜치>`를 알려 준다. upstream 이 없거나 이름이 같으면 막지 않는다.
3. 세션 시작 안내(`session-context`)가 upstream 불일치와 git 작성자 누락을 "git 설정 확인 필요"로 알린다.
4. `team-setup.md` 1장에 git 작성자 확인·설정 단계. 생성기 첫 커밋은 화면의 작성자도 git 설정·환경변수도 없으면 커밋을 시도하지 않고 설정 방법을 알려 준다(저장소·파일은 만든다). 생성기 첫 커밋 테스트는 `GIT_AUTHOR_*`·`GIT_COMMITTER_*` 환경변수로 작성자를 준다.

내가 정한 값(다르게 정하면 바꾼다):

- 경고가 아니라 **차단**한다. 불일치 상태의 대상 없는 push 는 의도한 경우가 거의 없고, 막아도 대상을 주면 바로 된다.
- `git push --tags`·`--all`·`--mirror`·`--branches`는 대상 없는 push 로 보지 않는다. 셸 해석은 흔한 형태만 본다(`&&`·`;`·`|`로 나눈 조각, 앞의 `VAR=값`, PowerShell 호출 연산자 `&`, git 전역 옵션). `git -C <폴더> push`의 폴더는 따로 보지 않고 hook 입력의 cwd 로 판단한다.
- 작성자 누락 경고는 "커밋이 막히거나 잘못된 작성자로 남을 수 있습니다"로 쓴다(환경에 따라 git 이 호스트 이름 등으로 작성자를 지어 커밋하기도 한다).
- 작성자는 git 설정(저장소·전역·시스템) 또는 `GIT_AUTHOR_*`와 `GIT_COMMITTER_*`가 둘 다 있으면 있는 것으로 본다. 메일은 `EMAIL` 환경변수도 인정한다(git 과 같다). 이름·메일 중 빠진 것을 모두 알린다.
- 공통 로직은 `scripts/lib/git-checks.cjs`(`barePush`, `upstreamMismatch`, `missingIdentity`). `tools/tdd`에는 복사하지 않는다(CI·격리 검사가 쓰지 않는다).

## 이유

hook 은 플러그인만 설치되면 모든 프로젝트에 바로 적용되고, 문서 안내만으로는 이미 잘못 잡힌 upstream 을 막지 못한다. 작성자 누락은 커밋 단계에서야 드러나 TDD 커밋 흐름이 중간에 끊기므로 세션 시작 때 알린다.

## 영향

- 플러그인 업데이트(0.6.0)만으로 적용: hook, 세션 시작 경고, 스킬·공통 규칙 안내, 생성기.
- 이미 만든 저장소: `project-docs/guide/team-setup.md`의 git 작성자 단계는 템플릿에서 옮겨야 한다(init-project 갱신 모드). 이미 `origin/<기본 브랜치>`를 upstream 으로 잡은 작업 브랜치는 그 브랜치에서 `git branch --unset-upstream`(세션 시작 안내와 guard-push 도 같은 방법을 알려 준다).

## 관련

`20261209-standard-role-subagents`
