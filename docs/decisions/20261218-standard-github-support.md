---
title: GitHub 지원 — platform 설정, GitHub Actions 생성기(gen-github-actions), 바뀐 프로필 판정(changed-profiles), PR 템플릿, gh 갈래(PR 생성·자동 머지 안전 확인), 용어 MR=MR·PR
date: 2026-12-18
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

오너 결정(2026-12-18): v0.9.0 에 GitHub 지원을 넣는다. PM 이 착수 질문 Q1~Q14 를 확정했다(Q13 은 오너가 실제 확인을 요청했고 2026-12-18 에 확인했다). **GitHub.com 만 다룬다. GitHub Enterprise Server 는 다루지 않는다.**

1. **플랫폼 설정(Q1)**: `tdd.config.json` 최상위 `"platform": "gitlab" | "github"`. 없으면 `gitlab`(기존 프로젝트 그대로). 다른 값은 `loadConfig` 오류. init-project 는 `git remote get-url origin` 호스트로 추정한다: `github.com` → github, `gitlab.com`·호스트 이름에 `gitlab` → gitlab, 그 밖(사내 호스트 등)·origin 없음 → **묻는다**(로그인된 `gh`/`glab` 쪽을 추천안으로). new-project 는 화면에서 고른다(기본 GitLab).
2. **기본 브랜치(Q2)**: GitHub 생성기 인자 `--default-branch <이름>`(없으면 `main`). init-project·new-project 가 CLAUDE.md 의 기본 브랜치를 넘긴다.
3. **CI 생성기**: `scripts/gen-github-actions.cjs` → `.github/workflows/team-tdd.yml`. GitLab 생성기와 공통인 부분은 `scripts/lib/ci-common.cjs`. 워크플로 하나에 job: `changes`(PR 일 때 바뀐 프로필 판정) · `<프로필>`(빌드·테스트, PR 은 바뀐 경우만, 기본 브랜치 push 는 항상) · `test-isolation-<프로필>`(PR 만) · `team-tdd`(결과 모음, 브랜치 보호의 필수 체크로 지정할 이름 하나). 손으로 더할 작업은 다른 워크플로 파일에 둔다(Actions 에는 include 가 없다).
   - 바뀐 프로필 판정은 `tools/tdd/changed-profiles.cjs`(복사 대상)가 `$GITHUB_OUTPUT`에 `<프로필>=true|false`를 쓴다. 규칙은 GitLab `rules:changes`와 같다(프로필 폴더 또는 루트 프로필의 main·test 첫 폴더, `tdd.config.json`, 워크플로 파일, `cacheKeyFiles`). 서드파티 경로 필터 액션은 쓰지 않는다. QA 반영(2026-12-18): 옮긴 파일은 옛 경로도 보고(`--no-renames`), 루트 프로필 이름을 `TDD_ROOT_PROFILES`로 넘겨 어느 프로필 규칙에도 안 드는 파일(루트 빌드 파일 등)이 바뀌면 루트 프로필이 바뀐 것으로 본다(GitLab `rules:changes`는 이 규칙을 표현할 수 없어 폴더 규칙 그대로다).
   - 빌드 job 조건은 `!cancelled() && (push 또는 바뀜)`이다(`always()`는 실행을 취소해도 돈다). 결과 모음 `team-tdd`만 `always()`. 빌드 job checkout 은 `persist-credentials: false`(토큰을 작업 폴더 git 설정에 남기지 않는다). 격리 job 은 기준 브랜치를 fetch 하므로 그대로.
   - 캐시: `cacheKeyFiles`가 있으면 키는 그 파일 해시 + `restore-keys: <프로필>-`. 없으면(예: dotnet) 실행마다 새 키 `<프로필>-deps-<run_id>` + `restore-keys: <프로필>-deps-`로 최근 캐시를 복원하고 갱신한다.
   - **checkout 기준(Q10)**: 빌드·격리 모두 PR head SHA(`github.event.pull_request.head.sha`). 격리 job 은 `fetch-depth: 0`. 머지 결과 커밋 검사는 범위 밖.
   - **러너(Q7)**: `ubuntu-latest` 고정 + 프로필 이미지 컨테이너(`container.image`). 컨테이너에 git·node 가 없으면 apt 로 설치(checkout 앞), Node 18 미만이면 GitLab 판과 같은 안내로 멈춘다. alpine(musl) 이미지는 JS 액션이 돌지 않아 쓰지 않는다.
   - **actions 버전(Q14)**: `actions/checkout@v4`, `actions/cache@v4`(격리 job 은 `actions/cache/restore@v4`), `actions/upload-artifact@v4` 주 버전 태그. 보안 강화가 필요하면 커밋 SHA 고정으로 바꿀 수 있다. 실제 실행(2026-12-18)에서 "Node 20 대상 actions 를 Node 24 로 강제 실행" 사용 중단 경고가 나왔다. 동작은 한다. @v4 를 유지하고, 다음 주 버전이 안정되면 올리는 것을 후속 후보로 둔다(PM 결정).
   - 권한 `permissions: { contents: read }`, 같은 PR 의 이전 실행은 취소(`concurrency`). `github.base_ref` 같은 값은 `run:` 안에 직접 넣지 않고 `env:`로 넘긴다(명령 주입 방지).
   - LFS: checkout `lfs: false` + 워크플로 `env.GIT_LFS_SKIP_SMUDGE: "1"`. `ci.variables.GIT_LFS_SKIP_SMUDGE`가 `"0"`이면 `lfs: true`.
   - `isolationAllowEnvError`: Actions 에는 종료 코드별 허용이 없어 명령을 감싼다(종료 2 만 경고 주석 `::warning::`과 함께 0, 종료 1 은 그대로 실패). GitLab 은 주황, Actions 는 초록 + 경고 주석.
   - JUnit 보고: Actions 에 표준 기능이 없어 아티팩트(`actions/upload-artifact`)로만 올린다.
4. **변수 매핑(Q3)**: `$` 참조가 없는 값은 그대로. `$NAME`·`${NAME}`(`CI_`로 시작하지 않음)은 값 안 어디든 `${{ secrets.NAME }}`. `$CI_PROJECT_DIR`은 "변수 설정" step 에서 `$GITHUB_WORKSPACE`로 셸 확장해 `$GITHUB_ENV`에 넣는다(프로필 폴더 보정은 GitLab 판과 같다). 그 밖의 `$CI_*`는 생성 오류("GitHub 에 없는 GitLab 변수"). 저장소 변수(`vars.`)는 이번 범위 밖. 비밀값 경고는 같은 규칙, 문구만 "Actions secrets(설정 > Secrets and variables > Actions)". 포크 PR 은 secrets 를 받지 못한다(팀은 같은 저장소 브랜치를 쓴다).
5. **services(Q4·Q5)**: GitLab 형식(`"postgres:16"`, `{ name, alias, variables }`)을 Actions `services: { <키>: { image, env, options } }`로 바꾼다. 키는 GitLab 이 만드는 호스트 이름(`postgres:16` → `postgres`, `a/b` → `a-b`)이거나 `alias`. 키에 `.`이 들어가면 `alias`를 달라는 오류. `command`·`entrypoint`는 GitHub 에서 생성 오류. 서비스 `env`에는 서비스 `variables`, 프로필 `ci.variables`, 최상위 `ci.variables`(프리셋·기본 변수·`$CI_PROJECT_DIR` 쓰는 값 제외)를 넣고 같은 이름이면 서비스 > 프로필 > 최상위(QA 반영 2026-12-18, GitLab 은 작업 변수가 서비스에 그대로 전달된다). 준비 대기: 알려진 이미지(postgres·mysql·mariadb·redis)는 생성기가 `--health-cmd`를 넣고, 그 밖은 서비스 객체의 GitHub 전용 `options`(문자열)를 쓴다. GitLab 생성기는 `options`를 빼고 "GitLab 에는 없는 키" 경고를 낸다.
6. **프로필 이름(Q6)**: GitHub 일 때 `^[A-Za-z_][A-Za-z0-9_-]*$`가 아니면 생성 오류(job id·output 키로 쓰인다).
7. **PR 템플릿**: MR 템플릿 원본 하나를 `.github/pull_request_template.md`로도 쓴다(본문 같음).
8. **용어(Q11)**: 공통 규칙에서 "MR 은 GitLab merge request 와 GitHub pull request(PR)를 함께 가리킨다"고 한 번 정의한다. 스킬 이름 `write-mr-description`·`review-mr`은 그대로, description 에 "PR" 트리거를 더한다. 세션 시작 맥락에 `platform`이 github 면 "이 저장소: GitHub(PR, gh)" 한 줄을 넣는다.
9. **write-mr-description GitHub 갈래**: `gh auth status`, `gh pr list --head`, `gh pr create --base --head --title --body-file`, `gh pr edit --body-file`. **스크린샷(Q12)**: GitHub 에는 PR 첨부 업로드 공개 API 가 없어 올리지 않는다. 설명에 "스크린샷: 웹에서 끌어다 놓기 — 확인 필요"와 파일 목록을 둔다.
10. **자동 머지(Q8·Q9)**: CLAUDE.md "자동 머지 예약" 칸이 허용이고 사용자가 MR 생성을 요청했을 때만. 머지 방식은 그 칸에 적고 없으면 merge commit(`--merge`). 안전 확인 1~5 가운데 하나라도 안 맞으면 **예약하지 않고** PR 주소·이유·설정 방법만 알린다: 1) 저장소 `allow_auto_merge`와 그 머지 방식 허용 2) 기본 브랜치 필수 체크에 `team-tdd`(브랜치 보호 또는 규칙 세트) 3) PR `headRefOid` = HEAD 이고 그 SHA 의 `team-tdd` 체크가 시작됨 4) `gh pr merge <번호> --auto --<방식> --match-head-commit <HEAD>` 5) `gh pr view --json state,autoMergeRequest`로 예약 확인(`MERGED`면 즉시 머지된 것이라 바로 알린다). 1~5 확인 결과를 PR 설명이나 보고에 한 줄로 남긴다: `자동 머지 확인: auto-merge 허용 예, 방식 merge 허용 예, 필수 체크 team-tdd 있음, head <8자리> 체크 시작, 예약 결과 예약됨`.
11. **실제 GitHub 실행 확인(Q13)**: 실제 GitHub에서 S1~S8 확인함(2026-12-18). 오너 답(2026-12-18): 오너가 테스트 저장소와 gh 로그인을 준비해 실제 GitHub 에서 시나리오 S1~S8(빌드·격리·결과 모음 초록, 격리 FAIL, 서비스·secret, LFS, 문서만 바뀐 PR, 기본 브랜치 push, 자동 머지 안전 확인 3가지, isolationAllowEnvError 종료 2/1)을 확인한 뒤 출시한다. 공개 테스트 저장소(GitHub.com)에서 모두 기대대로였다(비공개 저장소 요금제 제한·규칙 세트 경로는 확인하지 않았다). 로컬 테스트는 생성 YAML 을 테스트 안 파서로 되읽어 구조를 단언한다.

## 이유

팀 일부 프로젝트가 GitHub 를 쓴다. 표준의 TDD 흐름·격리 검사는 플랫폼과 무관하므로 CI·MR 도구·문구만 두 갈래로 둔다.

## 영향

- 기존 GitLab 프로젝트는 그대로(`platform` 없음 = gitlab). 생성 `.gitlab-ci.yml`은 한 글자도 바뀌지 않는다(서비스 `options` 키를 쓴 경우만 빠지고 경고).
- GitHub 프로젝트는 `.github/workflows/team-tdd.yml`, `.github/pull_request_template.md`, `tools/tdd/changed-profiles.cjs`가 생긴다. 브랜치 보호 필수 체크는 `team-tdd` 하나.
- 이 저장소 자체(`.gitlab-ci.yml`, 자동 머지 예외)는 GitLab 그대로다.
- 플러그인 버전 0.9.0 안에 넣는다(다시 올리지 않는다).

## 관련

`20261218-standard-isolation-v090`, `20261211-standard-ci-lfs`, `20261215-standard-ci-extension`
