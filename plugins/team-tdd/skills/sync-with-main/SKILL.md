---
name: sync-with-main
description: 작업 브랜치가 기본 브랜치보다 뒤처졌을 때(GitLab "N commits behind", GitHub "This branch is out-of-date", 충돌) 기본 브랜치를 합쳐 최신으로 맞춘다. "main 최신 반영해줘", "충돌 해결해줘", "commits behind" 같은 요청에 호출한다.
---

# 기본 브랜치 최신 반영

1. 커밋하지 않은 변경이 없는지 `git status`로 확인하고 `git fetch origin`.
2. 미리 충돌 확인: `git merge-tree --write-tree HEAD origin/<기본 브랜치>`. 충돌 파일이 있으면 목록을 알린다.
3. `git merge origin/<기본 브랜치>`(rebase·force push 는 하지 않는다 — 이미 push 한 이력을 바꾸지 않는다).
4. 충돌은 **양쪽 변경을 모두 살리는 쪽**으로 푼다.
   - `CLAUDE.md`·규칙 문서: 팀원 내용을 버리지 않는다.
   - 결정·미결은 파일 하나씩이라 보통 충돌하지 않는다.
   - 번호가 붙는 파일(DB 스크립트 등)이 겹치면 내 파일을 다음 번호로 바꾸고 참조를 맞춘다.
   - 마이그레이션 버전(Flyway 등): 합친 뒤 내 마이그레이션 버전이 기본 브랜치의 최신 버전보다 큰지 확인한다. 작거나 같으면 지금 시각(분 단위)으로 이름을 바꾸고 빌드 산출물을 정리한다(`project-docs/guide/tdd.md` "병렬 라인 DB 규칙").
   - `tools/tdd/`가 충돌하면 기본 브랜치 쪽을 받고 `/team-tdd:init-project` 갱신 모드로 맞춘다.
5. 합친 뒤 바뀐 프로필의 `testCommand`를 다시 돌린다. 기본 브랜치에서 이미 실패하던 테스트는 내 변경과 구분해 보고한다.
6. 병합 커밋까지만. push 는 허락 후.
