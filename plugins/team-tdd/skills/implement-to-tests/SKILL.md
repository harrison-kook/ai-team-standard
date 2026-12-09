---
name: implement-to-tests
description: test: 커밋의 테스트를 통과시키는 구현만 하는 implementer 역할용 스킬. team-tdd:implementer 에이전트가 미리 불러오고, AI_ROLE=implementer 세션(엄격 모드)에서 "테스트 통과하게 구현해줘" 같은 요청에 호출한다.
---

# 테스트를 통과시키는 구현 (implementer 역할)

이 역할은 **구현만** 한다. `team-tdd:implementer` 에이전트나 `AI_ROLE=implementer` 세션이다. 테스트 파일(`tdd.config.json`의 `test`)은 읽고 실행만 하며 수정할 수 없다(hook 이 막는다).

1. `test:` 커밋의 테스트를 읽고, 실행해 실패하는 것을 먼저 확인한다.
2. 테스트를 통과시키는 **최소한의** 코드를 쓴다. 스텁의 "구현 전" 예외를 채운다. 프로젝트의 계층·코딩 규칙(CLAUDE.md, `.claude/rules/`)과 API 문서 규칙을 따르고, 권한 확인은 서버에서 한다.
3. 통과하면 정리하고 바뀐 프로필의 `buildCommand`로 확인한 뒤 `feat:`/`fix:`로 커밋한다. 이 커밋은 테스트 파일을 바꾸지 않는다.
4. **테스트가 틀렸다고 판단되면 고치지 않는다.** 어떤 테스트가 왜 명세와 다른지 보고하고 멈춘다 → 사람이 명세 확인 → test-writer 역할이 다시 쓴다.
5. 셸 명령으로 테스트 파일을 고치는 우회를 하지 않는다. 격리 검사가 잡는다.
