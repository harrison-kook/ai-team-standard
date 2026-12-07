---
name: write-spec-tests
description: 명세(기능 정의·화면 설계·결정)와 스텁 시그니처만 보고 구현 전에 실패하는 테스트를 쓰는 test-writer 세션용 스킬. AI_ROLE=test-writer 세션에서 "테스트 먼저 써줘", "명세 테스트 작성" 같은 요청에 호출한다.
---

# 명세 테스트 작성 (AI_ROLE=test-writer)

이 세션은 **테스트만** 쓴다. 구현 파일(`tdd.config.json`의 `main`)은 수정할 수 없다(hook 이 막는다). 문서에 없거나 불명확한 것은 가정하지 말고 멈춰 묻는다.

## 읽는 것
- 명세: CLAUDE.md 의 기준 문서, 관련 결정(`node tools/tdd/list-docs.cjs --all --id <ID>`), 영역 규칙(`.claude/rules/`)
- **스텁 커밋**(`chore:`)의 시그니처
- 구현 본문은 읽지 않는다. 스텁이 부족하면 고치지 말고 보고한다.

## 쓰는 것
- 프로젝트의 테스트 관례를 먼저 본다: 같은 계층의 기존 테스트, 공통 테스트 지원 코드(부모 클래스·fixture·fake), CLAUDE.md·`.claude/rules/`의 테스트 규칙. 관례가 있으면 그대로 따른다.
- 결과 상태를 검증한다(가능하면 mock 호출 검증보다 fake·실제 상태).
- 필수 케이스: 정상, 오류(오류 코드·메시지), 경계값, **권한**(미로그인·권한 없음·상태별 제한).
- API 는 계약(상태 코드·응답 필드·오류 형식)을, 화면은 사용자 관점(역할·레이블·키보드 접근성)을 확인한다.
- 테스트 경로는 `tdd.config.json`의 `test` glob 안에 둔다. fake·지원 코드도 테스트 경로에 두며 이 세션이 소유한다.

## 끝낼 때
1. 새 테스트만 실행해 **실패하는 것**을 확인한다(프로필의 `red` 명령 형식, 예: `./gradlew test --tests X`, `python -m pytest tests/test_x.py`, `npx vitest run src/X.test.tsx`). 컴파일·import 오류면 스텁이 부족한 것이므로 보고한다.
2. 테스트가 명세를 확인하는지(구현을 짐작해 쓰지 않았는지) 점검하고 `test:`로 커밋한다. 구현은 하지 않는다.
3. 사람이 리뷰한 뒤 구현 세션(`implement-to-tests`)으로 넘긴다.
