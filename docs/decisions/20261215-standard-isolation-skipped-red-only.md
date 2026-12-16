---
title: 격리 검사 — 건너뛴 테스트는 따로 세어 WARN, 프로필별 격리 검사 명령(isolation), 리뷰 게이트용 --red-only, 기반 작업 구현 접두어
date: 2026-12-15
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

파일럿 2차 P1(v0.8.0) 1·2·6번과 보충(프로필별 격리 검사 명령). 현상: DB 같은 외부 의존 테스트를 CI 프로필·조건으로 건너뛰면, 건너뜀을 통과로 보아 "구현 전에도 통과" FAIL 이 나고, 건너뛰지 않으면 접속 실패가 환경 오류(ERROR)가 됐다(Maven 의 DB 없는 CI 프로필 사례). DB 가 없을 때 `--green`도 백엔드 프로필 때문에 FAIL 이라 `--profile`로 나눠 돌려야 했다. 사람 리뷰 게이트(test: 직후)에는 Red 를 확인할 방법이 없었다. 기반 작업 브랜치에서 구현 커밋 접두어가 정해져 있지 않았다.

1. **건너뜀(skipped)** (PM 확인: (a) 구현, (b) 문서만): `parseTestSummary`가 러너별 건너뜀 수(`skipped`)와 찾을 수 있으면 이름(`skippedNames`)을 따로 센다 — vitest `N skipped`, surefire `Skipped: N`(클래스별 줄의 `- in <클래스>`), Gradle `N skipped`(`클래스 > 메서드 SKIPPED`), node `ℹ skipped N`/`# skipped N`(`# SKIP` 줄), jest, pytest(`SKIPPED [N] 파일:줄`), dotnet, flutter `~N`, Karma `(skipped N)`.
   - Red 명령이 종료 0 이고 실패 0·통과 0·건너뜀 1 이상이면 FAIL 대신 **WARN**(종료 0): 건너뛴 테스트 이름(못 찾으면 대상 파일, 10개 넘으면 "외 N개"), "외부 의존이 있는 환경에서 Red 를 확인해 결과를 MR 설명에 붙이세요". 건너뛰게 만들어 Red 확인을 피하는 구멍이 되므로 이름을 보인다(PM 지시).
   - 건너뜀과 통과가 섞이고 실패가 없으면 지금처럼 FAIL. 실패가 있으면 Red, 줄에 `/ 건너뜀 N`, INFO 로 건너뛴 테스트.
   - `review-mr` 1번과 MR 템플릿(이 저장소 `.gitlab/`, 생성기·init-project 가 배포하는 템플릿)에 "건너뜀 WARN 이면 로컬 Red 결과를 MR 설명에 붙인다".
   - (b) 늘 빼야 하는 파일은 기존 `redExclude`로 한다(가이드에만 적었다). 태그·Maven 프로필별 제외 목록 설정은 러너마다 선택 문법이 달라 넣지 않았다.
2. **프로필별 격리 검사 명령**: `tdd.config.json` 프로필의 선택 항목 `isolation: { red, testCommand, compile }`. 있는 항목만 격리 검사(Red 확인·컴파일·`--green`)가 프로필 값 대신 쓴다. 예: `"isolation": { "red": "./mvnw -B test -Pno-db -Dtest={join:,:{name}}", "testCommand": "./mvnw -B test -Pno-db" }`. `loadConfig`가 형식(객체, 알려진 키, 빈 값 아닌 문자열)을 검사한다. `redTargets`는 `isolation.red`만 있어도 대상으로 본다.
3. **`--red-only`**: HEAD 가 `test:` 커밋일 때 마지막 구현 커밋 이후의 `test:` 커밋들(사이 `chore:` 포함)이 더하거나 바꾼 테스트의 Red 만 확인한다. 커밋 규칙 검사는 그대로. HEAD 가 `test:`가 아니면 ERROR(종료 2), `--green`과 함께 쓰면 사용법 오류. `new-feature` 5-3 에서 메인 세션이 돌린다(사람 리뷰 게이트의 근거).
4. **기반 작업 접두어**: 기능이 아닌 기반 작업(DB·공통 설정)도 test→구현이면 구현 커밋은 `feat(<영역>):`(예 `feat(db):`)·`fix:`·`refactor:`. 격리 검사는 지금도 이들을 구현으로 본다(테스트로 고정). `chore:`는 스텁으로 보므로, `test:` 뒤에 구현 파일을 바꾼 `chore:`만 있고 구현 커밋이 없으면 WARN(Red 확인 생략, 구현 접두어 안내). `test:` 사이의 `chore:`(진행 중 스텁 수정)는 경고하지 않는다. 공통 규칙·`tdd.md`에 적었다. 공통 작업 브랜치 이름 규칙은 v0.7.0 그대로.

내가 정한 값(다르게 정하면 바꾼다):

- 덮어쓰기 이름은 `isolationTestCommand` 하나가 아니라 `isolation` 객체(`red`·`testCommand`·`compile`). Red 도 같은 프로필 옵션(-P)이 필요해서다. 환경변수 덮어쓰기는 넣지 않았다(같은 저장소 설정으로 로컬·CI 가 같게 돈다).
- 건너뜀 WARN 은 종료 0. 판단은 리뷰어가 한다.
- `--red-only`에서 대상 테스트가 없으면(테스트 경로 밖 파일만) 그냥 통과한다.
- 한계: Gradle 은 실패가 없으면 요약 줄을 찍지 않아 모두 건너뛴 경우 요약을 못 찾고 지금처럼 FAIL 이 난다(`build/test-results` XML 을 읽어야 한다). 건너뛴 이름은 러너가 찍을 때만 보인다(vitest·jest 는 기본 리포터에서 이름을 찍지 않을 수 있다 — 그때는 파일). 찾은 이름 수가 건너뜀 수보다 적으면 "(이름 일부만)"을 붙인다(QA, node 의 이유 붙은 건너뜀 `﹣ 이름 (…ms) # 이유`도 이름을 찾는다).
- 한계(파일 단위 판정): Red 는 대상 파일 단위로 돌린다. 새 테스트를 기존 테스트 파일에 더하고 새 테스트가 모두 건너뛰어지면 같은 파일의 기존 테스트가 통과해 "건너뜀과 통과가 섞이고 실패 없음"이 되어 WARN 이 아니라 "구현 전에도 모두 통과" FAIL 이 난다. 이때는 로컬(의존이 있는 환경)에서 Red 를 확인해 MR 설명에 붙이고, 가능하면 외부 의존 테스트를 따로 파일로 둔다.

## 이유

외부 의존 테스트는 Red 도 통과도 아닌 "확인 못함"이다. 숨기지도 막지도 않고 이름과 함께 드러내 사람이 로컬 결과로 메운다. 리뷰 게이트에서 Red 를 보면 사람이 이미 통과하는 테스트를 승인하는 일을 막는다.

## 영향

- `tools/tdd/check-test-isolation.cjs`·`tools/tdd/lib/tdd-config.cjs`는 복사본이라 init-project 갱신 모드(`tools/tdd 업데이트`)로 다시 받아야 `--red-only`·건너뜀·`isolation`·접두어 WARN 이 생긴다.
- `isolation`을 쓰려면 프로젝트의 `tdd.config.json`을 직접 고친다(init-project 가 묻는다).
- MR 템플릿 체크 항목은 프로젝트의 `.gitlab/merge_request_templates/Default.md`에 직접 옮긴다.

## 관련

`20261215-standard-isolation-runner-summary`, `20261215-standard-isolation-cycles`
