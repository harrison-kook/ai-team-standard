---
name: write-spec-tests
description: 명세(기능 정의·화면 설계·결정)와 스텁 시그니처만 보고 구현 전에 실패하는 테스트를 쓰는 test-writer 역할용 스킬. team-tdd:test-writer 에이전트가 미리 불러오고, AI_ROLE=test-writer 세션(엄격 모드)에서 "테스트 먼저 써줘", "명세 테스트 작성" 같은 요청에 호출한다.
---

# 명세 테스트 작성 (test-writer 역할)

이 역할은 **테스트만** 쓴다. `team-tdd:test-writer` 에이전트나 `AI_ROLE=test-writer` 세션이다. 구현 파일(`tdd.config.json`의 `main`)은 수정할 수 없다(hook 이 막는다). 문서에 없거나 불명확한 것은 가정하지 말고 멈춰 묻는다. 에이전트로 실행 중이면 사용자에게 직접 물을 수 없으니, 그 부분은 쓰지 말고 끝낼 때 보고에 질문으로 남긴다.

## 읽는 것
- 명세: CLAUDE.md 의 기준 문서, 관련 결정(`node tools/tdd/list-docs.cjs --all --id <ID>`), 영역 규칙(`.claude/rules/`)
- 미결: `node tools/tdd/list-docs.cjs --open`(`project-docs/open-issues/`). 미결은 decisions/ 가 아니라 open-issues/ 에 있다. 미결인 동작은 테스트로 정하지 않는다.
- **스텁 커밋**(`chore:`)의 시그니처
- 구현 본문은 읽지 않는다. 스텁이 부족하면 고치지 말고 보고한다.

## 쓰는 것
- 프로젝트의 테스트 관례를 먼저 본다: 같은 계층의 기존 테스트, 공통 테스트 지원 코드(부모 클래스·fixture·fake), CLAUDE.md·`.claude/rules/`의 테스트 규칙. 관례가 있으면 그대로 따른다.
- 결과 상태를 검증한다(가능하면 mock 호출 검증보다 fake·실제 상태).
- 필수 케이스: 정상, 오류(오류 코드·메시지), 경계값, **권한**(미로그인·권한 없음·상태별 제한).
- API 는 계약(상태 코드·응답 필드·오류 형식)을, 화면은 사용자 관점(역할·레이블·키보드 접근성)을 확인한다.
- 화면 테스트는 기능 영역 **안에서** 찾는다: `within(screen.getByRole('main'))`, `within(screen.getByRole('region', { name: '검색 조건' }))`처럼 영역을 먼저 잡고 그 안에서 `getByRole`·`getByLabelText`로 찾는다. 공통 레이아웃(머리글·메뉴·바닥글)에도 같은 이름의 버튼·링크가 있어 전역 `screen.getByRole`은 여러 개가 걸리거나, 레이아웃이 바뀌면 깨진다. 영역 이름이 명세에 없으면 질문으로 남긴다.
- 명세에 없거나 불명확해 쓰지 않은 동작은 미결 초안을 `project-docs/open-issues/<YYYYMMDD>-<영역>-<주제>.md`(`_template.md` 형식, `status: 미결`)로 남기고 보고에 경로를 적는다(decisions/ 에 쓰지 않는다 — 결정은 사람이 확인한 뒤 남긴다).
- 테스트용 라이브러리를 새로 추가하거나 버전을 바꿔야 하면 추가하지 말고 보고한다(의존성 추가는 사람 승인).
- 테스트 경로는 `tdd.config.json`의 `test` glob 안에 둔다. fake·지원 코드도 테스트 경로에 두며 이 세션이 소유한다.

## 끝낼 때
1. 새 테스트만 실행해 **실패하는 것**을 확인한다(프로필의 `red` 명령 형식, 예: `./gradlew test --tests X`, `python -m pytest tests/test_x.py`, `npx vitest run src/X.test.tsx`). 컴파일·import 오류면 스텁이 부족한 것이므로 보고한다.
2. 테스트가 명세를 확인하는지(구현을 짐작해 쓰지 않았는지) 점검하고 `test:`로 커밋한다. 구현은 하지 않는다.
3. 사람이 리뷰한 뒤 구현 역할(`team-tdd:implementer` 에이전트 또는 `implement-to-tests` 세션)로 넘긴다. 에이전트로 실행 중이면 여기서 끝내고 보고한다.
