---
title: new-feature 멈춤 지점에서는 질문하고 턴을 끝낸다(재개 절차), guard-push 가 기본 브랜치 대상 push 를 막는다
date: 2026-12-15
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

오너가 정한 표준 백로그 P1(v0.7.0, 2026-12-15) 1·2번.

현상 1: 작업 에이전트가 사람 테스트 리뷰 게이트에서 기다리지 않고 기본안으로 구현을 진행했다. 스텁 시그니처 확인이 멈춤 지점인지 불명확했고, 답 대기 중 세션이 끝나면 재개 흐름이 없었다.
현상 2: guard-push 는 upstream 불일치만 막아 `git push origin main`, 기본 브랜치에서의 `git push`는 통과했다.

1. `new-feature`에 **멈춤 지점** 표를 둔다: 미결 질문(2), 스텁 시그니처 확인(4), 테스트 리뷰(5-4), 테스트가 명세와 다르다는 보고(6-2), 정하지 않은 동작(6-3), 실제 실행 확인 결과(7), push·MR(8). 이 지점에서는 기본안으로 진행하지 않고(“일단 기본값으로”도 진행이다) 질문을 보여 준 뒤 턴을 끝낸다. 지휘자 아래 작업 세션은 지휘자에게 질문을 보내고 턴을 끝낸다.
2. `new-feature`에 **재개** 절차: `git branch --show-current` → `git status` → `git log --oneline origin/<기본 브랜치>..HEAD`(마지막 접두어로 단계 판단) → `tdd-flow status` → `list-docs.cjs --open`·`--id`. 찾은 단계와 근거를 요약하고 대기 중이던 질문을 다시 묻는다. `dev-workflow.md`에 "OR1-1 이어서 해줘" 예시.
3. guard-push 가 먼저 기본 브랜치 대상 push 를 막는다(종료 코드 2): 대상이 기본 브랜치인 refspec(`main`, `+main`, `HEAD:main`, `x:main`, `refs/heads/main`), 삭제(`:main`, `--delete main`), 현재 브랜치가 기본 브랜치일 때 대상 없는 push·`HEAD` push. 안내는 작업 브랜치 생성 → `git push -u origin <브랜치>` → MR.
4. 기본 브랜치 이름: `tdd.config.json`의 `defaultBranch`(선택 필드) → CLAUDE.md 의 "기본 브랜치: \`이름\`" 줄(생성기·init-project 가 쓰는 기존 줄) → 둘 다 없으면 `main`·`master` 둘 다.
5. (QA 반영) 기본 브랜치가 로컬에 있으면 `--all`·`--branches`·`--mirror` push 도 막는다(로컬 브랜치를 모두 보내 기본 브랜치도 간다). 안내는 `git push -u origin <브랜치>`처럼 브랜치를 지정한 push. 로컬에 기본 브랜치가 없으면 통과, `--tags`는 통과. 대상 토큰 앞뒤의 따옴표(`"main"`, `'main'`)는 벗겨 판정한다.
   QA 재리뷰 반영: `--mirror`는 로컬 기본 브랜치 유무와 관계없이 **늘 막는다**. 로컬에 없는 브랜치를 원격에서 지우므로 로컬에 기본 브랜치가 없으면 원격 기본 브랜치가 삭제될 수 있다. 안내는 원격 브랜치를 덮어쓰거나 지울 수 있다는 문장과 브랜치를 지정한 push. `--all`·`--branches`는 위 규칙(로컬에 기본 브랜치가 있을 때만)을 유지한다.
6. 한계: `--prune`을 refspec 과 함께 쓰면(`git push --prune origin 'refs/heads/*:refs/heads/*'`) 로컬에 없는 원격 브랜치(기본 브랜치 포함)를 지울 수 있는데, 대상 refspec 에 기본 브랜치 이름이 직접 나오지 않아 막지 않는다. 와일드카드 refspec 을 펼쳐 판정하지 않는다.
7. 한계: `git -C <다른 폴더> push`는 그 폴더가 아니라 hook 입력의 cwd 저장소로 현재 브랜치·로컬 브랜치·기본 브랜치 이름을 본다(README hook 안내에도 적음).

내가 정한 값(다르게 정하면 바꾼다):

- 기본 브랜치에서 `git push origin feature/x`처럼 다른 대상을 준 push 는 막지 않는다(대상이 기본 브랜치가 아니다).
- `main:feature/x`(로컬 main 을 다른 이름으로)는 대상이 기본 브랜치가 아니라 막지 않는다. 태그(`v1.0`)·`--tags`는 막지 않는다.
- 이 저장소처럼 CLAUDE.md 에 기본 브랜치 줄이 없으면 main·master 둘 다 막는다.

## 이유

멈춤 지점이 단계 본문 곳곳에 흩어져 있으면 에이전트가 "합리적인 기본값"으로 넘어간다. 한곳에 표로 두고 "턴을 끝낸다"를 명시해야 사람 게이트가 지켜진다. 기본 브랜치 push 는 실수 한 번의 비용이 크고, 막아도 브랜치로 push 하면 바로 된다.

## 영향

- 플러그인 업데이트(0.7.0)만으로 적용: 스킬 문구, guard-push hook. 이미 만든 저장소의 `project-docs/guide/dev-workflow.md` 재개 예시는 템플릿에서 옮겨야 한다(init-project 갱신 모드, 선택).
- 이 표준 저장소의 auto-merge(`glab mr merge --auto-merge`)는 push 가 아니라 영향 없다.

## 관련

`20261215-standard-push-target-git-identity`
