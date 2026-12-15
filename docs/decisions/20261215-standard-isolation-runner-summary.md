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

내가 정한 값(다르게 정하면 바꾼다):

- 파일 단위 판정 자체(새 테스트 하나하나의 Red)는 이번에 바꾸지 않았다. 러너마다 테스트 이름 출력 형식이 달라 비용이 크다. 수를 보이고 리뷰어가 본다.
- 통과 수에는 같은 파일의 기존 테스트도 들어간다(기존 파일에 케이스를 더한 경우).
- `--green`(HEAD 통과)은 종료 코드로만 본다.

## 이유

실행 실패를 Red 로 세면 격리 검사가 "테스트가 먼저 실패했다"는 근거를 잃는다. 종료 코드만으로는 둘을 가를 수 없어 러너 요약을 근거로 삼는다.

## 영향

- `tools/tdd/check-test-isolation.cjs`·`tools/tdd/lib/tdd-config.cjs`는 복사본이라 init-project 갱신 모드로 다시 받아야 한다. 생성기는 플러그인 사본을 그대로 넣는다.
- 프리셋에 없는 러너를 쓰는 프로젝트는 요약을 못 찾아 ERROR 가 난다. 그 러너의 요약 형식을 표준에 추가해야 한다.

## 관련

`20261215-standard-isolation-cycles`
