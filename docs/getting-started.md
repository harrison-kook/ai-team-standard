# 처음 시작하기 (팀원용)

이 문서 하나로 설치부터 첫 기능 MR 까지 혼자 갈 수 있게 썼다. 명령은 Windows(PowerShell·Git Bash) 기준이고, 다른 OS 와 다르면 함께 적었다. 표준의 자세한 규칙은 각 절의 링크를 본다.

- 자리표시자: `<gitlab-host>`(GitLab 호스트, 표준 저장소의 GitLab 사본은 보관 전까지만 쓴다), `<group>/<repo>`(저장소 경로), `<기본 브랜치>`(보통 `main`, 프로젝트 CLAUDE.md 에 있다), `OR1`(기능ID 예시).
- 표준 버전: team-tdd 0.9.4.
- 저장소 두 가지를 나눠 본다. **표준(플러그인) 저장소**는 플러그인을 받는 곳(2절, GitHub 공개 저장소 `https://github.com/harrison-kook/ai-team-standard`)이고, **프로젝트 저장소**는 우리가 개발하는 저장소로 GitLab 또는 GitHub 다(프로젝트 CLAUDE.md 의 "저장소 플랫폼" 칸). 플러그인 설치는 프로젝트 플랫폼과 상관없다. 아래에서 GitLab·GitHub 가 갈리는 곳은 두 갈래로 적었다. GitHub 는 GitHub.com 만 다룬다.

---

## 1. 준비물

| 도구 | 용도 | 설치 확인 |
|---|---|---|
| Claude Code | AI 작업 세션 | `claude --version` |
| Git | 저장소·커밋 | `git --version` |
| Node.js | 플러그인 hook·격리 검사·생성 화면은 18 이상. JS 프런트(React·Vue·Angular)는 생성 때 고른 버전(22 이상, 골격 `package.json`의 `engines`) | `node --version` |
| glab (GitLab CLI) | 프로젝트가 GitLab 일 때: MR 만들기·자동 머지 예약 | `glab --version` |
| gh (GitHub CLI) | 프로젝트가 GitHub 일 때: PR 만들기·자동 머지 예약 | `gh --version` |
| 언어별 도구 | 프로젝트의 빌드·테스트 | Java `java -version`·Maven `mvn -v`(또는 저장소의 `./mvnw -v`)·Gradle `./gradlew -v`, .NET `dotnet --version`, Python `python --version`, Flutter `flutter --version`, 프런트 `npm --version` |

- Claude Code 는 공식 안내대로 설치한다. 설치 뒤 **새 터미널**을 연다.
- glab: Windows `winget install --id GLab.GLab`, macOS `brew install glab`.
- gh: Windows `winget install --id GitHub.cli`, macOS `brew install gh`.

### git 작성자
커밋에 들어갈 이름·메일이 없으면 커밋이 막힌다.
```
git config user.name
git config user.email
git config --global user.name "이름"
git config --global user.email "메일 주소"
```

### GitLab 로그인(glab)
GitLab 에서 개인 액세스 토큰을 `api` 권한·짧은 만료일로 만든 뒤:
```
glab auth login --hostname <gitlab-host>
glab auth status --hostname <gitlab-host>
```
### GitHub 로그인(gh) — 프로젝트가 GitHub 일 때
```
gh auth login --hostname github.com
gh auth status --hostname github.com
gh auth refresh -s workflow
```
마지막 줄은 워크플로 파일(`.github/workflows/`)을 push 할 수 있게 토큰에 `workflow` 권한을 더한다(없으면 그 파일이 든 push 가 거부된다).

토큰은 **터미널에만** 입력한다. 저장소·커밋·대화창에 넣지 않는다. 노출되면 바로 폐기한다.

---

## 2. 플러그인 설치 (PC 마다 한 번)

1. 표준 저장소는 GitHub 공개 저장소다: `https://github.com/harrison-kook/ai-team-standard`. 공개라 로그인 없이 읽힌다. 확인: `git ls-remote https://github.com/harrison-kook/ai-team-standard.git HEAD`가 비밀번호를 묻지 않고 해시 한 줄을 내면 된다(사내망에서 막히면 망 담당에 github.com HTTPS 허용 요청).
2. 터미널에서:
   ```
   claude plugin marketplace add https://github.com/harrison-kook/ai-team-standard.git
   claude plugin install team-tdd@ai-team-standard
   ```
   - 주소는 위처럼 git HTTPS 형식(`.git`)으로 쓴다. 짧은 형식(`owner/repo`)은 SSH 를 먼저 시도해 GitHub SSH 키가 없는 PC 에서 세션 안 `/plugin` 설치·업데이트가 실패할 수 있다.
   - GitLab 사본(보관 전까지): 이미 `claude plugin marketplace add https://<gitlab-host>/<group>/<repo>.git`으로 설치한 PC 는 그대로 업데이트된다(GitLab 은 GitHub 를 따라가는 미러). 그 경우 Git 이 GitLab 을 **비밀번호 입력 없이** 읽을 수 있어야 한다(HTTPS 면 한 번 `git clone`으로 Git Credential Manager 에 저장, SSH 면 키를 ssh-agent 에). 새로 설치하는 PC 는 GitHub 주소를 쓴다. 바꾸려면 `claude plugin marketplace remove ai-team-standard` 뒤 위 두 명령.
3. 확인:
   ```
   claude plugin marketplace list
   claude plugin list
   ```
   `marketplace list`에 `ai-team-standard`가 위 주소로 보이고, `plugin list`에 `team-tdd@ai-team-standard`가 enabled 로 보이면 된다. **새 세션**을 열면 첫머리에 "팀 공통 규칙 (team-tdd 플러그인)"이 들어가고 `/team-tdd:`로 시작하는 스킬이 보인다(설치 전에 열려 있던 세션에는 로드되지 않는다).
4. 업데이트: `claude plugin marketplace update ai-team-standard`.
5. 설치할 수 없을 때(임시): 표준 저장소를 받아 `claude --plugin-dir <표준 저장소>/plugins/team-tdd`로 띄우면 그 세션에만 로드된다.

---

## 3. 프로젝트 시작 (두 갈래)

### 새 프로젝트: 생성 화면
Claude Code 에서 `/team-tdd:new-project`. 또는 표준 저장소를 받아 둔 폴더에서:
```
npm run new-project                          # 표준 저장소의 상위 폴더에 만든다
npm run new-project -- --parent D:/work      # 만들 위치 지정
```
브라우저에 `http://127.0.0.1:<포트>/?token=...` 화면이 열린다(127.0.0.1 에서만, 콘솔에 찍힌 토큰 주소로). 이름·개요, 백엔드(Spring Boot Gradle, eGovFrame Maven, ASP.NET Core, FastAPI), 프런트(React, Vue, Angular, Flutter)·버전, DB, 기준 문서, 브랜치·식별자 규칙, 저장소 플랫폼(GitLab·GitHub)을 고르고 "프로젝트 만들기". 표준 파일 + 언어별 최소 골격 + git 첫 커밋이 만들어진다. 끝나면 콘솔에서 Ctrl+C.

### 만든 뒤 할 일 (순서대로)
원격 연결(1·2·5·6번)의 자세한 순서 — GitHub·GitLab 별 명령과 화면 메뉴, 저장소 설정·기본 브랜치 보호, 첫 CI 에서 자주 나는 실패 — 는 생성된 프로젝트의 `project-docs/guide/remote-setup.md`(원본 [plugins/team-tdd/templates/project-docs/guide/remote-setup.md](../plugins/team-tdd/templates/project-docs/guide/remote-setup.md))를 따른다.

1. **원격 저장소를 만든다.** GitLab 프로젝트 또는 GitHub 저장소를 README 없이 빈 저장소로 만든다.
2. 만든 폴더에서 원격을 연결한다: GitLab `git remote add origin https://<gitlab-host>/<group>/<repo>.git`, GitHub `git remote add origin https://<github-host>/<owner>/<repo>.git`(`<github-host>`는 github.com).
3. **프로필 폴더마다 의존성을 설치한다.** JS 프런트는 그 폴더에서 `npm install`. lock 파일(`package-lock.json`)은 생성기(0.9.2 이후)가 "만든 뒤 테스트" 옵션과 상관없이 항상 첫 커밋 전에 만들어 첫 커밋에 넣는다(`npm install --package-lock-only`, 네트워크·npm 레지스트리 필요). 생성 결과에 package-lock 단계 실패 경고가 나왔으면 lock 이 없는 것이다: 그 앱 폴더에서 `npm install` 뒤 `git add <폴더>/package-lock.json`, `git commit -m "chore: package-lock.json"`으로 첫 push 전에 커밋한다(CI 는 `npm ci`라 lock 파일이 있어야 한다). Java·.NET·Python·Flutter 는 첫 빌드·테스트가 의존성을 받는다(`./gradlew test`, `mvn -q test`, `dotnet test`, `pip install -r requirements.txt`, `flutter pub get`).
4. **기준 문서를 넣는다.** 생성 화면에 이름을 적은 기준 문서(기능 정의·화면설계서 등) 원본을 `project-docs/specs/`에 넣고 커밋한다(`docs: 기준 문서`, 넣는 법은 `project-docs/specs/README.md`).
5. **첫 push 는 사람이 직접 한다**: `git push -u origin <기본 브랜치>`. hook 이 Claude 의 기본 브랜치 push 를 막으므로 Claude 에게 시키지 않는다. 빈 원격 저장소의 첫 push 는 기본 브랜치 보호의 필수 체크를 정하기 전에 끝낸다(첫 커밋에는 골격 테스트가 들어 있어 PR 로 올리면 격리 검사가 FAIL 한다. PR 로 올려야 하면 필수 체크를 정하기 전에 머지한다). GitLab 도 같다.
6. GitHub 는 첫 push 뒤 저장소 설정에서 기본 브랜치 보호(또는 규칙 세트)의 필수 체크로 `team-tdd` 하나를 지정하고, 자동 머지를 쓰려면 "Allow auto-merge"도 켠다.
7. **만든 폴더를 Claude Code 로 연다**: `cd <폴더>` 뒤 `claude`. 새 세션 첫머리에 "팀 공통 규칙 (team-tdd 플러그인)"이 보이면 4절로 간다.

### 이미 있는 저장소: init-project
저장소를 Claude Code 로 열고 `/team-tdd:init-project`. 언어·폴더와 저장소 플랫폼(origin 주소의 호스트, 모르면 묻는다)을 감지하고 질문한 뒤 아래 파일을 만든다. 이미 `tdd.config.json`이 있으면 갱신 모드(`tools/tdd` 다시 복사, 프리셋과 다른 값은 물어보고 바꾼다).

### 만들어지는 파일
| 파일 | 역할 |
|---|---|
| `tdd.config.json` | 프로필(언어·폴더)마다 테스트·구현 경로, 테스트·빌드·Red 확인·실행 명령. 역할 hook·격리 검사·CI 가 모두 읽는다 |
| `tools/tdd/` | 격리 검사(`check-test-isolation.cjs`)·결정 목록(`list-docs.cjs`)·바뀐 프로필 판정(`changed-profiles.cjs`, GitHub Actions)·시험 문서 초안(`qa-draft.cjs`)·제출용 엑셀(`qa-export.cjs`) 복사본. 플러그인 없는 PC·CI 도 쓴다. 직접 고치지 않는다 |
| `CLAUDE.md` | 이 프로젝트만의 규칙: 기본 브랜치, 브랜치 이름, 식별자, 기준 문서 우선순위, 기술 스택, 저장소 플랫폼, 자동 머지 예약 허용 여부 |
| `project-docs/guide/` | `tdd.md`(TDD·격리 검사·병렬 라인 DB 규칙), `dev-workflow.md`(역할과 요청 예시), `team-setup.md`(개인 설정), `qa.md`(시험 문서) |
| `project-docs/qa/` | MR 마다 남기는 시험 문서(`<YYYYMMDD>-<기능ID>.md`)와 템플릿·엑셀 표지 설정(`qa-docs.json`). 핵심 스크린샷은 `assets/<기능ID>/` |
| `project-docs/decisions/`, `open-issues/` | 확정된 결정·미결 사항을 파일 하나씩 |
| `project-docs/specs/` | 기준 문서(기능 정의·화면설계서 등) 원본 |
| GitLab: `.gitlab/merge_request_templates/Default.md` / GitHub: `.github/pull_request_template.md` | MR(PR) 설명 템플릿(같은 원본) |
| GitLab: `.gitlab-ci.yml` | 프로필별 빌드·테스트 작업과 격리 검사 작업(MR 파이프라인) |
| GitHub: `.github/workflows/team-tdd.yml` | 같은 일을 하는 GitHub Actions 워크플로(PR). 필수 체크는 결과 모음 job `team-tdd` 하나. 실제 GitHub 실행 확인: 실제 GitHub에서 S1~S8 확인함(2026-12-18) |
| `.claude/settings.json` | 마켓플레이스 안내(설치는 2절대로 직접 한다). 생성 화면·init-project 에서 마켓플레이스 주소가 있을 때만 생긴다 |

---

## 4. 첫 기능 따라 하기 (`/team-tdd:new-feature`)

먼저 3절이 끝나 있어야 한다: 원격 연결과 기본 브랜치 첫 push(격리 검사가 `origin/<기본 브랜치>`를 기준으로 쓴다. 없으면 "ERROR: 기준 ... 가 없습니다"로 멈춘다), 프로필 폴더마다 의존성 설치(`npm install` 등), 기준 문서 커밋.

Claude Code 에서 "OR1 작업 시작"처럼 기능ID 와 함께 요청한다. 순서와 멈춤 지점은 스킬이 지킨다. 멈춤 지점에서는 Claude 가 질문하고 턴을 끝낸다 — 답하기 전에는 다음으로 가지 않는다.

| 단계 | 사람이 할 일 | Claude 가 할 일 |
|---|---|---|
| 1. 착수·질문 | 기능ID·기준 문서를 알려 준다. 질문에 답한다(답은 결정으로 남는다) | 명세·관련 결정을 찾고, 저장소 전체에서 기존 테스트 충돌 후보를 표로 보고한다. 명세에 없는 것은 가정하지 않고 묻는다(`/team-tdd:record-decision`) |
| 2. 브랜치 | — | `git switch --no-track -c <브랜치> origin/<기본 브랜치>` |
| 3. 스텁 `chore:` | 시그니처(이름·입력·출력·오류 코드)가 명세와 맞는지 확인 | 본문이 "구현 전" 예외인 시그니처만 커밋하고 멈춘다 |
| 4. 테스트 `test:` | — | `team-tdd:test-writer` 에이전트가 명세와 스텁만 보고 실패하는 테스트를 쓴다(`/team-tdd:write-spec-tests` 규칙) |
| 5. Red 확인 | — | `node tools/tdd/check-test-isolation.cjs origin/<기본 브랜치> --red-only` |
| 6. 테스트 리뷰 | 테스트를 리뷰한다. 정하지 않은 동작은 결정하거나 미결로 둔다. 오래 걸리면 새 세션에서 "OR1 리뷰 끝, 구현 진행해줘" | 테스트 목록·Red 결과·질문·정하지 않은 동작을 보여 주고 멈춘다 |
| 7. 구현 `feat:` | — | `team-tdd:implementer` 에이전트가 테스트를 통과시키는 구현만 한다(`/team-tdd:implement-to-tests`). 테스트는 고치지 않는다 |
| 8. 점검 | 결과를 본다 | `node tools/tdd/check-test-isolation.cjs origin/<기본 브랜치> --green`(바뀐 프로필만, 모두는 `--green-all`) |
| 9. 화면 대조 | 차이 중 결정이 없는 것을 정한다 | `/team-tdd:compare-screens`: 실제로 띄워 화면마다 스크린샷(`local/screens/`), 화면설계서와 차이 목록 |
| 10. 규칙 점검 | "확인 필요" 항목을 본다 | `/team-tdd:review-mr`(판정 없이 확인 필요 목록) |
| 11. push·MR | "푸시하고 MR 만들어줘"(이 말이 push 허락이다, GitHub 는 "PR 만들어줘"도 된다) | `/team-tdd:write-mr-description`으로 템플릿을 채우고 push·`glab mr create`(GitHub 는 `gh pr create --body-file`). 스크린샷은 GitLab 은 curl 멀티파트로 올려 붙이고, GitHub 는 업로드 API 가 없어 "확인 필요"와 파일 목록을 주면 사람이 웹에서 끌어다 놓는다 |
| 12. 자동 머지 예약 | CLAUDE.md 의 "자동 머지 예약" 칸이 허용일 때만 | GitLab: 파이프라인이 생긴 뒤 `glab mr merge <번호> --auto-merge --sha <HEAD 해시>`. GitHub: 저장소 자동 머지 허용·필수 체크 `team-tdd`·체크 시작을 확인한 뒤 `gh pr merge <번호> --auto --merge --match-head-commit <HEAD 해시>`, 확인 결과를 한 줄로 남긴다. 하나라도 안 맞거나 허용이 없으면 예약하지 않는다 |
| 13. 머지 | **머지는 사람이 한다** | — |
| 14. 정리 | "머지했어" | `/team-tdd:after-merge`: 기본 브랜치 최신화, 머지된 브랜치 정리 |

- **시험 문서**: 8단계 점검 뒤 `node tools/tdd/qa-draft.cjs origin/<기본 브랜치>`로 `project-docs/qa/<YYYYMMDD>-<기능ID>.md` 초안을 만든다(새로 더한 테스트 이름으로 케이스 표). 사람이 사전조건·절차·예상 결과를 다듬고 결과 표를 채우며, 화면 기능은 9단계 화면 대조 결과도 옮긴다. MR 과 함께 커밋한다. 제출용 엑셀은 `node tools/tdd/qa-export.cjs --version <버전>`(`project-docs/guide/qa.md`).
- 진행 중(4~7단계)에는 메인 세션도 테스트·구현 파일을 직접 고치지 못한다(hook). 고칠 점은 해당 역할 에이전트에게 다시 시킨다.
- 이미 통과하는 것이 정상인 회귀 방지 테스트는 `test(guard):`(기능ID 와 함께 `test(OR1,guard):`)로 커밋한다. 새 동작의 테스트에는 쓰지 않는다.
- 보기만 바꾸는 변경은 `feat:` 뒤 `style:` 커밋.
- 기본 브랜치가 앞서 나가면 `/team-tdd:sync-with-main`.

---

## 5. 매일 쓰는 규칙 요약

- **커밋 순서**: 스텁 `chore:` → 테스트 `test:` → 구현 `feat:`/`fix:`. 구현 커밋은 테스트 파일을 바꾸지 않는다. ([guide/tdd.md](../plugins/team-tdd/templates/project-docs/guide/tdd.md))
- **미결은 가정하지 않는다**: 명세에 없거나 문서끼리 다르면 멈추고 묻는다. 결정은 `project-docs/decisions/`, 미결은 `project-docs/open-issues/`.
- **push 는 허락 후, 머지는 사람**: Claude 는 브랜치·커밋까지. 기본 브랜치 대상 push 는 hook 이 막는다.
- **비밀값 금지**: 비밀번호·토큰·운영 주소·개인 연락처를 코드·주석·커밋·MR 에 넣지 않는다. `tdd.config.json`의 비밀값은 `$CI_DB_PASSWORD`처럼 GitLab CI 변수 참조로(GitHub 는 Actions secrets 에 두고 `$DB_PASSWORD`처럼 `CI_`로 시작하지 않는 이름으로 참조).
- **의존성은 승인 후**: 라이브러리 추가·버전 변경은 무엇·왜·버전을 보여 주고 승인받는다.
- 개인 메모·스크린샷은 `local/`(커밋되지 않는다).
- 전체 규칙: [plugins/team-tdd/rules/core.md](../plugins/team-tdd/rules/core.md).

---

## 6. 여러 사람·여러 라인이 함께 할 때

자세한 것은 [guide/tdd.md "병렬 라인 DB 규칙"](../plugins/team-tdd/templates/project-docs/guide/tdd.md).

- **마이그레이션 버전**은 파일을 만드는 순간의 실제 시각(분 단위, 예 `V202612181437__`)으로. 정각·반올림 금지(두 라인이 모두 정각 `1100`을 골라 겹친 사례가 있다).
- **머지 직전**에 main 최신을 반영하고 내 버전이 main 의 최신 버전보다 큰지 확인한다.
- 마이그레이션·매퍼 파일 이름을 바꾸면 산출물 정리(`mvn clean` 등). 격리 검사는 프로필 `clean`으로 자동.
- 스텁 확인 전에는 새 마이그레이션을 공유 테스트 DB 에 적용하지 않는다(버리는 DB 에서만).
- 라인마다 테스트 DB(스키마)를 나누고, 테스트 데이터는 고정 ID 로 넣고 남의 데이터를 지우지 않는다.
- 테스트 프로필의 커넥션 풀은 작게(예 `spring.datasource.hikari.maximum-pool-size=2`).
- 같은 PC 에서 여러 라인을 띄울 때 포트가 겹치면 다른 포트로 띄운다(아래 7절).

---

## 7. 자주 막히는 곳

| 증상 | 해결 |
|---|---|
| 새 세션에 "팀 공통 규칙 (team-tdd 플러그인)"이 없다 | 2절대로 설치하고 **새 세션**을 연다. `claude plugin list`로 확인 |
| 커밋이 막힌다, "git 설정 확인 필요" | 1절 git 작성자 설정 |
| push 가 막힌다 | 기본 브랜치 대상 push 는 막힌다. 브랜치에서 `git push -u origin <브랜치>`. upstream 이 기본 브랜치로 잡혀 있으면 `git branch --unset-upstream` |
| CI 격리 검사에서 LFS 오류(git-lfs 없는 이미지) | 생성 CI 는 최상위 `GIT_LFS_SKIP_SMUDGE: "1"`을 넣고, 격리 검사의 checkout 은 저장소 훅을 돌리지 않는다(0.9.0). 오래된 프로젝트는 `/team-tdd:init-project` 갱신 모드로 `tools/tdd`와 CI 를 다시 만든다. CI 에서 LFS 원본이 필요하면 `tdd.config.json`의 `ci.variables`에 `"GIT_LFS_SKIP_SMUDGE": "0"` |
| 격리 검사 Red 단계에서 Flyway 검증 실패(다른 라인 마이그레이션) | 프로필에 `"isolation": { "env": { "SPRING_FLYWAY_IGNORE_MIGRATION_PATTERNS": "*:missing,*:future" } }`. Red 단계에만 들어간다. 버전 규칙은 6절 |
| `ERROR: [...] 시작 점검: .../node_modules 가 없습니다` | 그 폴더에서 `npm ci` 뒤 다시 돌린다 |
| `ERROR: [...] clean 실행기 ./mvnw을 찾을 수 없습니다` | 저장소에 wrapper 가 없다. 프로필의 Maven 명령을 모두 `mvn`으로(`"clean": "mvn -q clean"` 등) |
| `--green`이 DB 없는 프로필 때문에 실패 | `--green`은 바뀐 프로필만 돈다(0.9.0). 바뀐 프로필이면 DB 가 있는 환경에서 돌리거나 프로필 `isolation`으로 DB 없는 명령을 준다 |
| 화면 확인 때 포트가 이미 쓰이고 있다 | 그 프로세스를 끄지 않는다. 다른 포트로 띄운다(Spring `--server.port=<포트>`, Vite `npm run dev -- --port <포트>`). 백엔드 포트를 바꾸면 PowerShell `$env:BACKEND_URL='http://localhost:<포트>'; npm run dev -- --port <프런트 포트>`, Git Bash `BACKEND_URL=http://localhost:<포트> npm run dev -- --port <프런트 포트>`. 끌 때는 직접 띄운 PID 만 |
| GitLab: MR 에 스크린샷 첨부가 400 | `glab api -F file=@...`는 멀티파트가 아니다. curl 멀티파트로 올린다. 토큰은 환경변수 `GITLAB_TOKEN` 또는 `glab config get token`으로 셸 변수에 읽어 쓰고 출력하지 않는다:<br>PowerShell `curl.exe --silent --fail --header "PRIVATE-TOKEN: $token" --form "file=@local/screens/OR1/화면.png" "https://<gitlab-host>/api/v4/projects/<프로젝트 ID>/uploads"`<br>Git Bash 는 `curl`(같은 인자) |
| GitHub: 워크플로 파일이 든 push 가 거부된다(`workflow` scope) | `gh auth refresh -s workflow`로 토큰에 권한을 더하고 다시 push 한다 |
| GitHub: 자동 머지를 예약하지 않았다고 한다 | 보고의 "자동 머지 확인:" 줄에서 안 맞은 항목을 본다. 저장소 Settings > General "Allow auto-merge", 기본 브랜치 필수 체크 `team-tdd`(비공개 저장소는 요금제에 따라 못 쓴다) |
| `qa-export.cjs --check`(또는 엑셀 생성)가 `파일:줄: … 표 머리글이 템플릿과 다릅니다` | 시험 문서의 절 제목·표 머리글은 템플릿 그대로 둔다(열 추가·순서 변경 금지). 셀 안 줄바꿈은 `<br>`, `\|`. 정해진 값(구분·판정·심각도)과 ID 형식은 `project-docs/guide/qa.md` 1절 |
| 역할 세션에서 환경변수가 안 먹는다(VS Code) | 터미널에서 띄운다. PowerShell `$env:AI_ROLE="test-writer"; claude`, Git Bash `AI_ROLE=test-writer claude` |

---

## 8. Orca 로 봇 팀 운영 (선택)

**필수가 아니다.** 표준은 Claude Code 세션 하나로 그대로 동작한다. Orca 같은 멀티 에이전트 도구로 PM·Dev·QA 역할 세션을 나눠 돌릴 수도 있다. 이때도 규칙은 같다: 역할 세션은 멈춤 지점에서 지휘 세션에 질문을 보내고 턴을 끝내며, push·머지는 사람의 허락이 있어야 한다.
