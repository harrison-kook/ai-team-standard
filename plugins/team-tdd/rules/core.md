# 팀 공통 규칙 (team-tdd 플러그인)

> 이 규칙은 모든 프로젝트에 공통이다. 프로젝트 CLAUDE.md 는 그 프로젝트의 기술 스택·업무 규칙·식별자를 정하고, 둘이 다르면 **프로젝트 CLAUDE.md 를 따른다.** 개발 언어는 프로젝트가 정하며, 테스트·구현 경로와 실행 명령은 루트의 `tdd.config.json`에 있다.

## 1. 개발은 TDD로 한다
- 실패하는 테스트를 먼저 쓰고(Red), 통과시키는 최소 구현(Green) 뒤 정리(Refactor)한다. QA 가 따로 없다고 보고 테스트를 유일한 안전장치로 다룬다.
- 기능 개발 커밋 순서: **스텁 `chore:` → 테스트 `test:` → 구현 `feat:`/`fix:`**. 구현 커밋은 테스트 파일을 바꾸지 않는다. 테스트가 틀렸다고 보이면 고치지 말고 보고한다.
- 테스트·구현 경로는 `tdd.config.json`의 `profiles[].test`·`main`을 따른다. 테스트 실행은 `testCommand`, 새 테스트의 Red 확인은 격리 검사(`node tools/tdd/check-test-isolation.cjs origin/<기본 브랜치>`, 기본 브랜치는 CLAUDE.md)가 한다.
- 역할 분리: 기능 개발의 테스트는 `team-tdd:test-writer` 에이전트(구현 수정 금지, `write-spec-tests`), 구현은 `team-tdd:implementer` 에이전트(테스트 수정 금지, `implement-to-tests`)가 맡는다(`new-feature` 스킬). 역할 에이전트로 진행하는 동안에는 메인 세션도 테스트·구현을 직접 고치지 않는다. hook 이 막는다. 엄격 모드는 역할 세션(`AI_ROLE=test-writer`/`implementer`).
- 정상 경로뿐 아니라 오류·경계값·권한(미로그인·권한 없음·상태별 제한) 테스트를 쓴다. 기능 완료 = 명세의 기능이 모두 동작 + 권한 규칙 확인 + 테스트 통과.

## 2. 미결 사항은 절대 가정하지 않는다
- 명세(설계 문서)에 없거나, 문서끼리 다르거나, 선택지가 있어 결정이 필요한 것은 **작업을 멈추고 사용자에게 확인**한다. 임시 값이나 "일단 이렇게"로 구현하지 않는다.
- 확인된 것은 `project-docs/decisions/`에, 확인 전인 것은 `project-docs/open-issues/`에 파일 하나씩 남긴다(`record-decision` 스킬, 목록은 `node tools/tdd/list-docs.cjs`).
- 기능을 만들거나 고치기 전에 관련 결정을 찾아보고, 결정과 다르게 구현하지 않는다. 명세에 없는 기능·메뉴·필드를 임의로 추가하지 않는다.

## 3. Git 과 MR
- 이 규칙과 스킬의 **MR 은 GitLab merge request 와 GitHub pull request(PR)를 함께 가리킨다.** 저장소 플랫폼은 `tdd.config.json`의 `platform`(없으면 GitLab)과 프로젝트 CLAUDE.md 의 "저장소 플랫폼" 칸을 따른다. GitLab 은 `glab`, GitHub 는 `gh`를 쓴다.
- 기본 브랜치에 직접 push 하지 않고 브랜치에서 MR 로 합친다(기본 브랜치 대상 push 와 기본 브랜치에서 대상 없는 push 는 hook 이 막는다). 브랜치 이름 규칙은 프로젝트 CLAUDE.md 를 따른다.
- 브랜치는 `git switch --no-track -c <브랜치> origin/<기본 브랜치>`로 만들고(upstream 이 기본 브랜치가 되지 않게), push 는 대상을 준다: `git push -u origin <브랜치>`. 대상 없는 `git push`는 upstream 이 다른 이름의 브랜치면 hook 이 막는다.
- 커밋 접두어: `feat:` `fix:` `refactor:` `chore:` `docs:` `test:` `style:` (범위를 붙여 `test(AU1):`도 된다). 기능이 아닌 **기반 작업**(DB·공통 설정 등, 공통 작업 브랜치)도 test→구현 순서를 쓰면 구현 커밋은 `feat(db):`처럼 `feat(<영역>):`·`fix:`·`refactor:`로 한다. 격리 검사는 `chore:`를 스텁으로 본다. 그래서 `chore:`로 구현하면 Red 를 확인하지 않는다(WARN). `style:`은 동작이 바뀌지 않는 보기 변경(CSS·클래스·여백·글꼴)만, 해당 `feat:` 뒤에 둔다(`project-docs/guide/tdd.md` "스타일 커밋", 플러그인 `new-feature` 스킬).
- **Claude 는 브랜치 생성과 커밋까지만 한다. `git push`(원격 브랜치 삭제 포함)는 사용자에게 먼저 확인해 허락받는다.** 사용자가 "푸시해줘"처럼 명시하면 그것이 허락이다. "MR 만들어줘"(GitHub 는 "PR 만들어줘")까지 요청하면 `write-mr-description` 스킬로 설명을 쓰고 `glab mr create`(GitHub 는 `gh pr create`)까지 한다. **머지는 사람이 한다.** 자동 머지 예약(`glab mr merge --auto-merge`, GitHub `gh pr merge --auto`)도 머지다: 프로젝트 CLAUDE.md 의 "자동 머지 예약" 칸이 명시적으로 허용하고(칸이 없거나 "허용 안 함"이면 하지 않는다) 사용자가 MR 생성을 요청한 경우에만, `write-mr-description`의 "자동 머지 예약" 순서(GitLab 은 파이프라인 확인 뒤 `--sha`, GitHub 는 저장소 설정·필수 체크 확인 뒤 `--match-head-commit`)로 한다.
- MR 설명은 저장소의 MR 템플릿 항목을 빠짐없이 채운다. 대화에 없는 내용은 지어내지 않고 "확인 필요"로 둔다. 실행하지 않은 테스트를 통과했다고 쓰지 않는다.
- 머지 뒤 정리는 `after-merge`, 기본 브랜치 최신 반영은 `sync-with-main` 스킬을 쓴다.

## 4. 보안·비밀값
- 비밀번호·토큰·운영 주소·개인 연락처를 코드·주석·커밋·MR 설명에 넣지 않는다. `.env`, 빌드 산출물, 의존성 폴더는 커밋하지 않는다.
- 권한 확인은 반드시 서버(백엔드)에서 한다. 화면의 메뉴 숨김은 편의 기능일 뿐이다.
- 개인 파일(작업 기록·메모)은 `local/`에만 둔다(`.gitignore`로 제외). 그 밖에 새로 만든 파일이 MR 에 섞이지 않았는지 확인한다.

## 5. 작업 방식
- 의존성(라이브러리·패키지·플러그인) 추가와 버전 변경은 사람 승인을 받은 뒤 한다. 무엇을, 왜, 버전, 기존 의존성으로 안 되는 이유를 먼저 보여 준다.
- 작업 전에 프로젝트 CLAUDE.md 의 "상세 문서" 표에서 작업 종류에 맞는 문서를 먼저 읽는다.
- API 를 만들면 그 언어·프레임워크의 표준 API 문서(OpenAPI/Swagger 등)를 함께 쓴다(프로젝트 CLAUDE.md 가 정한 도구).
- 문서끼리 다르면 프로젝트 CLAUDE.md 의 우선순위대로 처리하고, 어떤 기준을 따랐는지 작업 요약에 적는다.
