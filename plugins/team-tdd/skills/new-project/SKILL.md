---
name: new-project
description: 새 프로젝트를 만드는 로컬 생성 화면(start.spring.io 처럼 항목을 고르면 만들어 주는 화면)을 띄운다. 프로젝트 이름·개요, 백엔드(Spring Boot Gradle, eGovFrame Maven, ASP.NET Core, FastAPI)·프런트 앱 여러 개(React, Vue, Angular, Flutter)·버전, DB, 기준 문서, 브랜치·식별자 규칙을 고르면 team-tdd 표준 파일과 언어별 최소 골격, git 첫 커밋까지 만든다. "새 프로젝트 만들어줘", "프로젝트 생성 화면", "init 화면 띄워줘" 같은 요청에 호출한다. 이미 있는 저장소에 표준만 입히는 것은 init-project 스킬이다.
---

# 새 프로젝트 생성 화면

1. 만들 위치(상위 폴더)를 사용자에게 묻는다. 답이 없으면 현재 폴더의 상위 폴더를 기본값으로 쓴다고 알린다.
2. 서버를 **백그라운드로** 띄운다(끝날 때까지 기다리지 않는다).
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/new-project/server.cjs" --parent "<상위 폴더>"
   ```
   콘솔에 `새 프로젝트 생성 화면: http://127.0.0.1:<포트>/?token=<토큰>` 이 찍히고 브라우저가 열린다. 브라우저가 안 열리면 그 주소를 사용자에게 알려 준다. 주소의 토큰은 이 실행에서만 쓰는 값이므로 파일·커밋에 남기지 않는다.
3. 사용자가 화면에서 값을 고르고 "프로젝트 만들기"를 누르면 결과(만든 폴더, 각 단계 성공/실패)가 화면에 나온다. 끝났다고 하면 서버를 멈춘다.
4. 만든 폴더를 확인해 사용자에게 짧게 보고한다.
   - `git log --oneline` 첫 커밋, `tdd.config.json` 프로필, 화면에 나온 실패 단계와 "참고" 문구(골격 미검증 스택 등)
   - 다음 할 일: 그 폴더를 Claude Code 로 열기, GitLab 원격 저장소는 사용자가 만들어 `git remote add` 하기. **push 는 사용자 허락 후에만 한다.**

## 알아 둘 것
- 화면은 127.0.0.1 에서만 열리고 토큰이 있어야 쓴다. 이미 있는 폴더가 비어 있지 않으면 덮어쓰지 않는다.
- 골격을 실제로 빌드·테스트해 확인한 스택은 Spring Boot 4.x·3.x(Gradle), eGovFrame 5.0(Maven), React, Vue 다. 화면에 "(골격 미검증)"으로 표시된 스택은 첫 빌드에서 오류가 나면 고쳐 쓰고 표준 담당에게 알린다.
- Angular 는 공식 생성기(`ng new`)를 쓰도록 README 만 만든다.
- 화면 없이 만들 때는 `scripts/new-project/generate.cjs`(파일 목록 생성)와 `write.cjs`(쓰기·git)를 직접 불러도 된다.
