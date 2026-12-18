---
name: init-project
description: 저장소에 team-tdd 표준을 적용하거나 갱신한다. 언어·폴더 감지 → tdd.config.json, tools/tdd 스크립트, CLAUDE.md, project-docs(결정·미결·가이드), MR 템플릿, CI(GitLab .gitlab-ci.yml 또는 GitHub Actions .github/workflows/team-tdd.yml), .claude/settings.json 을 만든다. "표준 적용해줘", "프로젝트 초기화", "team-tdd 설정", "tools/tdd 업데이트" 같은 요청이나, 세션 시작 안내가 "초기화되지 않았다"고 할 때 호출한다.
---

# team-tdd 표준 적용

이 스킬의 파일은 `${CLAUDE_PLUGIN_ROOT}` 아래에 있다: 언어 프리셋 `profiles/*.json`, 템플릿 `templates/`, 스크립트 `scripts/`.
**가정하지 않는다.** 아래 3단계의 질문은 감지 결과가 분명해 보여도 사용자에게 확인한다. 기존 파일은 덮어쓰기 전에 차이를 보여 주고 묻는다.

## 0. 모드 판단
- 루트에 `tdd.config.json`이 **있으면 갱신 모드**: 5단계(tools/tdd 복사)만 하고, 템플릿 문서 중 저장소에 없는 것만 추가할지 묻는다. 프로필마다 `testCommand`·`buildCommand`·`red`·`run`·`clean`과 `isolation.requirePaths`를 그 프리셋 JSON 과 비교해, 다르면 차이를 보여 주고 프리셋 값으로 바꿀지 묻는다(직접 고친 값일 수 있으니 묻지 않고 바꾸지 않는다. 예: 0.3.1 부터 `dotnet`·`js-vitest`·`js-jest`·`angular`의 `buildCommand`가 테스트도 돌린다. 0.9.0 부터 `java-maven`에 `clean`, JS 프리셋에 `isolation.requirePaths`가 있다 — 프로필에 없으면 넣을지 묻는다). CI 를 다시 만들지도 묻는다(6단계). 그 뒤 8단계.
- 없으면 처음부터 1~8단계.

## 1. 저장소 상태
- git 저장소인지, 기본 브랜치 이름, 커밋하지 않은 변경이 없는지 확인한다. 변경이 있으면 멈추고 묻는다.
- 기본 브랜치에 있으면 `git switch --no-track -c chore/team-tdd-init` 로 브랜치를 만든다(upstream 을 기본 브랜치로 잡지 않는다).
- `git config user.email`·`git config user.name`이 비어 있으면 커밋할 수 없으니 먼저 설정하게 안내한다(`team-setup.md` 1장).
- **저장소 플랫폼(GitLab·GitHub)**: `tdd.config.json`에 `"platform"`이 이미 있으면 그 값을 쓰고 추정하지 않는다. 없으면 `git remote get-url origin`의 호스트로 추정한다.
  | 호스트 | 판정 |
  |---|---|
  | `github.com` | GitHub |
  | `gitlab.com`, 호스트 이름에 `gitlab`이 든 것 | GitLab |
  | 그 밖(사내 호스트 등) | **묻는다.** `gh auth status --hostname <호스트>`·`glab auth status --hostname <호스트>` 중 로그인된 쪽을 추천안으로 보여 준다 |
  | origin 없음 | 묻는다(추천: GitLab) |
  - 추정이 분명해도 "GitHub 로 보입니다"처럼 근거를 적용 결정(7단계)에 남긴다. GitHub.com 만 다룬다(GitHub Enterprise Server 는 표준이 확인하지 않았다).
  - GitHub 면 `tdd.config.json` 최상위에 `"platform": "github"`를 쓴다. GitLab 은 키를 쓰지 않는다(없으면 GitLab).
  - 플랫폼을 바꿔 다시 적용하면 예전 CI·템플릿 파일(`.gitlab-ci.yml`·`.gitlab/` 또는 `.github/workflows/team-tdd.yml`·`.github/pull_request_template.md`)이 남는다. 지울지 묻는다(자동으로 지우지 않는다).

## 2. 언어·폴더 감지
- 각 프리셋의 `detect` 패턴을 루트와 하위 2단계 폴더에서 Glob 으로 찾는다(`node_modules`, `build`, `dist`, `bin`, `obj`, `.git` 제외).
- 후보를 표로 정리한다: 폴더 / 프리셋 / 근거 파일. 한 폴더에 후보가 여럿이면(예: `build.gradle.kts`는 Java·Kotlin 둘 다) 둘 다 적는다. `angular.json`은 `test` 빌더로 고른다: `@angular/build:unit-test`면 `angular-vitest`, Karma 면 `angular`.
- 코드가 아직 없는 새 프로젝트면 후보가 없다. 그때는 3단계에서 사용할 언어·프레임워크를 사용자와 정한다. 개발 언어는 이 표준과 무관하며, 정해진 언어로 AI 가 코드를 쓴다. 프레임워크 골격을 공식 생성 도구로 만드는 것은 사용자가 원할 때만 한다.

## 3. 사용자에게 확인 (AskUserQuestion, 한 번에 최대 4개씩)
1. 프로필 목록: 폴더·프리셋·프로필 이름(영문 소문자, CI 작업 이름이 된다). 프리셋에 없는 언어면 `main`·`test`·`testCommand`·`buildCommand`·`red`를 직접 정한다.
2. 프로젝트 이름과 개요 2~5줄(목적, 주요 구성).
3. 기준 문서와 우선순위(설계서·요구사항 문서 등). 결정사항(`project-docs/decisions/`)이 1순위인 것은 표준이다. **기능ID 의 기준인 기능구성도는 필수**다(이름·버전을 묻는다). 원본 파일은 `project-docs/specs/`에 커밋한다.
4. 브랜치 이름 규칙은 표준으로 기능ID 기준 `feature/<기능ID>-<계정>-<YYMMDD>`이다. 기능ID 를 **2레벨만**(예: `feature/AN1-<계정>-261208`) 쓸지 **2레벨-3레벨**(예: `feature/AN1-1-<계정>-261208`, `<2레벨기능ID>-<3레벨번호>`)까지 쓸지만 묻는다. 2레벨-3레벨이면 함께 적는다: 기능 하나가 3레벨 여러 개를 덮으면 2레벨 ID 브랜치(`feature/AN1-<계정>-261208`), 기능ID 의 점(.)은 브랜치에서 하이픈(-)으로(`AN1.1` → `feature/AN1-1-<계정>-261208`). 기능ID 가 없는 공통 작업은 `feature/common-<짧은 영문>-<계정>-<YYMMDD>`. 버그는 접두어만 `fix/`, 문서·설정은 `docs/`·`chore/` + 짧은 영문.
5. 그 밖의 식별자 규칙(화면ID 등). 없으면 기능ID 규칙만 적는다. 함께 자동 머지 예약을 묻는다: **허용 안 함(기본)** 또는 사람이 MR 생성을 지시한 경우 파이프라인 성공 조건(`--auto-merge --sha`)으로 예약 허용. 답을 CLAUDE.md 의 `{{AUTO_MERGE}}`에 적는다(허용 안 함: "허용 안 함(기본). MR 을 만들어도 머지는 사람이 한다."(GitHub 는 MR 대신 PR), GitLab 허용: "허용 — 사용자가 MR 생성을 요청하면 파이프라인 성공 조건으로 예약한다(`glab mr merge <번호> --auto-merge --sha <HEAD 해시>`, `write-mr-description` "자동 머지 예약" 순서). 파이프라인이 실패하면 다시 push 하지 않고 알린다.", GitHub 허용: "허용 — 사용자가 PR 생성을 요청하면 필수 체크 `team-tdd` 성공 조건으로 예약한다(`gh pr merge <번호> --auto --merge --match-head-commit <HEAD 해시>`, `write-mr-description` "자동 머지 예약" 순서, 머지 방식을 바꾸려면 `--merge`를 `--squash`·`--rebase`로 고쳐 적는다). 저장소 설정(자동 머지 허용, 기본 브랜치 필수 체크 `team-tdd`)이 맞지 않으면 예약하지 않고 알린다. 체크가 실패하면 다시 push 하지 않고 알린다."). 갱신 모드에서 기존 CLAUDE.md 에 이 칸이 없으면 같은 질문으로 줄을 더할지 묻는다.
6. 기술 스택·버전 요약과 API 문서 도구(예: springdoc OpenAPI, .NET 8 은 Swashbuckle, .NET 9 이상은 Microsoft.AspNetCore.OpenApi, FastAPI 기본 문서). DB 가 있으면 테스트 DB·스키마 준비 방법(같은 DB 컨테이너·공용 DB 테스트 스키마·메모리 DB 등)도 묻는다. 정해지지 않았으면 미결로 남긴다.
7. 마켓플레이스 주소(이 플러그인을 받는 표준 저장소 URL — 이 프로젝트의 저장소 주소가 아니다). `claude plugin marketplace list`에 `ai-team-standard`가 있으면 그 주소를 기본값으로 제안한다. 주소에 계정·토큰이 있으면 지우고 제안한다(`https://계정:토큰@` → `https://`, ssh 는 `ssh://git@`처럼 사용자명만, `?private_token=` 같은 쿼리도 지운다). 만든 파일에 커밋되기 때문이다. 모르면 비워 두고 `.claude/settings.json`을 만들지 않는다(팀원이 `team-setup.md`대로 직접 등록한다).

## 4. tdd.config.json
프로필마다 프리셋 JSON 에서 `main`·`test`·`testCommand`·`buildCommand`·`compile`·`clean`·`red`·`run`·`classRoots`·`redInclude`·`redExclude`·`isolation`(있으면, 예: JS 프리셋의 `requirePaths`)을 가져와 아래처럼 쓴다. `run`은 로컬에서 앱을 띄우는 실행 명령(화면 기능의 실제 실행 확인용)이다. 프리셋 값은 제안일 뿐이니 프로필마다 사용자에게 확인하고, 프리셋에 없으면(`dotnet`·`python-pytest`, 예: `dotnet run --project src/<앱>`, `python -m uvicorn app.main:app --reload`) 묻는다. 띄울 앱이 없는 프로필(라이브러리·배치)은 넣지 않는다. `detect`·`description`·`ci`·`notes`는 넣지 않는다(예외: 최상위 `ci.variables`는 프로젝트가 CI 전체 변수를 더하거나 바꿀 때만 넣는다. 예: `"ci": { "variables": { "GIT_LFS_SKIP_SMUDGE": "0" } }`. 객체여야 하고 키는 변수명 형식이어야 한다).
- `name`(프로필 이름), `preset`(프리셋 이름, CI 생성에 쓴다), `dir`(폴더, 루트는 `.`)
- `main`·`test`·`classRoots`·`redInclude`·`redExclude`의 glob 앞에 폴더를 붙인다(루트 제외). 예: `frontend/web/src/**`
- `java-maven` 프리셋은 Maven wrapper(`./mvnw`) 명령이다. 저장소에 `mvnw`가 없으면 `testCommand`·`buildCommand`·`compile`·`clean`·`red`·`run`을 모두 설치된 `mvn`으로 바꿔 제안한다(`mvn -q test`, `mvn -q verify`, `mvn -q test-compile`, `mvn -q clean`, `mvn -q test -Dsurefire.failIfNoSpecifiedTests=false -Dtest={join:,:{name}}`, `mvn spring-boot:run`, 한 프로필 안에서 섞지 않는다). 이때 프리셋 CI 이미지(`eclipse-temurin`)에는 `mvn`이 없으므로 프로필에 `ciImage`를 `maven:3.9-eclipse-temurin-<자바 버전>`으로 넣는다. wrapper 를 추가하려면(`mvn wrapper:wrapper`) 사용자에게 묻는다.
- CI 에서 프로필 작업에 DB 같은 서비스·변수·스크립트 앞뒤가 필요하면(예: 생성 CI 를 손으로 고쳐 쓰던 저장소) 프로필에 `profiles[].ci`(`services`·`variables`·`scriptBefore`·`scriptAfter`·`isolationImage`·`isolationAllowEnvError`)로 옮길지 묻는다. 생성 작업에 없는 키·새 작업은 `.gitlab-ci.local.yml`(생성본이 있으면 include 한다)에 둔다. 비밀값은 GitLab CI 변수로 두고(GitHub 는 Actions secrets, `$CI_`로 시작하지 않는 이름) `tdd.config.json`에는 `$변수` 참조만 쓴다. GitHub 는 생성 작업에 없는 것을 다른 워크플로 파일에 둔다. 자세한 것은 `project-docs/guide/tdd.md` "생성 CI 확장 지점".
- Python 은 `main`을 실제 패키지 폴더로 바꾼다. 프리셋의 `notes`가 있으면 따른다.
- DB·외부 서비스가 있어야 도는 테스트는 `redExclude`에 넣을지 사용자에게 묻는다. CI·팀원 PC 에 DB 가 없어 테스트를 건너뛰는 프로필·옵션(예: Maven `-P<프로필>`)이 있으면, 격리 검사만 그 명령을 쓰게 프로필에 `isolation`(`red`·`testCommand`·`compile` 중 필요한 것, 없는 항목은 프로필 값)을 넣을지 묻는다. 예: `"isolation": { "red": "./mvnw -B test -Pno-db -Dtest={join:,:{name}}", "testCommand": "./mvnw -B test -Pno-db" }`. 그렇게 해도 CI 격리 검사가 환경 오류(종료 2)로 멈춘다고 하면 **최후 수단**으로 `profiles[].ci.isolationAllowEnvError: true`(그 프로필 격리 검사 작업에 `allow_failure: { exit_codes: [2] }`, 기본 `false`)를 넣을지 묻고, 넣으면 MR 설명에 로컬 Red 결과를 붙여야 한다고 알린다. 먼저 제안하지 않는다.
작성 후 내용을 보여 준다.

## 5. tools/tdd 복사 (CI·팀원이 플러그인 없이 쓰는 스크립트)
```bash
mkdir -p tools/tdd/lib
cp "${CLAUDE_PLUGIN_ROOT}/scripts/check-test-isolation.cjs" "${CLAUDE_PLUGIN_ROOT}/scripts/list-docs.cjs" "${CLAUDE_PLUGIN_ROOT}/scripts/changed-profiles.cjs" "${CLAUDE_PLUGIN_ROOT}/scripts/qa-draft.cjs" "${CLAUDE_PLUGIN_ROOT}/scripts/qa-export.cjs" tools/tdd/
cp "${CLAUDE_PLUGIN_ROOT}/scripts/lib/tdd-config.cjs" "${CLAUDE_PLUGIN_ROOT}/scripts/lib/qa-doc.cjs" "${CLAUDE_PLUGIN_ROOT}/scripts/lib/test-names.cjs" "${CLAUDE_PLUGIN_ROOT}/scripts/lib/xlsx.cjs" tools/tdd/lib/
```
`tools/tdd/README.md`에 "team-tdd 플러그인이 관리하는 복사본이다. 직접 고치지 말고 `/team-tdd:init-project`로 갱신한다"와 플러그인 버전(`${CLAUDE_PLUGIN_ROOT}/.claude-plugin/plugin.json`의 version)을 적는다.

## 6. 문서·설정 파일
| 만들 파일 | 원본(`${CLAUDE_PLUGIN_ROOT}/templates/`) | 비고 |
|---|---|---|
| `CLAUDE.md` | `CLAUDE.md` | `{{...}}`를 3단계 답으로 채운다. `{{TEST_SCHEMA}}`(테스트 DB·스키마 준비)는 DB 가 없으면 "해당 없음(DB 없음)", 정해졌으면 그 방법과 결정 파일, 정해지지 않았으면 "확인 필요(미결 `project-docs/open-issues/<날짜>-db-test-schema.md`. 정해지면 결정으로 남기고 이 줄을 고친다)"이고 그 미결 파일을 `record-decision`으로 만든다. `{{PROFILE_TABLE}}`은 프로필·폴더·테스트·빌드·실행 명령 표. `{{PLATFORM}}`은 1단계 플랫폼: GitLab "GitLab — MR(merge request), `glab`, CI 는 `.gitlab-ci.yml`", GitHub "GitHub — PR(pull request, 규칙·스킬의 "MR"), `gh`, CI 는 GitHub Actions(`.github/workflows/team-tdd.yml`)" |
| `project-docs/decisions/README.md`, `_template.md` | `project-docs/decisions/` | |
| `project-docs/open-issues/README.md`, `_template.md` | `project-docs/open-issues/` | |
| `project-docs/guide/tdd.md`, `dev-workflow.md`, `team-setup.md`, `qa.md`, `env.md`, `remote-setup.md` | `project-docs/guide/` | `guide/qa.md`는 시험 문서 규칙. `guide/remote-setup.md`는 원격 저장소 처음 연결 순서(`{{DEFAULT_BRANCH}}`만 채운다, 원격이 이미 있으면 넣을지 묻는다). `guide/env.md`(환경변수·로컬 실행)의 `{{ENV_ROWS}}`는 저장소 코드·설정이 읽는 환경변수 표 행(변수·용도·예시 형식(`<자리>`만)·필수·읽는 곳, 예: `SPRING_DATASOURCE_URL`, `ConnectionStrings__Default`, `DATABASE_URL`, 프런트 `BACKEND_URL`), 없으면 `| (없음) | 아직 쓰는 환경변수가 없다 | - | - | - |`. `{{ENV_RUN}}`은 로컬 실행에 필요한 설정 안내. 값(비밀번호·토큰·운영 주소)은 적지 않는다. 이미 있으면 덮어쓰지 않는다 |
| `project-docs/qa/_template.md`, `README.md`, `qa-docs.json` | `project-docs/qa/` | 시험 문서 템플릿과 엑셀 표지 설정(자리표시자). 이미 있으면 덮어쓰지 않는다. 초안은 `tools/tdd/qa-draft.cjs`, 엑셀은 `tools/tdd/qa-export.cjs` |
| `project-docs/specs/README.md` | `project-docs/specs/README.md` | 기준 문서 원본을 커밋하는 자리. 3단계에서 이름을 받은 문서의 원본을 여기에 커밋하라고 안내한다 |
| GitLab: `.gitlab/merge_request_templates/Default.md` / GitHub: `.github/pull_request_template.md` | `gitlab/merge_request_templates/Default.md` | 두 플랫폼이 같은 원본을 쓴다 |
| `.claude/rules/_example.md` | `claude/rules-example.md` | 영역 규칙 예시. 머리말 `paths`는 `tdd.config.json` 프로필 폴더 기준으로 고친다(예: `backend/src/main/**/order/**`, 단일 폴더 저장소면 그대로) |
| `.claude/settings.json` | `claude/settings.json` | 마켓플레이스 주소가 있을 때만. 기존 파일이면 키를 합친다 |
| GitHub: `.github/workflows/team-tdd.yml` | `node "${CLAUDE_PLUGIN_ROOT}/scripts/gen-github-actions.cjs" --default-branch <기본 브랜치> > .github/workflows/team-tdd.yml` | GitHub 일 때만(`.gitlab-ci.yml`은 만들지 않는다). 기본 브랜치는 `gen-github-actions.cjs --default-branch <기본 브랜치>`로 넘긴다(1단계에서 확인한 이름, 없으면 main). 기존 파일이 있으면 차이를 보여 주고 묻는다. 손으로 더할 작업은 다른 워크플로 파일에 둔다. 브랜치 보호(또는 규칙 세트)에서 필수 체크 `team-tdd` 하나를 지정하라고 안내하고, 워크플로 파일 push 에는 `gh auth refresh -s workflow`가 필요하다고 알린다 |
| GitLab: `.gitlab-ci.yml` | `node "${CLAUDE_PLUGIN_ROOT}/scripts/gen-gitlab-ci.cjs" > .gitlab-ci.yml` | GitLab 일 때만. 기존 파일이 있으면 `.gitlab-ci.team-tdd.yml`로 만들고 차이를 보여 준 뒤 묻는다. 최상위 `variables`에 `GIT_LFS_SKIP_SMUDGE: "1"`이 들어간다(바꾸려면 `tdd.config.json`의 `ci.variables`) |

- 템플릿의 `{{DEFAULT_BRANCH}}`(MR·PR 템플릿, `guide/tdd.md`, `guide/team-setup.md`, CLAUDE.md)는 1단계에서 확인한 기본 브랜치 이름(`main`, `master` 등)으로 바꾼다. `guide/team-setup.md`의 `{{MARKETPLACE_URL}}`은 7번 답으로, 없으면 `<마켓플레이스 Git 주소>`로 바꾼다. 만든 파일에 `{{`가 남지 않았는지 확인한다.
- 기존 `CLAUDE.md`가 있으면 덮어쓰지 않는다. 공통 규칙(플러그인이 넣는 내용)과 겹치는 부분은 지워도 되는지 묻고, 프로젝트 전용 내용은 남긴다.
- `.gitignore`에 `local/`이 없으면 추가한다.
- `glab ci lint .gitlab-ci.yml` 확인은 GitLab 이고 `glab`이 로그인돼 있을 때만 한다. GitHub 는 로컬 문법 검사 도구를 쓰지 않는다(새 도구 설치 금지). 첫 PR 의 Actions 결과로 확인한다.

## 7. 결정 기록
`project-docs/decisions/<오늘>-dev-process-team-tdd.md`에 적용 결정을 남긴다(프로필, 브랜치 규칙, 식별자 규칙, 기준 문서 우선순위, 3단계 답). 형식은 `record-decision` 스킬.

## 8. 확인과 커밋
- `node tools/tdd/list-docs.cjs`가 오류 없이 도는지.
- 코드가 있으면 프로필마다 `testCommand`를 한 번 돌려 결과를 알린다(실패해도 고치지 않고 보고).
- `chore: team-tdd 표준 적용` (문서는 `docs:`로 나눠도 된다)으로 커밋한다. **push 는 사용자 허락 후.**
- 팀원 안내: `project-docs/guide/team-setup.md`(플러그인 설치·glab 또는 gh·역할 세션).
