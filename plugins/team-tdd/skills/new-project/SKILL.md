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
   - 다음 할 일: 그 폴더를 Claude Code 로 열기, 원격 저장소(GitLab 또는 GitHub, 화면에서 고른 플랫폼)는 사용자가 만들어 `git remote add` 하기. **push 는 사용자 허락 후에만 한다.**

## 알아 둘 것
- 화면은 127.0.0.1 에서만 열리고 토큰이 있어야 쓴다. 이미 있는 폴더가 비어 있지 않으면 덮어쓰지 않는다.
- 고를 수 있는 모든 스택의 골격을 실제로 빌드·테스트해 확인했다(Spring Boot 4.x·3.x, eGovFrame 5.0, ASP.NET Core .NET 8·9·10, FastAPI, React, Vue, Angular 22, Flutter). DB 를 고르면 백엔드 골격에 데이터 접근(Spring JPA, eGovFrame psl-dataaccess, EF Core, SQLAlchemy — 생성기 기본값)과 드라이버, API 문서 도구(springdoc, .NET 8 Swashbuckle·9 이상 Microsoft.AspNetCore.OpenApi)가 들어가고, 예시 테스트는 DB 없이 돈다. 접속 정보는 환경변수(`project-docs/guide/env.md`)로 준다. 백엔드 4종 × 대표 DB 를 확인했다(`docs/decisions/20261218-standard-generator-db-apidoc.md`, 표준 저장소). Pomelo(MySQL·MariaDB)는 .NET 10 판이 없어 그 조합은 데이터 접근 없이 미결을 남긴다. 새 스택·버전을 넣을 때 확인하지 못했으면 카탈로그에 `verified: false`로 두고, 화면에 "(골격 미검증)"으로 표시된다.
- Angular 는 `ng new`(CLI 22.3) 기본 구성을 줄인 골격이다. 테스트는 unit-test 빌더 + Vitest·jsdom 이라 브라우저가 필요 없고, 프로필은 `angular-vitest` 프리셋이다.
- 화면 없이 만들 때는 `scripts/new-project/generate.cjs`(파일 목록 생성)와 `write.cjs`(쓰기·git)를 직접 불러도 된다.
