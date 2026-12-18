# {{PROJECT_NAME}}

> 팀 공통 규칙(TDD·가정 금지·push 허락·MR·보안)은 **team-tdd 플러그인**이 세션 시작 때 넣는다. 이 파일에는 **이 프로젝트에만 해당하는 것**을 쓴다. 공통 규칙과 다르면 이 파일이 우선한다.
> 플러그인이 설치되지 않은 팀원은 `project-docs/guide/team-setup.md`를 먼저 본다.
> **플러그인 로드 확인(AI):** 세션 맥락에 "팀 공통 규칙 (team-tdd 플러그인)"이 없거나 `team-tdd:` 스킬이 보이지 않으면 이 세션에 플러그인이 로드되지 않은 것이다. 스킬 내용을 짐작해 흉내 내지 말고, 작업 전에 사용자에게 알린다: "team-tdd 플러그인이 이 세션에 없다. `project-docs/guide/team-setup.md` 2절대로 설치하고 새 세션을 연다."

## 프로젝트 개요
{{OVERVIEW}}

## 구성과 명령 (`tdd.config.json`)
{{PROFILE_TABLE}}

- 테스트 격리 검사(MR 전, 작업 변경은 먼저 커밋): `node tools/tdd/check-test-isolation.cjs origin/{{DEFAULT_BRANCH}}`
- 결정·미결 목록: `node tools/tdd/list-docs.cjs` (`--open` 미결, `--id <ID>` ID 로 찾기)

## 기준 문서와 우선순위
문서끼리 다를 때는 아래 순서로 따른다.
{{DOC_PRIORITY}}

- 원본 파일 위치: `project-docs/specs/` (결정사항 제외). 이름·버전을 위 목록과 맞춘다. 넣는 법은 [project-docs/specs/README.md](project-docs/specs/README.md).

## 협업 규칙 (이 프로젝트)
- 기본 브랜치: `{{DEFAULT_BRANCH}}`
- 브랜치 이름: {{BRANCH_RULE}}
- 식별자(기능ID·화면ID 등): {{ID_RULE}}
- 저장소 플랫폼: {{PLATFORM}}
- 자동 머지 예약: {{AUTO_MERGE}}

## 기술 스택과 코딩 규칙
{{STACK}}
- 테스트 DB·스키마 준비: {{TEST_SCHEMA}}
- API 문서 도구: {{API_DOC_TOOL}}
- 코드 영역별 규칙은 `.claude/rules/<영역>.md`에 두고 머리말 `paths:`로 그 코드를 열 때만 읽히게 한다(예: `.claude/rules/_example.md`).

## 상세 문서 (해당 작업을 할 때 먼저 읽는다)
| 작업 | 읽을 문서 |
|---|---|
| 테스트 작성·완료 판단(TDD) | [project-docs/guide/tdd.md](project-docs/guide/tdd.md) |
| 테스트·구현 역할(에이전트·역할 세션), Claude 요청 예시 | [project-docs/guide/dev-workflow.md](project-docs/guide/dev-workflow.md) |
| 시험 문서(시험 케이스·결과, 제출용 시험 절차서·결과서 엑셀) | [project-docs/guide/qa.md](project-docs/guide/qa.md) |
| 팀원 개인 설정(플러그인·MR(PR) 도구·역할 세션·JDK 등 개발 도구) | [project-docs/guide/team-setup.md](project-docs/guide/team-setup.md) |
| 환경변수·로컬 실행 설정(DB 접속 등, 값은 저장소에 넣지 않는다) | [project-docs/guide/env.md](project-docs/guide/env.md) |
| 원격 저장소 처음 연결(빈 저장소·첫 push 는 사람이·저장소 설정·기본 브랜치 보호·첫 CI) | [project-docs/guide/remote-setup.md](project-docs/guide/remote-setup.md) |
| 기능을 만들거나 고치기 전(관련 결정 확인), 결정·미결 기록 | [project-docs/decisions/README.md](project-docs/decisions/README.md), `record-decision` 스킬 |
| 반복 절차 | 스킬 `/team-tdd:<이름>`: `new-feature`, `write-spec-tests`, `implement-to-tests`, `record-decision`, `compare-screens`(화면 대조), `db-script`(DB 스크립트, 실행은 사람), `review-mr`, `write-mr-description`, `after-merge`, `sync-with-main` |
