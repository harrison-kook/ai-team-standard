---
title: 격리 검사의 Red 는 러너의 테스트 실패 요약으로 판정한다(실행 실패는 오류)
date: 2026-12-15
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

오너가 v0.7.0 에 최우선으로 더한 항목(13번, 2026-12-15). 현상: `node_modules` 없는 복제본에서 vitest 가 `ERR_MODULE_NOT_FOUND`로 실패해도 종료 코드가 0 이 아니라 순환마다 "OK: Red 확인"이 나왔다. 또 새 테스트 일부만 실패해도(4 실패 / 34 통과) 통과했다.

1. Red 명령의 종료 코드가 0 이 아니면 출력에서 러너의 테스트 단위 요약을 찾는다(`lib/tdd-config.cjs`의 `parseTestSummary`): vitest `Tests  N failed | M passed`, jest `Tests: N failed, M passed`, node --test `ℹ fail N`/`# fail N`, pytest `N failed, M passed in`, Gradle `N tests completed, M failed`, Maven surefire 마지막 `Tests run: …, Failures: …, Errors: …`(Errors 도 실패로 센다 — 스텁의 "구현 전" 예외), dotnet `Failed: N, Passed: M`, flutter `+M -N: Some tests failed`, Karma `Executed T of T (N FAILED)`.
2. 실패한 테스트가 1개 이상일 때만 Red. 요약을 못 찾거나(모듈 없음·컴파일 오류·러너 오류) 실패 0개면(vitest `no tests`, pytest 수집 오류 `1 error`) **ERROR, 종료 코드 2**, 출력 끝부분을 보여 준다.
3. Red 줄에 `실패 N / 통과 M`을 보인다. 통과가 있으면 INFO "구현 전에도 통과한 테스트 M개 — 파일 단위 판정 한계, 리뷰어 확인". `review-mr` 1번에 같은 한계를 적었다.
4. `--verbose`여도 출력을 모아 판정하고 모은 출력을 그대로 보여 준다(흘려보내기 대신).
5. (QA 반영) 요약이 있어도 실패가 러너의 로드·환경 오류로 보이면 Red 가 아니라 **ERROR, 종료 코드 2**(`parseTestSummary`의 `loadError`):
   - node --test: 테스트 파일이 없는 모듈을 require 하면 파일 자체가 `ℹ fail 1`로 잡힌다. 출력의 `Cannot find module|package '…'` 줄 수가 실패 수 이상이면(실패가 그것뿐) 오류. 실제 단정 실패가 섞이면 Red.
   - surefire·Gradle: 출력에 `Failed to load ApplicationContext`, `Connection refused`, PostgreSQL JDBC 의 `Connection to <호스트:포트> refused`, `CannotGetJdbcConnectionException`, `ClassNotFoundException`, `COMPILATION ERROR`, `compileJava FAILED`·`compileTestJava FAILED`가 있으면 오류.
   - surefire 에서 `Failures: 0`이고 `Errors`만 있으면(스텁의 `UnsupportedOperationException` 등) **Red 로 인정**하고 INFO "실패 단정 없이 예외로만 Red — 예외가 스텁에서 났는지 리뷰어 확인"을 보인다. JUnit 은 스텁 예외를 Failures 가 아니라 Errors 로 세므로 Errors 만으로 오류를 내면 Java 스텁의 정상 Red 가 깨진다(PM 정정, 2026-12-15).
   - vitest 요약은 `Tests  N failed | M passed (T)`·`Tests  no tests` 형식까지 맞는 마지막 줄만 본다(사용자 로그의 "Tests  …" 줄 제외).
6. (QA 반영 중 발견) 러너를 고정 순서로 고르면 단정 메시지에 다른 러너의 요약 문구가 섞인 출력(이 저장소의 node --test 출력에 surefire 픽스처가 찍힘)을 다른 러너로 읽었다. 그래서 러너별 마지막 요약 중 **출력에서 가장 뒤에 나온 것**을 쓰고, node --test 요약 뒤의 `✖ failing tests:` 재출력은 판정에서 빼며, surefire·Gradle 요약은 줄 처음(`[INFO]`·`[ERROR]` 뒤)에 있는 것만 본다.

내가 정한 값(다르게 정하면 바꾼다):

- 파일 단위 판정 자체(새 테스트 하나하나의 Red)는 이번에 바꾸지 않았다. 러너마다 테스트 이름 출력 형식이 달라 비용이 크다. 수를 보이고 리뷰어가 본다.
- 통과 수에는 같은 파일의 기존 테스트도 들어간다(기존 파일에 케이스를 더한 경우).
- `--green`(HEAD 통과)은 종료 코드로만 본다.
- 한계: Gradle 요약(`N tests completed, F failed`)은 단정 실패와 예외(Errors)를 나누지 않는다. 그래서 Gradle 은 "예외로만 Red" INFO 를 낼 수 없고, 위의 로드·환경 오류 문구가 있을 때만 오류로 가른다(나누려면 `build/test-results` XML 을 읽어야 한다).
- 한계: 로드·환경 오류 문구는 출력 전체에서 찾는다. 실제 실패 테스트가 로그에 `Connection refused`를 찍어도 오류로 보고 멈춘다(Red 를 놓치는 쪽이 아니라 다시 확인하는 쪽). node 의 모듈 없음 줄이 리포터 때문에 두 번 찍히면 같은 쪽으로 기운다. 같은 까닭으로 실패 단정 메시지에 `Connection to … refused`·`CannotGetJdbcConnectionException` 같은 문구가 들어간 정상 Red(예: 연결 실패 처리를 검증하는 테스트)도 ERROR 가 된다.

## 이유

실행 실패를 Red 로 세면 격리 검사가 "테스트가 먼저 실패했다"는 근거를 잃는다. 종료 코드만으로는 둘을 가를 수 없어 러너 요약을 근거로 삼는다.

## 영향

- `tools/tdd/check-test-isolation.cjs`·`tools/tdd/lib/tdd-config.cjs`는 복사본이라 init-project 갱신 모드로 다시 받아야 한다. 생성기는 플러그인 사본을 그대로 넣는다.
- 프리셋에 없는 러너를 쓰는 프로젝트는 요약을 못 찾아 ERROR 가 난다. 그 러너의 요약 형식을 표준에 추가해야 한다.

## 관련

`20261215-standard-isolation-cycles`
