# 원격 저장소 연결 (처음 한 번, 사람이 한다)

> team-tdd 표준 문서. 생성 화면(또는 `init-project`)으로 만든 로컬 저장소를 원격 저장소에 연결하고, 첫 push·저장소 설정·기본 브랜치 보호·첫 CI 확인까지 하는 순서다. 저장소 플랫폼은 CLAUDE.md 의 "저장소 플랫폼" 칸을 보고 [GitHub](#github) 또는 [GitLab](#gitlab) 절 하나만 따른다.
> 아래 `<owner>`·`<group>`·`<repo>`·`<gitlab-host>`는 자리표시다. 자기 값으로 바꾼다. 토큰 값은 명령·문서·대화창에 쓰지 않는다(로그인은 `gh auth login`·`glab auth login`이 터미널에서 받는다).

## 먼저 알아 둘 것
- **원격 저장소는 비어 있어야 한다.** 생성기가 이미 첫 커밋(`chore: team-tdd 표준으로 프로젝트 생성`)을 만들었다. 원격에 README·`.gitignore`·라이선스 커밋이 있으면 두 저장소의 이력이 달라 첫 push 가 거부되고(`rejected ... fetch first`), 합치려면 병합이 필요하다. 저장소를 만들 때 README·`.gitignore`·라이선스를 **추가하지 않는다.**
- **첫 push 는 사람이 자기 터미널에서 한 번 한다.** team-tdd 플러그인의 `guard-push` hook 은 Claude Code 가 도구(Bash·PowerShell)로 실행하는 `git push` 중 기본 브랜치(`{{DEFAULT_BRANCH}}`)로 가는 push 를 막는다(종료 코드 2). 사람이 직접 연 터미널의 명령은 hook 이 보지 않는다. 그래서 첫 push 를 Claude 에게 시키지 않고, 막힌다고 다른 명령으로 돌려 시키지도 않는다. 첫 push 뒤의 작업은 모두 브랜치 + MR(PR)로 한다(브랜치 push 는 hook 이 막지 않는다).
- **첫 push 는 기본 브랜치 보호를 켜기 전에 한다.** 첫 커밋을 PR(MR)로 올리면 그 안의 골격 테스트가 "새 테스트"로 잡혀 격리 검사가 실패한다.
- 기본 브랜치 이름은 `{{DEFAULT_BRANCH}}`다(CLAUDE.md "기본 브랜치"). 로컬에서 `git branch --show-current`로 확인한다.

## GitHub

### 1. 준비: gh 설치·로그인 확인
```
gh --version
gh auth status
```
- 로그인돼 있지 않으면 `gh auth login --hostname github.com`(브라우저 로그인 또는 토큰 입력, 프로토콜 https).
- 워크플로 파일(`.github/workflows/`)이 든 push 에는 토큰의 `workflow` 권한이 필요하다: `gh auth refresh -s workflow`.

### 2. 원격 저장소 만들기 (빈 저장소)
공개·비공개를 고른다.
- **주의(요금제):** GitHub Free 계정의 **비공개** 저장소에서는 브랜치 보호 규칙과 자동 머지를 쓸 수 없다(공개 저장소는 Free 에서도 된다, 비공개는 Pro·Team 이상). 기본 브랜치 보호와 자동 머지 예약을 쓰려면 요금제를 GitHub 문서(요금제별 기능)로 확인하고 정한다.

명령으로(생성된 프로젝트 폴더에서, 사람이 터미널에서):
```
gh repo create <owner>/<repo> --public --source . --remote origin
```
- 비공개면 `--public` 대신 `--private`.
- `--source .`는 지금 폴더의 로컬 저장소를 쓰고, `--remote origin`은 원격 이름이다. README·`.gitignore`를 더하는 옵션은 주지 않는다(빈 저장소).
- `--push`를 더하면 만들면서 첫 push 까지 한다(3단계를 함께 한 것). 이것도 사람이 자기 터미널에서만 한다.

화면으로: github.com 오른쪽 위 `+` > **New repository** → Owner·Repository name 입력, Public/Private 선택 → **Add a README file 체크 안 함, .gitignore "None", license "None"** → Create repository. 그다음 로컬 폴더에서:
```
git remote add origin https://github.com/<owner>/<repo>.git
```

### 3. 첫 push (사람이, 한 번)
```
git push -u origin {{DEFAULT_BRANCH}}
```
- https 로 처음 push 할 때 git 이 자격 증명을 물을 수 있다. `gh auth setup-git`(gh 를 git 자격 증명 도우미로 등록, `gh auth login` 뒤)을 해 두면 묻지 않는다. Git Credential Manager 가 이미 로그인돼 있으면 그대로 된다. 토큰 값은 명령·파일에 쓰지 않는다.
- 확인: `git branch -vv`에서 `{{DEFAULT_BRANCH}}`가 `[origin/{{DEFAULT_BRANCH}}]`를 가리킨다. `gh repo view <owner>/<repo> --web`으로 파일이 올라갔는지 본다.
- 거부되면: 원격이 비어 있지 않은 것이다(위 "먼저 알아 둘 것"). 워크플로 파일 때문이면 `gh auth refresh -s workflow` 뒤 다시.
- 이후 작업은 모두 브랜치에서 한다: `git switch --no-track -c <브랜치> origin/{{DEFAULT_BRANCH}}` → 커밋 → `git push -u origin <브랜치>` → `gh pr create --base {{DEFAULT_BRANCH}} --body-file <파일>`(Claude 에게 "PR 만들어줘").

### 4. 저장소 설정: 자동 머지 허용, 머지 뒤 브랜치 자동 삭제
명령으로:
```
gh api -X PATCH repos/<owner>/<repo> -F allow_auto_merge=true -F delete_branch_on_merge=true
gh api repos/<owner>/<repo> --jq '{allow_auto_merge,delete_branch_on_merge,allow_merge_commit,default_branch,visibility}'
```
화면으로: 저장소 **Settings > General** 의 **Pull Requests** 절 → **Allow auto-merge** 켬, **Automatically delete head branches** 켬. 머지 방식(merge commit·squash·rebase)은 같은 절에서 고른다. CLAUDE.md 의 자동 머지 예약 문구는 `--merge`(merge commit)를 쓰니, merge commit 을 끄면 그 문구도 `--squash`·`--rebase`로 고친다.

### 5. 기본 브랜치 보호: 필수 체크 `team-tdd`
CI 워크플로(`.github/workflows/team-tdd.yml`)의 마지막 작업 이름이 `team-tdd`다. 프로필 작업(`backend`, `web` 등)과 격리 검사(`test-isolation-<프로필>`)의 결과를 모으므로 필수 체크는 **`team-tdd` 하나만** 지정한다(바뀐 프로필만 돌아 건너뛴 작업을 필수로 두면 PR 이 머지되지 않는다).

명령으로(classic 브랜치 보호): `prot.json` 파일을 만들고
```json
{"required_status_checks":{"strict":false,"contexts":["team-tdd"]},"enforce_admins":false,"required_pull_request_reviews":null,"restrictions":null}
```
```
gh api -X PUT repos/<owner>/<repo>/branches/{{DEFAULT_BRANCH}}/protection --input prot.json
gh api repos/<owner>/<repo>/branches/{{DEFAULT_BRANCH}}/protection --jq '.required_status_checks.contexts'
```
마지막 줄이 `["team-tdd"]`면 된다.
- 필수 체크가 있으면 체크를 통과하지 않은 커밋은 기본 브랜치에 push 할 수 없다. `enforce_admins:false`면 관리자는 예외다. 관리자도 막으려면 `true`.
- PR 을 반드시 거치게 하려면 화면에서 **Require a pull request before merging** 을 켠다(승인 수는 팀이 정한다).

화면으로: **Settings > Branches > Add branch protection rule**(classic) → Branch name pattern `{{DEFAULT_BRANCH}}` → **Require status checks to pass before merging** 켬 → 검색 칸에 `team-tdd` 입력해 선택 → Create.
- 화면의 검색 목록에는 **그 체크가 한 번 돈 뒤에야** `team-tdd`가 보인다. 첫 push 로 CI 가 한 번 돈 뒤 설정한다. API(위 명령)로는 체크가 돌기 전(첫 CI 가 도는 중)에도 이름을 넣을 수 있다.
- 규칙 세트(Settings > Rules > Rulesets)로 해도 된다. 필수 체크 이름은 같다.

### 6. 첫 CI 확인
- 저장소 **Actions** 탭 또는 `gh run list --limit 5`, `gh run view <실행 ID> --log-failed`.
- PR 의 체크 이름 예: `changes`, `backend`, `web`, `test-isolation-backend`, `test-isolation-web`, `team-tdd`(프로필 이름에 따라 다르다).
- 자동 머지 예약(CLAUDE.md 가 허용할 때만): `gh pr merge <번호> --auto --merge --match-head-commit <HEAD 해시>`.

## GitLab

### 1. 준비: glab 설치·로그인 확인
```
glab --version
glab auth status --hostname <gitlab-host>
```
- 로그인돼 있지 않으면 `glab auth login --hostname <gitlab-host>`(개인 액세스 토큰 `api` 권한, 짧은 만료일, 프로토콜 https). 토큰은 터미널에만 입력한다.

### 2. 원격 프로젝트 만들기 (빈 프로젝트)
공개 범위(private·internal·public)를 고른다. 사내 GitLab 이면 보통 private 또는 internal.

명령으로(생성된 프로젝트 폴더에서, 사람이 터미널에서):
```
GITLAB_HOST=<gitlab-host> glab repo create <group>/<repo> --private --defaultBranch {{DEFAULT_BRANCH}}
```
- PowerShell 은 먼저 `$env:GITLAB_HOST="<gitlab-host>"`를 하고 `glab repo create ...`를 실행한다.
- `--readme`는 주지 않는다(README 를 만들면 빈 프로젝트가 아니다). 이미 git 저장소인 폴더에서 실행하면 원격 `origin`(`--remoteName`으로 바꿀 수 있다)을 연결한다. `git remote -v`로 확인한다.
- `--private` 대신 `--internal`·`--public`. 그룹 아래가 아니면 `<group>/` 없이 이름만.

화면으로: **New project > Create blank project** → Project name, Project URL(그룹), Visibility 선택 → **Initialize repository with a README 체크 해제** → Create project. 그다음 로컬 폴더에서:
```
git remote add origin https://<gitlab-host>/<group>/<repo>.git
```

### 3. 첫 push (사람이, 한 번)
```
git push -u origin {{DEFAULT_BRANCH}}
```
- https 로 처음 push 할 때 사용자 이름·비밀번호를 물으면: 사용자 이름은 GitLab 계정, 비밀번호 칸에는 비밀번호 대신 **개인 액세스 토큰**(`write_repository` 범위, 짧은 만료일)을 넣는다. 또는 `glab auth login --hostname <gitlab-host> --setup-git-credential-helper`로 glab 을 git 자격 증명 도우미로 등록해 두면 묻지 않는다. 토큰 값은 명령·파일·대화창에 쓰지 않는다(터미널 입력 칸에만).
- 빈 프로젝트에 처음 올린 브랜치가 기본 브랜치가 되고, GitLab 이 기본으로 보호 브랜치로 만든다(Maintainer 는 push 가능). 권한이 Developer 면 첫 push 가 거부될 수 있다 → 프로젝트 Maintainer 가 한다.
- 이후 작업은 브랜치 + MR: `git switch --no-track -c <브랜치> origin/{{DEFAULT_BRANCH}}` → 커밋 → `git push -u origin <브랜치>` → `glab mr create`(Claude 에게 "푸시하고 MR 만들어줘").

### 4. 프로젝트 설정: 파이프라인이 성공해야만 머지, 머지 뒤 소스 브랜치 삭제
명령으로(프로젝트 폴더에서, `:id`는 glab 이 지금 저장소의 프로젝트로 채운다):
```
glab api -X PUT projects/:id -F only_allow_merge_if_pipeline_succeeds=true -F remove_source_branch_after_merge=true
glab api projects/:id
```
두 번째 응답에서 `"only_allow_merge_if_pipeline_succeeds": true`, `"remove_source_branch_after_merge": true`를 확인한다.

화면으로: **Settings > Merge requests** → **Merge checks** 의 **Pipelines must succeed** 켬, **Enable "Delete source branch" option by default** 켬 → Save changes. (GitLab 버전에 따라 메뉴 이름이 조금 다를 수 있다.)

### 5. 기본 브랜치 보호: 직접 push 금지, 머지는 Maintainer
명령으로: 기존 보호(첫 push 때 자동으로 생긴 것)를 지우고 다시 만든다.
```
glab api -X DELETE projects/:id/protected_branches/{{DEFAULT_BRANCH}}
glab api -X POST projects/:id/protected_branches -f name={{DEFAULT_BRANCH}} -F push_access_level=0 -F merge_access_level=40
glab api projects/:id/protected_branches
```
- 숫자·불리언 값은 `-F`(값의 형을 추론), 문자열은 `-f`로 보낸다(glab `api --help`).
- `push_access_level=0`은 아무도 직접 push 못 함, `merge_access_level=40`은 Maintainer 만 머지(Developer 도 머지하게 하려면 `30`).

화면으로: **Settings > Repository > Protected branches** → `{{DEFAULT_BRANCH}}` 행의 **Allowed to push and merge**(또는 Allowed to push) **No one**, **Allowed to merge** **Maintainers**.
- GitLab 은 필수 체크 이름을 따로 고르지 않는다. 4단계의 "Pipelines must succeed"가 파이프라인 전체 성공을 머지 조건으로 한다.

### 6. 첫 CI 확인
- 프로젝트 **Build > Pipelines**(옛 버전 **CI/CD > Pipelines**) 또는 `glab ci list`, `glab ci view`.
- 작업 이름 예: `backend`, `web`, `test-isolation-backend`, `test-isolation-web`(프로필 이름에 따라 다르다).
- 자동 머지 예약(CLAUDE.md 가 허용할 때만): `glab mr merge <번호> --auto-merge --sha <HEAD 해시>`.

## 첫 CI 에서 자주 나는 실패와 원인 (두 플랫폼 공통)
| 증상 | 원인 | 해결 |
|---|---|---|
| `./gradlew: Permission denied`(종료 126) | `gradlew`가 실행 권한 없이(`100644`) 커밋됐다. Windows 는 `chmod`가 git 에 반영되지 않는다. team-tdd 0.9.2 이후 생성기는 첫 커밋에서 고친다 — 그 이전 생성본이거나 `gradlew`를 직접 추가했으면 생긴다 | `git update-index --chmod=+x backend/gradlew` 뒤 커밋(브랜치 + MR) |
| 프런트 작업 `npm ci` 실패(lock 파일 없음) | `package-lock.json`이 커밋되지 않았다. 0.9.2 이후 생성기는 첫 커밋 전에 만든다 — 생성 결과에 package-lock 단계 실패가 보였거나 직접 만든 앱이면 생긴다 | 그 앱 폴더에서 `npm install` 뒤 `package-lock.json` 커밋 |
| 워크플로 파일이 든 push 가 거부됨(GitHub, `workflow` scope) | gh 토큰에 `workflow` 권한이 없다 | `gh auth refresh -s workflow` 뒤 다시 push |
| 격리 검사가 첫 커밋을 FAIL | 첫 커밋을 PR(MR)로 올렸다(골격 테스트가 새 테스트로 잡힌다) | 첫 커밋은 기본 브랜치에 직접 push 한다(3단계) |
| eGovFrame 라이브러리를 못 받음 | CI·사내망에서 eGovFrame 저장소 주소가 막혔다 | 망 담당에 허용 요청 또는 사내 저장소 미러 |
| 로컬 `./gradlew build`만 "No locally installed toolchains match" | 로컬 JDK 버전이 툴체인과 다르다(CI 이미지는 맞다) | [team-setup.md](team-setup.md) "JDK 확인" |

무시해도 되는 경고: npm 11 이 `esbuild` 등의 설치 스크립트(postinstall)를 승인 목록(allowScripts)에 없다고 건너뛴다는 경고 — 생성 골격의 빌드·테스트에는 영향이 없다.

## 확인 체크리스트
- [ ] `gh auth status`(또는 `glab auth status --hostname <gitlab-host>`)가 로그인 상태다
- [ ] 원격 저장소를 README·`.gitignore` 없이 빈 저장소로 만들었다(공개 범위·요금제 제약 확인)
- [ ] 사람이 터미널에서 `git push -u origin {{DEFAULT_BRANCH}}`(또는 `gh repo create ... --push`)로 첫 push 를 했다
- [ ] 첫 CI 가 돌았고 모든 작업이 통과했다(실패하면 위 표)
- [ ] GitHub: 자동 머지 허용·머지 뒤 브랜치 삭제 / GitLab: Pipelines must succeed·소스 브랜치 삭제
- [ ] GitHub: 기본 브랜치 보호 필수 체크 `team-tdd` / GitLab: 보호 브랜치 push No one·머지 Maintainers
- [ ] 이후 작업은 브랜치 + MR(PR)로 한다(`git switch --no-track -c <브랜치> origin/{{DEFAULT_BRANCH}}`)
