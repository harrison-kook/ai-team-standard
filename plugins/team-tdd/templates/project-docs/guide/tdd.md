# 테스트·완료 기준 (TDD)

> team-tdd 표준 문서. 언어와 무관하며, 언어별 경로·명령은 루트의 `tdd.config.json`에 있다.

## 원칙
1. **Red** — 구현 전에 명세(기능 정의·화면 설계·결정)의 처리 내용과 권한 규칙을 테스트로 먼저 쓰고, 실패하는 것을 확인한다.
2. **Green** — 테스트를 통과시키는 최소한의 코드를 쓴다.
3. **Refactor** — 테스트가 통과한 상태에서 정리한다.

QA 가 따로 없다고 보고 테스트를 유일한 안전장치로 다룬다. 정상 경로뿐 아니라 **오류·경계값·권한(미로그인·권한 없음·상태별 제한)**을 테스트한다.

## 커밋 순서
1. **스텁** `chore:` — 구현 없이 시그니처만(함수·메서드·DTO·인터페이스, 본문은 "구현 전" 예외). 테스트가 컴파일·import 될 만큼만.
2. **테스트** `test:` — 명세와 스텁 시그니처만 보고 쓴다. 새 테스트가 실패하는 것을 확인한다. 사람이 리뷰한다(`write-spec-tests` 스킬).
3. **구현** `feat:`/`fix:` — 테스트를 통과시키는 구현만 한다. **구현 커밋은 테스트 파일을 건드리지 않는다.** 테스트가 틀렸다고 보이면 고치지 말고 보고한다(`implement-to-tests` 스킬).

커밋 제목은 `test(OR1):`, `chore(OR1):`처럼 범위를 붙여도 된다.

**기반 작업**(기능이 아닌 DB·공통 설정 등, 공통 작업 브랜치)도 test→구현 순서를 쓰면 구현 커밋 접두어는 `feat(<영역>):`(예: `feat(db):`)·`fix:`·`refactor:`다. 격리 검사는 `chore:`를 스텁으로 본다. 그래서 구현을 `chore:`로 커밋하면 Red 를 확인하지 않고 WARN 을 낸다.

## `tdd.config.json`
프로젝트의 프로필(언어·폴더 단위)마다 아래를 정한다. 역할 hook, 격리 검사, CI 가 모두 이 파일을 읽는다.

| 항목 | 뜻 |
|---|---|
| `main` / `test` | 구현·테스트 파일 경로(glob, 저장소 루트 기준). 테스트를 먼저 판별한다 |
| `dir` | 명령을 실행할 폴더 |
| `testCommand` / `buildCommand` | 전체 테스트 / CI 빌드 명령 |
| `compile` | (선택) Red 확인 전 테스트 컴파일. 실패하면 "스텁 누락"으로 본다 |
| `red` | 새 테스트만 실행하는 명령. `{each:--tests {class}}`, `{join:,:{name}}`, `{each:{file}}` |
| `redInclude` / `redExclude` | Red 확인 대상 테스트 거르기(예: DB 가 필요한 테스트 제외) |
| `isolation` | (선택) 격리 검사만 쓰는 명령 덮어쓰기 `{ "red", "testCommand", "compile" }`. 없는 항목은 프로필 값. 예: DB 없는 Maven 프로필 `"isolation": { "red": "./mvnw -B test -Pno-db -Dtest={join:,:{name}}", "testCommand": "./mvnw -B test -Pno-db" }` |

## 생성 CI 확장 지점
`.gitlab-ci.yml`은 `tdd.config.json`으로 다시 만든다(init-project). 생성본을 손으로 고치면 재생성 때 사라지므로 아래 두 곳에 둔다.

- 프로필별 `ci`: 그 프로필의 빌드 작업과 `test-isolation-<프로필>` 작업에 함께 들어간다.
  ```json
  "ci": {
    "services": ["postgres:16"],
    "variables": { "POSTGRES_DB": "order", "DB_PASSWORD": "$CI_DB_PASSWORD" },
    "scriptBefore": ["./scripts/wait-db.sh"],
    "scriptAfter": [],
    "isolationImage": "<JDK 와 Node 18+ 가 든 이미지:태그>"
  }
  ```
  `scriptBefore`·`scriptAfter`는 빌드·격리 검사 명령의 앞뒤에 붙는다(생성 CI 에는 따옴표 문자열로 들어가 `:`·`#`가 든 명령도 그대로다). `scriptAfter`는 같은 `script` 안이라 앞의 빌드·격리 검사가 실패하면 실행되지 않는다. 실패해도 돌아야 하는 정리라면 `.gitlab-ci.local.yml`의 `after_script`가 맞다(생성 작업에 `after_script`가 없을 때). `isolationImage`는 격리 검사 작업만 쓰는 이미지다. 격리 검사 작업은 이미지에 node 가 없으면 apt 로 설치하는데 버전이 이미지마다 달라, Node 18 미만이면 멈춘다. 그때 Node 18+ 가 든 이미지(태그 고정)를 준다. `isolationAllowEnvError`(참거짓, 기본 `false`)는 아래 "외부 의존(DB 등) 테스트"를 본다.
- `.gitlab-ci.local.yml`: 있으면 생성본이 include 한다. 새 작업이나 생성 작업에 **없는** 키(예: `tags`)를 더할 때 쓴다. GitLab 은 include 한 파일보다 `.gitlab-ci.yml`의 값을 우선하므로, 생성 작업에 이미 있는 키(`script`·`image` 등)는 이 파일로 덮어쓸 수 없다. 그런 것은 `profiles[].ci`나 프로필 명령으로 바꾼다.
- **비밀값은 GitLab CI 변수로** 둔다(설정 > CI/CD > 변수, masked). `tdd.config.json`은 커밋되므로 `PASSWORD`·`TOKEN`·`SECRET`·`API_KEY` 같은 이름의 변수에 값을 직접 적거나, 이름과 상관없이 주소 값에 `://사용자:비밀번호@`를 적으면(`services` 객체의 `variables`도) 생성기와 격리 검사가 WARN 을 낸다. `$CI_DB_PASSWORD`처럼 참조로 쓴다(주소 안에서도 `postgres://app:$CI_DB_PASSWORD@db/order`). `scriptBefore` 같은 명령 안의 비밀값은 검사하지 않는다.

## 스타일 커밋
- 접두어 `style:`(범위를 붙여 `style(OR1):`). **동작이 바뀌지 않는** 보기 변경만: CSS·스타일 파일, 클래스 이름, 여백·색·글꼴, 마크업의 장식 요소. 화면설계서 대조에서 나온 차이를 고칠 때 주로 쓴다.
- **동작이 바뀌면**(보이는 항목·문구·상태·순서가 바뀌어 테스트로 확인할 수 있는 것) 스타일이 아니다. test→feat 순환으로 한다.
- 순서: 그 기능의 `feat:` **뒤**에 둔다. `style:`도 구현 파일을 바꾸므로 격리 검사는 구현 커밋으로 센다. `test:`보다 앞에 오면 그 뒤의 `test:`가 "구현 이후 테스트"가 되어 WARN(기존 테스트 변경, 뒤에 구현이 없으면 Red 확인 생략)이 난다. `style:` 커밋은 테스트 파일을 바꾸지 않는다(바꾸면 FAIL).
- 담당: TDD 진행 표시가 있는 동안(구현 단계)은 implementer 에이전트가 `feat:` 다음 커밋으로 한다(메인 세션은 hook 이 막는다). 구현이 끝나 진행 표시를 지운 뒤(화면 대조 차이 고치기 등)에는 메인 세션이 해도 된다. 어느 쪽이든 고칠 차이는 결정이 있는 것만이다.

## 테스트 격리 검사
```bash
node tools/tdd/check-test-isolation.cjs origin/{{DEFAULT_BRANCH}}     # 작업 변경은 먼저 커밋
```
- `test:`가 아닌 커밋(`chore:` 스텁·`feat:`·`fix:`·`style:` 모두)이 테스트 파일을 바꾸면 **FAIL**. 구현으로 세는 것은 `chore:`가 아닌 커밋의 구현 파일 변경이다(Red 확인 순환을 나누는 기준).
- 구현 전 마지막 `test:` 커밋에서 새 테스트가 **실패해야**(Red) 통과. 처음부터 통과하면 FAIL.
- 구현 커밋이 없는 MR(테스트 정리·기존 기능 테스트 보강)은 Red 확인을 생략한다.
- 구현 이후의 `test:` 커밋은 WARN(리뷰어 확인).
- **사람 리뷰 게이트**: `test:` 커밋 직후(구현 전)에는 `--red-only`로 새 테스트가 Red 인지 먼저 본다(HEAD 가 `test:` 커밋이어야 한다. 마지막 구현 이후의 `test:` 커밋들만 본다). 구현 뒤에는 옵션 없이(또는 `--green`) 돌린다.

### 외부 의존(DB 등) 테스트
- 러너 요약의 건너뜀(skipped)은 실패·통과와 따로 센다. 새 테스트가 **모두 건너뛰어졌으면**(DB 없는 CI 프로필·조건부 실행) Red 도 "구현 전에도 통과"도 아니라 **WARN**(건너뛴 테스트 이름, 못 찾으면 파일)이다. 이때는 DB 가 있는 환경에서 로컬로 Red 를 확인해 그 결과를 MR 설명에 붙인다. 실패와 건너뜀이 섞이면 Red 로 보고 건너뜀 수를 INFO 로 알린다.
- 늘 빼야 하는 테스트(파일 단위)는 `redExclude`에 넣는다.
- DB 없이 돌 수 있는 별도 프로필·옵션이 있으면 `isolation`으로 격리 검사의 Red·`--green` 명령을 바꾼다(예: Maven `-P<프로필>`). 그 프로필에서 건너뛴 새 테스트는 위의 WARN 이 된다.
- 권장 순서: 1) CI 용 격리 검사 명령(`isolation`)과 건너뛰기로 외부 의존 테스트를 빼고, 건너뛴 새 테스트는 위의 WARN 대로 로컬 Red 결과를 붙인다. 2) 그래도 CI 격리 검사가 환경 오류(ERROR, 종료 2)로 멈추면 **최후 수단**으로 그 프로필에 `"ci": { "isolationAllowEnvError": true }`를 준다. 생성 CI 의 `test-isolation-<프로필>` 작업에 `allow_failure: { exit_codes: [2] }`가 들어가 종료 2 만 경고로 넘어간다(FAIL, 종료 1 은 그대로 막는다). 이때 CI 는 Red 를 확인하지 못하므로 DB 가 있는 환경에서 돌린 로컬 Red 결과를 MR 설명에 붙인다.
- MR 파이프라인의 `test-isolation-<프로필>` 작업에서 자동으로 돈다.

한계: 기존 테스트 파일에 테스트를 추가했다면 그 파일에서 하나라도 실패하면 Red 로 본다.

## 완료 기준
기능 완료 = 명세의 기능이 모두 동작 + 권한 규칙 확인 + 테스트 통과 + (화면이면) 화면 설계와 문구 일치.
