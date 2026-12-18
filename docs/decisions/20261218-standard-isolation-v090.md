---
title: 격리 검사 v0.9.0 — 격리 검사 환경변수(isolation.env), clean, 시작 점검(requirePaths·preflight), --green 은 바뀐 프로필만(--green-all), 주석만 바뀐 test·회귀 가드 test(guard), checkout 훅·LFS 무력화, 확인한 HEAD 출력
date: 2026-12-18
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

파일럿 피드백 P1(v0.9.0) A 묶음. 여러 라인 병렬 개발에서 반복해서 막힌 것들이다. PM 이 착수 질문을 모두 추천안대로 확정했다(2026-12-18).

1. **격리 검사 환경변수** `profiles[].isolation.env`(객체, 선택): 격리 검사가 Red 확인 단계의 명령(`clean`·`compile`·`red`)을 돌릴 때 환경변수로 넘긴다. `--green`에는 넣지 않는다(HEAD 에서는 정상 검증이 돌아야 한다). 용도 예: 다른 라인이 이미 공유 테스트 DB 에 적용한 마이그레이션 때문에 옛 test 커밋에서 Flyway 검증이 실패할 때 `"SPRING_FLYWAY_IGNORE_MIGRATION_PATTERNS": "*:missing,*:future"`. 러너 인자 형식(Maven `-D`, Gradle 테스트 JVM)과 무관해 언어 중립이다. 프리셋에는 넣지 않는다(Flyway 를 쓰는 프로젝트가 고른다). 키는 변수명 형식, 값은 문자열·숫자·참거짓. 비밀값 경고(`secretVariableWarnings`) 대상에 포함한다. 출력에는 이름만 보인다.
2. **clean** — 프로필 키 `clean`(또는 `isolation.clean`, 문자열): Red 확인에서 checkout 할 때마다 `compile` 앞에, `--green`에서 `testCommand` 앞에 돌린다(이전 커밋의 산출물·지운 매퍼·옛 마이그레이션 잔재 제거). **java-maven 프리셋에만** 기본 `./mvnw -q clean`. 프리셋 기본 clean 은 그 프로필 `testCommand`와 같은 실행기를 쓴다: wrapper 가 없는 저장소(init-project 치환, 생성 화면의 eGovFrame 골격)는 `mvn -q clean`. Gradle 프리셋에는 넣지 않는다. clean 실패는 환경 오류(ERROR, 종료 2)이고, 실행기를 못 찾으면(셸 종료 127 등) "clean 실행기 <이름>을 찾을 수 없습니다"를 보인다. 끄려면 키를 지운다.
3. **시작 점검** — checkout 전에, Red·Green 대상 프로필마다:
   - `isolation.requirePaths`(문자열 배열, 프로필 폴더 기준): 없으면 즉시 ERROR(종료 2). JS 프리셋(js-vitest·js-jest·angular·angular-vitest)은 기본 `["node_modules"]`.
   - `isolation.preflight`(명령 배열): 차례로 돌려 0 이 아니면 ERROR(종료 2). DB 접속 수 같은 점검은 프로젝트가 자기 클라이언트로 쓴다. DB 접속 수를 도구가 직접 재는 것은 넣지 않았다: DB 마다 프로토콜·인증을 Node 표준 모듈로 구현해야 하고 비밀번호를 다뤄야 한다.
4. **`--green`은 바뀐 프로필만**(기본 동작 변경): `<기준>...HEAD`에서 바뀐 파일이 그 프로필의 `main`·`test` glob 에 들거나, 루트가 아닌 프로필이면 `dir` 아래에 있을 때만 그 프로필의 Green 을 돈다. 루트 프로필(`dir` 없음·`.`)은 어느 프로필에도 속하지 않는 파일(어느 glob 에도, 다른 프로필 `dir`에도 없는 루트 `pom.xml`·`package.json`·`vite.config` 등)도 바뀐 것으로 본다. 옮긴 파일(rename)은 옛 경로도 본다(`git diff --no-renames`, 프로필 밖으로 옮겨도 옛 프로필이 바뀐 것). `tdd.config.json`이 바뀌면 모든 프로필. `--green`과 `--green-all`을 함께 쓰면 사용법 오류(QA 반영 2026-12-18). 건너뛴 프로필은 INFO. 모든 프로필은 **`--green-all`**. `--profile`이 있으면 그 프로필만(바뀜 무관). `--red-only`와 함께 쓰면 사용법 오류. 생성 CI 격리 작업은 `--green`을 쓰지 않아 영향 없다.
5. **주석·공백만 바뀐 기존 테스트**: 구현 이후 `test:` 커밋이 기존 테스트를 고쳤어도 바뀐 줄이 모두 빈 줄·주석이면(공백 차이 무시) WARN 이 아니라 INFO "주석·공백만". 주석 접두어 기본 `//` `/*` `*/` `#` `<!--` `-->`이고 `*`로 시작하는 줄은 /* 블록 안일 때만 주석으로 센다(QA 반영 2026-12-18: `*`·`--`를 그냥 접두어로 두면 마크다운 목록·`--count` 같은 실제 줄 변경을 주석으로 잘못 봤다). SQL 프로필은 `isolation.commentPrefixes`에 `"--"`를 넣는다. 여러 줄 문자열·docstring 은 가르지 못해 WARN 그대로(안전한 쪽).
6. **회귀 가드 test**: 범위에 `guard` 토큰이 있는 test 커밋(`test(guard):`, `test(OR1,guard):`)은 구현 전부터 통과하는 것이 정상인 회귀 방지 테스트다. 그 커밋의 테스트는 Red 대상에서 빼고(순환을 만들거나 늘리지 않는다) INFO 로 알린다. 기존 테스트의 줄을 지우거나 고친 WARN 은 가드여도 그대로다. 가드 test 바로 뒤의 구현 커밋은 Red 를 확인할 test 가 없어 WARN. 가드 test 가 그 커밋에서 통과하는지는 돌려 보지 않는다(Green 이 HEAD 에서 확인).
7. **checkout 훅·LFS**: 격리 검사의 `git checkout`은 `core.hooksPath`를 빈 임시 폴더로 주고, `git lfs`가 없으면 LFS filter 도 끈다(`filter.lfs.required=false`, smudge·process 비움). 파일럿 CI 에서 Runner 가 깐 LFS post-checkout 훅이 git-lfs 없는 작업 이미지에서 "This repository is configured for Git LFS but 'git-lfs' was not found on your path"로 종료 1 해 격리 검사가 멈췄다(clone 단계가 아니라 격리 검사 안의 checkout). 로컬 PC 에도 같은 효과다.
8. **지운 파일 메시지**: 한 순환에서 더했다가 지운 테스트 파일의 존재 확인에서 `fatal: path ... does not exist`가 찍히지 않게 한다(판정은 그대로).
9. **확인한 HEAD**: 통과 줄에 확인한 HEAD 와 기준의 짧은 해시를 적는다(`OK: 테스트 격리 검사 통과 (HEAD 1a2b3c4d, 기준 origin/main 5e6f7a8b)`). QA 가 확인한 HEAD 와 MR HEAD 가 다를 때의 규칙(review-mr)의 근거다.

## 이유

파일럿에서 Flyway 검증 충돌, Maven 산출물 잔재, 프런트만 바꿨는데 DB 가 필요한 `--green`, 주석 수정·회귀 가드에 대한 거짓 WARN/FAIL, node_modules 없음을 Red 실행 뒤에야 아는 것, CI 의 LFS 훅 실패가 여러 라인에서 반복됐다.

## 영향

- 이미 만든 저장소: init-project 갱신 모드로 `tools/tdd`를 다시 복사한다. java-maven 프로필에 `clean`, JS 프로필에 `isolation.requirePaths`를 넣을지 묻는다.
- `--green`을 돌리던 곳(new-feature 7단계, review-mr)은 바뀐 프로필만 보게 된다. 전체가 필요하면 `--green-all`.
- 플러그인 버전 0.9.0.

## 다음 판 후보

- 구현 이후 `test:` 커밋이 기존 테스트에 줄을 **추가만** 했는데 그 줄이 skip·Disabled·주석 시작(테스트를 끄는 줄)이면 지금은 INFO 다. 다음 판에서 WARN 으로 올리는 것을 검토한다(QA 참고, 이번 범위 밖).

## 관련

`20261215-standard-isolation-skipped-red-only`, `20261211-standard-ci-lfs`, `20261218-standard-parallel-db`, `20261218-standard-mr-template-v090`
