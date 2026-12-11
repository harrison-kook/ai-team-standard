# ai-team-standard

팀 공통 AI 협업 TDD 개발 표준(Claude Code 플러그인 마켓플레이스). 구조와 사용법은 README.md.

## 이 저장소 작업 규칙
- 공통 규칙은 `plugins/team-tdd/rules/core.md`이다. 이 저장소에서도 그 규칙을 따른다(TDD, 가정 금지, push 는 허락 후, 머지는 사람).
- 예외(이 저장소만): 사용자가 MR 생성을 요청하면 `glab mr merge <번호> --auto-merge` 로 파이프라인 통과 시 자동 머지를 예약한다. 파이프라인이 실패하면 고치려고 다시 push 하지 않고 알린다. 근거: `docs/decisions/20261211-repo-auto-merge.md`.
- 스크립트는 Node 18+ 표준 모듈만 쓴다(외부 패키지 금지 — 팀원 PC·CI 이미지에 설치 없이 돈다). 테스트는 `tests/*.test.cjs`, 실행은 `npm test`.
- 커밋 순서: 스텁 `chore:` → 테스트 `test:` → 구현 `feat:`/`fix:`. 구현 커밋은 `tests/`를 바꾸지 않는다.
- 특정 회사·프로젝트·사내 주소를 플러그인·템플릿에 넣지 않는다(예시는 `order`·`OR1`처럼 중립적으로).
- 스킬·규칙·스크립트를 바꾸면 `plugins/team-tdd/.claude-plugin/plugin.json`의 `version`을 올리고, `claude plugin validate plugins/team-tdd`와 `claude plugin validate .`로 확인한다.
- 새 언어 프리셋은 `plugins/team-tdd/profiles/<이름>.json` + `tests/profiles.test.cjs`의 표본을 함께 추가한다.
- 결정은 `docs/decisions/YYYYMMDD-<영역>-<주제>.md`에 파일 하나씩 남긴다.
