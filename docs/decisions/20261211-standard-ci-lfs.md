---
title: 생성 CI 는 최상위 variables 에 GIT_LFS_SKIP_SMUDGE "1" 을 넣는다
date: 2026-12-11
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

오너가 승인한 긴급 수정(2026-12-11). 파일럿 프로젝트에서 git-lfs 가 없는 언어 이미지의 격리 검사 작업이 LFS 파일(포인터)을 변경으로 오판해 실패했고, 프로젝트는 최상위 `variables`에 `GIT_LFS_SKIP_SMUDGE: "1"`을 넣어 해결했다.

1. `gen-gitlab-ci`가 만드는 `.gitlab-ci.yml`의 최상위 `variables`에 `GIT_LFS_SKIP_SMUDGE: "1"`을 기본으로 넣는다. LFS 를 쓰지 않으면 영향이 없다. 생성 화면과 init-project 모두 이 생성기를 쓴다.

내가 정한 값(다르게 정하면 바꾼다):

- `tdd.config.json`에 `ci.variables`(객체)를 두면 최상위 `variables`에 합친다. 같은 키는 프로젝트 값이 우선한다(CI 에서 LFS 원본이 필요한 프로젝트는 `"0"`). 작업별 `variables`(프리셋의 캐시 경로, 격리 검사의 `GIT_DEPTH`)는 그대로다. 객체가 아니거나 키가 변수명 형식(`[A-Za-z_][A-Za-z0-9_]*`)이 아니거나 값이 문자열·숫자·참거짓이 아니면 CI 생성이 오류로 멈춘다.
- 최상위 블록은 `workflow` 다음, `stages` 앞에 둔다.

## 이유

생성 CI 의 작업 이미지(언어 공식 이미지)는 대부분 git-lfs 가 없다. 테스트·빌드는 LFS 원본(설계 문서 등)을 쓰지 않으므로 받지 않는 편이 빠르고 오판이 없다.

## 영향

- 이미 만든 저장소: `.gitlab-ci.yml` 최상위에 `variables:\n  GIT_LFS_SKIP_SMUDGE: "1"`을 넣거나, init-project 갱신 모드에서 CI 를 다시 만든다.
- 플러그인 버전 0.5.1.

## 관련

`20261208-standard-ci-build-runs-tests`, `20261211-standard-plugin-loading`
