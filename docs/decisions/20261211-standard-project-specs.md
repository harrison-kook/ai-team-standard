---
title: 기준 문서 원본은 생성 저장소의 project-docs/specs/ 에 커밋한다 — 생성 화면 안내 개선
date: 2026-12-11
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

사용자가 정한 것(2026-12-11, 파일럿 프로젝트를 생성 화면으로 만들며 겪은 문제):

1. 기준 문서(기능구성도 등)의 **원본 파일은 생성된 저장소의 `project-docs/specs/`에 커밋**한다. 생성기가 `project-docs/specs/README.md`(무엇을 넣는지 설명하는 한 장)를 만들고, 생성되는 `CLAUDE.md`의 "기준 문서와 우선순위"에 파일 위치(`project-docs/specs/`)를 적는다.
2. 생성 화면의 기준 문서 입력 영역에 "이름만 입력합니다. 원본 파일은 생성 후 `project-docs/specs/`에 커밋하세요"를 보인다(화면은 파일을 받지 않는다).
3. '프로젝트 만들기' 버튼이 비활성일 때 버튼 바로 아래에 남은 오류 수와 첫 항목을 보이고, 오류가 없으면 안내를 숨긴다.

내가 정한 값(다르게 정하면 바꾼다):

- **init-project 도 같은 구조로 맞춘다.** 두 경로가 같은 템플릿(`templates/CLAUDE.md`, `templates/project-docs/`)을 쓰므로, CLAUDE.md 템플릿에 위치 문구를 넣으면 init-project 로 만든 저장소에도 그 문구가 들어간다. 폴더 설명(`specs/README.md`)이 없으면 문구가 없는 폴더를 가리키게 되어, init-project 스킬의 6단계 표에도 `project-docs/specs/README.md`를 추가했다. 기준 문서를 어디에 두는지는 생성 방법과 무관한 프로젝트 표준이기도 하다.
- 위치 문구는 생성기 코드가 아니라 `templates/CLAUDE.md`에 둔다(`{{DOC_PRIORITY}}` 아래 한 줄). 우선순위 목록(`{{DOC_PRIORITY}}`)의 형식은 바꾸지 않는다.
- `specs/README.md`는 입력한 문서 이름을 채우지 않는 고정 템플릿이다(init-project 와 같은 파일). 목록은 CLAUDE.md 한 곳에만 둔다.
- 결정사항(`project-docs/decisions/`)은 specs 에 넣지 않는다. 문서와 다르게 정한 것은 원본을 고치지 않고 결정으로 남긴다.
- 버튼 안내 문구는 `scripts/new-project/ui-logic.cjs`의 `blockedReason()`이 만든다. 서버가 이 파일을 `ui.html`의 자리표시 주석 자리에 그대로 넣는다(CSP 가 인라인 스크립트만 허용하고 외부 스크립트를 쓰지 않기 위해). 그래서 화면과 테스트가 같은 코드를 쓴다. 안내의 "확인할 것 보기"를 누르면 오른쪽 "확인할 것" 패널의 첫 항목으로 스크롤하고 잠시 강조한다.

## 이유

파일럿에서 버튼이 왜 안 눌리는지 오른쪽 패널을 보기 전에는 알 수 없었고, 기준 문서 칸에 파일을 올리는 줄 알았다. 원본 문서가 저장소에 없으면 팀원과 Claude 가 서로 다른 판을 읽는다.

## 영향

- 생성 결과와 init-project 결과에 `project-docs/specs/README.md`가 생기고, CLAUDE.md 기준 문서 부분에 위치 문구가 들어간다. 생성 README 의 "시작하기"에도 링크를 넣었다.
- 이미 만든 저장소는 바뀌지 않는다. 필요하면 init-project 갱신 모드의 "템플릿 문서 중 없는 것 추가"로 `specs/README.md`를 받고 CLAUDE.md 에 위치 한 줄을 손으로 넣는다.
- 확인: `npm test` 125개 통과(새 테스트 6개). 플러그인 버전 0.5.0.

## 관련

`20261208-new-project-ui`
