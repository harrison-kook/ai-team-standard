---
name: new-feature
description: 기능(화면·API·배치 등) 하나를 TDD 순서로 시작한다. 식별자·명세·관련 결정 확인 → 미결 질문 → 브랜치 → 스텁(chore:) → 테스트(test:) → 구현(feat:) → 점검. "새 기능 만들어줘", "OR1 작업 시작", "화면 만들어줘", "API 추가해줘" 같은 요청에 호출한다.
---

# 새 기능 시작 (TDD)

순서를 지킨다. 명세에 없거나 불명확한 것은 **가정하지 말고 멈춰 묻는다**(`record-decision`으로 기록).

1. **식별자·명세 확인** — CLAUDE.md 의 기준 문서와 식별자 규칙으로 기능ID·화면ID·경로를 찾는다. 관련 결정: `node tools/tdd/list-docs.cjs --all --id <ID>`, 영역이면 `--area <영역>`. 영역 규칙 파일(`.claude/rules/`)이 있으면 읽는다.
2. **미결 확인** — 명세끼리 다르거나 빠진 것을 정리해 사용자에게 묻는다. 답은 결정 파일로, 답이 없으면 미결 파일로 남기고 그 부분은 구현하지 않는다.
3. **브랜치** — 기본 브랜치에서 최신을 받고 CLAUDE.md 규칙대로 브랜치를 만든다.
4. **스텁** `chore:` — 시그니처만(함수·메서드·DTO·인터페이스·오류 코드). 본문은 "구현 전" 예외를 던진다. 테스트가 컴파일·import 될 만큼만. 사람이 시그니처가 명세의 입력·출력과 맞는지 확인한다.
5. **테스트** `test:` — 사용자에게 방식을 묻는다:
   - 역할 세션(권장, 고위험 영역 필수): 새 터미널에서 `AI_ROLE=test-writer`로 `write-spec-tests` 스킬. 요청 예시는 `project-docs/guide/dev-workflow.md`.
   - 같은 세션에서 진행: `write-spec-tests` 스킬의 규칙을 그대로 지키고, 새 테스트가 실패하는 것을 실행해 확인한 뒤 커밋한다.
   어느 쪽이든 사람이 테스트를 리뷰한 뒤 구현으로 넘어간다.
6. **구현** `feat:` — 역할 세션이면 `AI_ROLE=implementer`로 `implement-to-tests`. 같은 세션이면 그 스킬 규칙대로, **테스트 파일을 고치지 않고** 통과시킨다.
7. **점검** — `review-mr` 스킬, `node tools/tdd/check-test-isolation.cjs origin/<기본 브랜치>`(작업 변경은 먼저 커밋). 새 화면·API 면 CLAUDE.md 가 정한 문서(화면 목록·API 문서)도 고친다.
8. 사용자가 요청하면 `write-mr-description`으로 MR. push 는 허락 후.
