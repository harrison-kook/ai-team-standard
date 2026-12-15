---
title: 구현 역할은 테스트 밖 동작을 정하지 않는다, 화면 기능은 실제로 띄워 확인한다(tdd.config.json run)
date: 2026-12-15
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

오너가 지시한 파일럿 P0 수정(2026-12-15).

현상 2: implementer 가 탭 클릭 때 검색어 처리, 다시 조회할 때 펼침 유지 같은 테스트 밖 동작을 스스로 정하고 보고만 했다("미결은 가정 금지"와 충돌).
현상 3: 가짜 API 테스트는 통과했지만 실제로 띄우면 `/api` 프록시가 없어 항상 오류였다.

1. `implement-to-tests` 스킬과 `implementer` 에이전트: 테스트·결정에 없는 사용자 동작은 정하지 않고, 테스트를 통과시키는 최소 구현에서 멈춘 뒤 `project-docs/open-issues/`에 미결 초안(`_template.md` 형식, `status: 미결`)을 쓰고 보고한다. 보고 형식에 "정하지 않은 동작" 목록과 미결 초안 경로를 넣었다. `new-feature` 6단계는 그 목록을 사용자에게 묻고, 답이 나오면 `record-decision` 뒤 새 test→feat 순환으로 진행한다.
2. `new-feature` 7단계: 화면이 있는 기능은 백엔드·프런트를 실제로 띄워(`tdd.config.json`의 `run`, 포트가 쓰이고 있으면 다른 포트) 주요 흐름을 확인하고, 화면별 스크린샷을 남기고, 화면설계서(또는 프로토타입)와 대조한 차이를 적는다. 띄울 수 없으면 완료로 보지 않는다. `review-mr` 점검 항목(10·11)과 MR 템플릿("화면 확인" 절, 테스트 체크 항목)에 같은 내용.
3. `tdd.config.json` 프로필에 선택 항목 `run`(로컬 실행 명령, 빈 값이 아닌 문자열)을 추가했다. 언어 프리셋·init-project·생성기·CLAUDE.md 프로필 표(실행 열)를 함께 맞췄다.

내가 정한 값(다르게 정하면 바꾼다):

- 프리셋 `run`: `java-gradle`·`kotlin-gradle` `./gradlew bootRun`, `java-maven` `./mvnw spring-boot:run`, `js-vitest` `npm run dev`, `js-jest`·`angular`·`angular-vitest` `npm start`, `flutter` `flutter run`. `dotnet`·`python-pytest`는 실행할 프로젝트·진입점이 프로젝트마다 달라 비워 두고 init-project 가 묻는다. init-project 는 프리셋 값도 제안으로만 쓰고 사용자에게 확인한다.
- 생성기 `run`: Spring Boot(Gradle) `./gradlew bootRun`, eGovFrame(Maven, wrapper 없음) `mvn spring-boot:run`, ASP.NET Core `dotnet run --project src/<이름>.Api`, FastAPI `python -m uvicorn app.main:app --reload`, React·Vue `npm run dev`, Angular `npm start`, Flutter `flutter run`.
- Maven 은 프리셋(`./mvnw`)과 생성 골격(`mvn`)을 다르게 둔다(QA 리뷰 반영). 프리셋은 wrapper 가 흔한 기존 저장소용이라 다른 명령(`testCommand` 등)과 같이 `./mvnw`, eGovFrame 골격은 wrapper 를 만들지 않아 모든 명령이 `mvn`이다. Git Bash 로 도는 Windows 에서도 `./mvnw`는 돈다. 규칙은 한 프로필 안에서 `run`과 `testCommand`의 실행 파일을 섞지 않는 것이고(테스트로 고정), 프리셋 `notes`에 mvnw 가 없으면 모든 명령을 `mvn`으로 바꾸라고 적었다.
- 스크린샷은 `local/` 아래에 두고 MR 에 첨부한다(저장소에 커밋하지 않는다).
- 미결 초안은 implementer 가 구현 커밋에 함께 넣어도 된다(테스트·구현 파일이 아니라 hook 이 막지 않는다).
- 생성 골격의 Vite 설정에 `/api` 프록시를 넣는 것은 이번에 하지 않았다. 백엔드 포트·경로를 정해야 하는 일이라 따로 정한다.

## 이유

테스트 밖 동작은 명세의 빈칸이고, 구현 AI 가 정하면 사람이 리뷰하지 않은 규칙이 코드에 들어간다. 가짜 API 테스트는 화면 연결(프록시·CORS·포트)을 보지 못하므로 화면 기능의 완료 기준에 실제 실행을 넣는다.

## 영향

- 플러그인 업데이트(0.6.0)만으로 적용: 스킬·에이전트·review-mr 안내, 생성기.
- 이미 만든 저장소가 바꿔야 하는 것: `tdd.config.json` 프로필에 `run` 추가(init-project 갱신 모드가 프리셋과 비교해 묻는다), `CLAUDE.md` 프로필 표에 실행 열(선택), `.gitlab/merge_request_templates/Default.md`의 "화면 확인" 절(템플릿에서 옮긴다).

## 관련

`20261209-standard-role-subagents`, `20261211-standard-project-specs`
