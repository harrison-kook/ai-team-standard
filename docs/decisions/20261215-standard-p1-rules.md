---
title: v0.7.0 규칙 보강 — 브랜치 이름, 화면 체크리스트·접근성, within 조회, 스타일 커밋, 의존성 승인, 진행 중 스텁 수정·가드 범위·재리뷰, 자동 머지 예약·스크린샷 첨부
date: 2026-12-15
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

오너가 정한 표준 백로그 P1(v0.7.0, 2026-12-15) 4~8·10·11번. 근거는 파일럿 피드백.

4. **브랜치 이름**(생성기 CLAUDE.md·결정, `new-feature` 3단계, `init-project` 4번): 2레벨-3레벨 규칙에서 기능 하나가 같은 2레벨 아래 3레벨 여러 개를 덮으면 2레벨 ID 브랜치(`feature/AN1-<계정>-261208`). 기능ID 의 점(.)은 브랜치에서 하이픈(-)으로(`AN1.1` → `feature/AN1-1-<계정>-261208`), 커밋·MR 제목에는 원래 기능ID. 기능ID 가 없는 공통 작업은 `feature/common-<짧은 영문>-<계정>-<YYMMDD>`.
5. **화면 기능 미결 체크리스트**(검색 대상·정렬·페이징·코드값·권한·노출)를 `new-feature` 2단계에서 대조한다. **웹 접근성 점검**(본문 바로가기, hash 라우팅 앱에서 앵커 링크 기본 동작이 화면을 바꾸는 문제와 `preventDefault`+`focus()`, 색 대비 본문 4.5:1·큰 글자·UI 요소 3:1)을 `new-feature` 7단계와 `review-mr` 12번, `compare-screens`에서 본다.
6. `write-spec-tests`: 화면 테스트는 `within(영역)` 안에서 찾는다(공통 레이아웃과 같은 이름 충돌). 미결은 `project-docs/open-issues/`에서 찾고(`list-docs.cjs --open`), 쓰지 않은 동작은 그 폴더에 미결 초안을 남긴다. decisions/ 에는 쓰지 않는다.
7. **스타일 커밋** `style:`: 동작이 바뀌지 않는 보기 변경만, 그 기능의 `feat:` 뒤. 담당은 진행 표시가 있는 동안 implementer, 지운 뒤 메인 세션. 격리 검사는 `style:`을 구현 커밋으로 센다(테스트 파일을 바꾸면 FAIL, `test:`보다 앞이면 뒤 `test:`가 구현 이후 테스트가 되어 WARN). 검사 코드는 바꾸지 않고 테스트로 고정했다.
8. **의존성 추가·버전 변경은 사람 승인**: 공통 규칙 5장, implementer 에이전트·`implement-to-tests`(멈춰 보고, 보고 6번), `write-spec-tests`(테스트 라이브러리), `new-feature` 멈춤 지점.
10. `new-feature`에 **진행 중 스텁 수정**(사용자 승인 → `tdd-flow end` → 스텁 `chore:` → `tdd-flow start` → test-writer 재호출), **가드 범위**(hook·격리 검사는 `main`·`test` glob 만 본다. 빌드 파일·루트 설정은 막지 않으므로 규칙으로 지키고, 막아야 하면 `main`에 더한다), **보강 테스트 재리뷰**(사람 리뷰 뒤 생긴 `test:`는 `git diff <리뷰한 커밋>..HEAD -- <테스트 경로>` 요약으로 다시 리뷰, 기대값 변경·삭제는 반드시 멈춤).
11. 공통 규칙 3장: 자동 머지 예약도 머지다 — 프로젝트 CLAUDE.md 가 명시적으로 허용하고 사용자가 MR 생성을 요청한 경우만. `write-mr-description` "자동 머지 예약": `glab mr view <번호> -F json`의 `head_pipeline`이 HEAD sha 로 생긴 뒤 `glab mr merge <번호> --auto-merge --sha <HEAD> --yes`, 실패하면 다시 push 하지 않고 알린다. "스크린샷 첨부": `glab api -F`는 multipart 가 아니라 uploads API 가 400 → curl 멀티파트(`--form "file=@<경로>"`), 토큰은 `GITLAB_TOKEN` 또는 `glab config get token`에서 읽어 `PRIVATE-TOKEN` 헤더로, 응답 `markdown`을 설명 "화면 확인"에 붙이고 `glab mr update`.

내가 정한 값(다르게 정하면 바꾼다):

- 공통 작업 브랜치 접두어는 `common`(기능ID 와 섞이지 않는 소문자 단어). 문서·설정만은 기존대로 `docs/`·`chore/`.
- 스타일 커밋을 격리 검사에서 특별 취급(스텁처럼 구현으로 세지 않기)하지 않았다. CSS·마크업 변경이 테스트 결과를 바꿀 수 있어 구현으로 세는 편이 안전하다.
- 빌드 파일을 hook 으로 막지 않았다. 프로젝트마다 이름이 달라 기본값으로 막으면 오탐이 많고, 필요한 프로젝트는 `main`에 더하면 된다.
- 재리뷰는 "사람이 지시한 그대로 더함"이어도 멈춤 지점으로 둔다(판단은 사람).

## 이유

파일럿에서 규칙이 없어 에이전트가 임의로 정했거나(브랜치·스타일·의존성), 테스트가 공통 레이아웃과 충돌했거나, 표준 절차로는 실제로 안 되는 것(glab 업로드 400, 파이프라인 생성 전 예약)이 드러났다.

## 영향

- 플러그인 업데이트(0.7.0)만으로 적용: 스킬·에이전트·공통 규칙 문구.
- 이미 만든 저장소는 프로젝트 파일을 직접 바꿔야 적용되는 것: CLAUDE.md 의 브랜치 이름 줄(2레벨 ID·점↔하이픈·common), `project-docs/guide/tdd.md`의 "스타일 커밋" 절(init-project 갱신 모드로 템플릿을 옮기거나 직접).

## 관련

`20261215-standard-review-gate-default-push`, `20261215-standard-screen-compare-db-script`
