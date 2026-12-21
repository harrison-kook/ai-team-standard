# GitLab과 GitHub에서 함께 쓸 수 있는 AI 팀 개발 표준(Claude Code 플러그인)

언어와 프레임워크에 맞춰 프로젝트 골격과 CI를 자동으로 만들고, 테스트 먼저(TDD)·역할 분리·자동 품질 검사·안전한 자동 머지까지 같은 흐름으로 운영합니다. v0.9.1부터는 MR(PR)마다 남긴 시험 문서로 제출용 시험 절차서·결과서(엑셀)를 자동으로 만듭니다.

> **처음이면 여기부터:** [docs/getting-started.md](docs/getting-started.md) — 설치부터 첫 기능 MR 까지.

개발 언어와 무관하게(Java·Kotlin·.NET·Python·JavaScript/TypeScript·Flutter 등) 팀원이 Claude Code 와 **같은 규칙·같은 TDD 흐름**으로 일하게 하는 표준이다. Claude Code 플러그인 마켓플레이스이며, 플러그인 `team-tdd` 하나를 배포한다.

## 지원 범위
| 구분 | 내용 |
|---|---|
| 저장소 플랫폼 | GitLab(MR·`glab`·`.gitlab-ci.yml`), GitHub(github.com, PR·`gh`·GitHub Actions) |
| 백엔드(생성 화면) | Java·Spring Boot(Gradle), Java·eGovFrame(Maven), C#·ASP.NET Core, Python·FastAPI |
| 프런트(생성 화면) | React·Vue 3(Vite + Vitest), Angular(Vitest), Flutter |
| 언어 프리셋(`profiles/`) | `java-gradle`, `java-maven`, `kotlin-gradle`, `dotnet`, `python-pytest`, `js-vitest`, `js-jest`, `angular`, `angular-vitest`, `flutter`. 그 밖의 언어는 `tdd.config.json`을 직접 채운다 |
| 공통 흐름 | `new-feature` → `test-writer`(테스트) → `implementer`(구현) → `review-mr` → MR(PR)·자동 머지 예약, 테스트 격리 검사, 시험 문서 |

한계:
- GitHub 지원은 시험 저장소에서 확인했다. 실제 프로젝트에 적용한 사례는 아직 없다.
- GitHub Enterprise Server 와 자체 러너(self-hosted runner)는 범위 밖이다.
- Claude Code 가 있어야 한다(격리 검사·CI·시험 문서 스크립트는 Node 18+ 만으로도 돈다).
- GitHub 비공개 저장소에서 자동 머지(브랜치 보호·필수 체크)를 쓰려면 유료 요금제가 필요하다.

## 무엇을 주나
| 구성 | 내용 |
|---|---|
| 공통 규칙 | 세션 시작 때 자동으로 들어간다(`rules/core.md`): TDD, 가정 금지, push 허락, MR, 보안 |
| 역할 에이전트·hook | `team-tdd:test-writer`(구현 수정 차단)·`team-tdd:implementer`(테스트 수정 차단) 서브에이전트. TDD 진행 중엔 메인 세션의 테스트·구현 수정도 막는다. 엄격 모드는 역할 세션(`AI_ROLE`). 기본 브랜치 대상 push(`git push origin main`, `"main"`, `HEAD:main`, 기본 브랜치에서 대상 없는 push, 기본 브랜치가 로컬에 있을 때 `--all`·`--branches`, 늘 `--mirror`)와, upstream 이 다른 이름의 브랜치(예: `origin/main`)일 때 대상 없는 `git push`를 막는다. 세션 시작 때 git 작성자 누락·upstream 불일치를 알린다. 한계: `git -C <다른 폴더> push`는 그 폴더가 아니라 hook 입력의 cwd 저장소로 판단한다 |
| 테스트 격리 검사 | 구현 커밋이 테스트를 바꿨는지, 구현 전 테스트가 실패(Red)했는지(test→feat 순환마다, 러너의 테스트 실패 요약으로 판정 — 모듈 없음 같은 실행 실패는 오류). `--green`이면 HEAD 테스트 통과도, `--red-only`면 test: 커밋 직후(구현 전, 사람 리뷰 게이트) 새 테스트 Red 만, 출력은 요약(`--verbose` 전체). 새 테스트가 모두 건너뛰어지면(외부 의존 테스트) WARN, 프로필 `isolation`으로 격리 검사 명령을 바꾼다. `--green`은 바뀐 프로필만(모두는 `--green-all`), 프로필 `clean`(Red checkout 마다·Green 전 산출물 정리), `isolation.env`(Red 단계 환경변수)·`requirePaths`·`preflight`(시작 점검), 회귀 가드 `test(guard):`, 주석·공백만 바뀐 기존 테스트는 INFO. 로컬과 CI 에서 |
| 시험 문서 | MR 마다 `project-docs/qa/<YYYYMMDD>-<기능ID>.md`(시험 케이스·결과·결함·격리 검사·QA 리뷰·화면 대조, 고정 형식). 초안은 새로 더한 테스트 이름에서(`qa-draft`, JS·Java·Kotlin·pytest·.NET·Flutter), 제출용 시험 절차서·결과서 엑셀은 `qa-export`(표준 모듈만, `--check` 형식 검사). 단위시험만 |
| 결정·미결 기록 | `project-docs/decisions/`·`open-issues/`에 파일 하나씩, 목록 도구 |
| 새 프로젝트 생성 화면 | start.spring.io 처럼 백엔드·프런트·버전·DB·기준 문서·규칙을 고르면 표준 파일 + 언어별 최소 골격 + git 첫 커밋을 만든다(로컬 화면) |
| 스킬 | `new-project`, `init-project`, `new-feature`, `write-spec-tests`, `implement-to-tests`, `record-decision`, `compare-screens`(실제 실행·화면설계서 대조), `db-script`(DDL·DML 작성, 실행은 사람), `review-mr`, `write-mr-description`, `after-merge`, `sync-with-main` |
| 언어 프리셋 | `java-gradle`, `java-maven`, `kotlin-gradle`, `dotnet`, `python-pytest`, `js-vitest`, `js-jest`, `angular`(Karma), `angular-vitest`, `flutter` |
| GitLab CI 생성 | 프로필마다 빌드·테스트 작업과 격리 검사 작업. 최상위 `GIT_LFS_SKIP_SMUDGE: "1"`(LFS 파일을 받지 않는다), 더할 변수는 `tdd.config.json`의 `ci.variables`. 작업별 services·variables·스크립트 앞뒤·격리 검사 이미지는 `profiles[].ci`, 그 밖은 `.gitlab-ci.local.yml`(있으면 include). 비밀값으로 보이는 변수 값은 WARN |
| GitHub Actions 생성 | `tdd.config.json`의 `"platform": "github"` 프로젝트용. 같은 프로필로 `.github/workflows/team-tdd.yml`(바뀐 프로필 판정 `changes`, 프로필별 빌드·테스트, PR 격리 검사, 결과 모음 `team-tdd` — 필수 체크 하나), PR 템플릿, `gh` 로 PR 만들기·자동 머지 안전 확인. 변수 `$NAME` → `${{ secrets.NAME }}`. GitHub.com 만 |

언어 차이는 프로젝트 루트의 **`tdd.config.json`** 하나에 모은다(테스트·구현 경로, 테스트·빌드·Red 확인·로컬 실행(`run`) 명령). 프리셋에 없는 언어도 이 파일만 채우면 쓸 수 있다.

## 프로젝트에 적용하기
1. 플러그인을 받는다(아래 "설치").
2. **새 프로젝트**는 생성 화면으로 만든다. Claude Code 에서 `/team-tdd:new-project`, 또는 이 저장소를 받아 한 줄로:
   ```bash
   npm run new-project                          # 새 프로젝트는 이 저장소의 상위 폴더(예: c:\git)에 만든다
   npm run new-project -- --parent D:/work      # 만들 위치 지정 (--port 61000 포트 고정, --no-open 브라우저 안 열기)
   ```
   Node 18 이상과 git 만 있으면 된다(`npm install` 불필요). 화면은 127.0.0.1 에서만 열리고, 콘솔에 찍힌 토큰 주소로 연다. 끝내려면 Ctrl+C.
   고를 수 있는 모든 스택의 골격을 실제로 빌드·테스트해 확인했다: Spring Boot 4.x·3.x(Gradle), eGovFrame 5.0(Maven), ASP.NET Core(.NET 8·9·10), FastAPI(Python 3.12·3.13), React, Vue, Angular 22(Vitest), Flutter.
3. **이미 있는 저장소**는 Claude Code 로 열고 `/team-tdd:init-project` — 언어를 감지하고 질문한 뒤 `tdd.config.json`, `tools/tdd/`, `CLAUDE.md`, `project-docs/`, MR 템플릿(GitHub 는 PR 템플릿), `.gitlab-ci.yml`(GitHub 는 `.github/workflows/team-tdd.yml`), `.claude/settings.json`을 만든다. 저장소 플랫폼은 origin 주소로 추정하고 모르면 묻는다.
4. 팀원은 저장소를 받고 `project-docs/guide/team-setup.md`대로 플러그인을 한 번 설치한다.

## 설치
표준 저장소는 GitHub 공개 저장소 `https://github.com/harrison-kook/ai-team-standard`다(로그인 없이 읽힌다).
```
claude plugin marketplace add https://github.com/harrison-kook/ai-team-standard.git
claude plugin install team-tdd@ai-team-standard
```
주소는 git HTTPS 형식으로 쓴다(짧은 `owner/repo` 형식은 SSH 를 먼저 시도한다). GitLab 사본(`https://<gitlab-host>/<group>/<repo>.git`)은 보관 전까지 GitHub 를 따라가는 미러라, 그 주소로 이미 설치한 PC 는 그대로 업데이트된다(Git 이 GitLab 을 비밀번호 입력 없이 읽을 수 있어야 한다). 설치는 PC 마다 위 두 명령으로 한 번 한다. 프로젝트의 `.claude/settings.json`(생성 화면·init-project 가 마켓플레이스 주소가 있을 때 만든다)은 대화형 세션에서 설치를 안내할 뿐, 비대화형·도구가 띄운 작업 세션에서는 아무것도 하지 않는다. 확인: `claude plugin list`에 `team-tdd@ai-team-standard`. 설치 없이 한 세션만: `claude --plugin-dir <이 저장소>/plugins/team-tdd`.
업데이트: `/plugin marketplace update ai-team-standard`.

## 폴더
```
.claude-plugin/marketplace.json
plugins/team-tdd/
  .claude-plugin/plugin.json
  agents/                     test-writer, implementer (역할 서브에이전트)
  hooks/hooks.json            PreToolUse(역할 차단, push 대상 확인), SessionStart(공통 규칙, git 설정 경고)
  rules/core.md               공통 규칙
  scripts/                    guard-tests, guard-push, session-context, check-test-isolation, list-docs, gen-gitlab-ci, gen-github-actions, changed-profiles, qa-draft, qa-export, tdd-flow(TDD 진행 표시), lib/tdd-config·tdd-flow·git-checks·ci-common·qa-doc·test-names·xlsx
  scripts/new-project/        생성 화면: generate(파일 목록), skeletons(언어별 골격), write(쓰기·git), server·ui.html·ui-logic(화면 표시 로직)
  profiles/*.json             언어 프리셋
  skills/*/SKILL.md
  templates/                  CLAUDE.md, project-docs, MR 템플릿, .claude 설정
tests/                        node --test
docs/decisions/               이 표준의 결정 기록
```

## 변경 기록
- 0.9.4: 원격 연결 안내(`project-docs/guide/remote-setup.md`)를 실제로 따라 해 본 결과 반영 — `gh repo create --push`는 guard-push hook 이 막지 않음(Claude 에게 시키지 않음), 비공개로 만들어 확인한 뒤 공개 전환, 첫 push 해시 비교, 워크플로 없이 첫 push 한 경우(필수 체크는 API 로), PR 필수 API 형태, 공개 저장소 Actions 설정(토큰 읽기 전용·포크 PR 승인은 all outside collaborators, `.github/` 변경은 사람이 확인), 기본 브랜치 보호의 필수 체크를 `checks`(GitHub Actions 앱 id 15368)로, 플러그인 설치 확인 단계. 표준 저장소를 GitHub(`https://github.com/harrison-kook/ai-team-standard`)로 이식, GitLab 은 보관 전까지 미러(결정 `docs/decisions/20261221-repo-github-port.md`·`20261221-standard-remote-setup-github-port.md`)
- 0.9.3: 생성 골격에 DB 데이터 접근·드라이버(Spring JPA·eGovFrame psl-dataaccess·EF Core·SQLAlchemy, 생성기 기본값)와 API 문서 도구(springdoc 고정 판, .NET 8 Swashbuckle·9 이상 Microsoft.AspNetCore.OpenApi), DB 를 고르면 예시 테스트는 DB 없이(`@WebMvcTest`), 접속은 환경변수 자리만, `project-docs/guide/env.md`·CLAUDE.md "테스트 DB·스키마 준비" 칸과 미결, JDK 툴체인 안내, Spring Boot 4 스타터 이름, 원격 저장소 연결 안내(`project-docs/guide/remote-setup.md`), 외부 연동 실제 키 확인 규칙(결정 `docs/decisions/20261218-standard-generator-db-apidoc.md`·`20261218-standard-generator-jdk-guide.md`·`20261218-standard-remote-setup-guide.md`·`20261218-standard-external-real-key-check.md`)
- 0.9.2: 생성기 빠른 수정 — 마켓플레이스 주소는 표준 저장소(설치 정보에서 기본값, 프로젝트 주소 검증 오류, settings.json ref 생략), Windows gradlew 실행 비트, package-lock.json 은 항상 생성, group 계산·영역 규칙 예시 paths, 미결 추천 칸·new-feature 안내, 시험 문서 기능ID 여럿·집계 정리·결과서 격리 검사 시트·QA Nit(결정 `docs/decisions/20261218-standard-generator-marketplace-url.md`·`20261218-standard-generator-package-lock.md`·`20261218-standard-generator-skeleton-v092.md`·`20261218-standard-skill-guidance-v092.md`·`20261218-standard-qa-docs-v092.md`)
- 0.9.1: 시험 문서 — `project-docs/qa` 템플릿·`guide/qa.md`, 시험 문서 초안(`qa-draft`), 제출용 시험 절차서·결과서 엑셀(`qa-export`), new-feature·compare-screens·write-mr-description·review-mr·write-spec-tests·MR(PR) 템플릿 반영(결정 `docs/decisions/20261218-standard-qa-docs.md`)
- 0.9.0: 격리 검사 새 설정(env·clean·시작 점검·guard·주석만)과 `--green` 바뀐 프로필만(`--green-all`), 병렬 라인 DB 규칙, 팀원 시작 안내(`docs/getting-started.md`), GitHub 지원(Actions 워크플로 생성·PR 템플릿·`gh` 자동 머지 예약)(결정 `docs/decisions/20261218-standard-isolation-v090.md`·`20261218-standard-parallel-db.md`·`20261218-standard-github-support.md`)

## 이 저장소 개발
`npm test`(Node 18+, 외부 패키지 없음). 같은 TDD 규칙을 따른다: `chore:` 스텁 → `test:` → `feat:`. 플러그인 형식 확인: `claude plugin validate plugins/team-tdd`, `claude plugin validate .`.
공통 규칙·스크립트를 바꾸면 `plugins/team-tdd/.claude-plugin/plugin.json`의 `version`을 올린다(팀원은 버전이 바뀌어야 새 내용을 받는다). 스크립트를 바꾸면 각 프로젝트는 `/team-tdd:init-project`(갱신 모드)로 `tools/tdd/`를 다시 복사한다.
