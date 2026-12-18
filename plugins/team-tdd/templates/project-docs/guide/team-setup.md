# 팀원 개인 설정 (각자 PC 에서 한 번)

> team-tdd 표준 문서. 저장소를 받으면 CLAUDE.md·문서·`tools/tdd`·CI 는 그대로 쓰고, 아래만 각자 설정한다.

## 1. 준비물
- Claude Code, Git, Node.js 18 이상(hook·검사 스크립트 실행용)
- 프로젝트 언어의 개발 도구(`tdd.config.json`의 명령이 돌아야 한다)
- 앱 실행에 필요한 환경변수(DB 접속 등)는 [env.md](env.md)를 본다. 값은 각자 받아 PC 에만 둔다.

### JDK 확인 (Java 백엔드가 있는 프로젝트)
CLAUDE.md 기술 스택의 "로컬 빌드에 JDK <버전> 필요" 줄의 버전을 확인한다.
```
java -version
```
- Gradle 프로젝트는 툴체인(`build.gradle`의 `JavaLanguageVersion.of(<버전>)`)이 **그 버전 JDK** 를 찾는다. PC 에 없으면 "No locally installed toolchains match" 오류로 빌드가 실패한다. 그 버전 JDK(예: Eclipse Temurin)를 설치하고 새 터미널을 연다. 다른 버전 JDK 만 있어도 같은 오류가 난다.
- Maven 프로젝트는 `java.version` 이상의 JDK 면 된다.
- CI 는 그 버전 JDK 이미지(`eclipse-temurin:<버전>-jdk` 등)라 상관없다.

### git 작성자 확인
커밋에 들어갈 이름·메일이 없으면 커밋이 막힌다. 확인하고, 비어 있으면 설정한다.
```
git config user.name
git config user.email
git config --global user.name "이름"
git config --global user.email "메일 주소"
```
Claude Code 세션 시작 안내가 "git 설정 확인 필요"를 띄우면 이 단계를 한다. CI 에서 커밋하는 작업이 있으면 `GIT_AUTHOR_NAME`·`GIT_AUTHOR_EMAIL`·`GIT_COMMITTER_NAME`·`GIT_COMMITTER_EMAIL` 환경변수로 준다.

## 2. team-tdd 플러그인 설치
플러그인이 공통 규칙·역할 hook·스킬을 준다. 마켓플레이스는 팀 공통 **표준 저장소**다(이 프로젝트의 저장소가 아니다). 프로젝트가 GitLab 이든 GitHub 든 같은 표준 저장소에서 받는다.
- 표준 저장소에 접근 권한이 있으면 아래 주소를 그대로 쓴다.
- GitHub 프로젝트 팀원이 표준 저장소에 접근할 수 없으면, 표준 담당이 알려 주는 GitHub 미러(사본) 주소를 아래 주소 대신 쓴다. 마켓플레이스 이름(`ai-team-standard`)은 같다. 저장소의 `.claude/settings.json` 주소도 미러 주소로 맞춘다.

**설치는 PC 마다 한 번 직접 한다** — 저장소의 `.claude/settings.json`만으로는 설치되지 않는다(대화형 세션의 "신뢰" 확인 뒤 안내만 나오고, `claude -p`·IDE·다른 도구가 띄운 작업 세션에서는 그 안내도 없다).

1. Git 이 마켓플레이스 저장소를 **비밀번호 입력 없이** 읽을 수 있어야 한다(Claude Code 는 git 을 비대화식으로 실행한다).
   - HTTPS: Git Credential Manager 에 로그인 정보가 저장돼 있으면 된다. 한 번 `git clone <마켓플레이스 주소>`를 해 보면 저장된다.
   - SSH: 키가 ssh-agent 에 올라가 있으면 된다.
2. 터미널에서 마켓플레이스를 등록하고 설치한다(사용자 범위: 이 PC 의 모든 폴더·worktree 에서 로드된다).
   ```
   claude plugin marketplace add {{MARKETPLACE_URL}}
   claude plugin install team-tdd@ai-team-standard
   ```
   또는 Claude Code 안에서 `/plugin` → Marketplaces → `ai-team-standard` → `team-tdd` 설치.
3. 확인: `claude plugin list`에 `team-tdd@ai-team-standard`가 enabled 로 보이고, **새 세션** 첫머리에 "팀 공통 규칙 (team-tdd 플러그인)"이 적용되며 `/team-tdd:` 로 시작하는 스킬이 보이면 된다. 설치 전에 열려 있던 세션에는 로드되지 않으니 새로 연다.
4. 업데이트: `claude plugin marketplace update ai-team-standard` 또는 `/plugin` → Marketplaces 에서 자동 업데이트를 켠다.
5. 설치할 수 없을 때(임시): 표준 저장소를 받아 두고 `claude --plugin-dir <표준 저장소>/plugins/team-tdd`로 띄우면 그 세션에만 로드된다.

## 3. MR·PR 도구 (MR 자동 생성, 선택)
저장소 플랫폼은 CLAUDE.md 의 "저장소 플랫폼" 칸에 있다. GitLab 이면 3-A, GitHub 면 3-B 를 한다.

### 3-A. GitLab: glab
1. 설치: Windows `winget install --id GLab.GLab`, macOS `brew install glab`. 설치 뒤 **새 터미널**.
2. GitLab 에서 개인 액세스 토큰을 `api` 권한, 짧은 만료일로 만든다.
3. `glab auth login --hostname <GitLab 호스트>` → 토큰 입력, 프로토콜 https.
4. `glab auth status --hostname <GitLab 호스트>`로 확인.

### 3-B. GitHub: gh
1. 설치: Windows `winget install --id GitHub.cli`, macOS `brew install gh`. 설치 뒤 **새 터미널**.
2. `gh auth login --hostname github.com` → 브라우저 로그인(또는 토큰), 프로토콜 https.
3. 워크플로 파일(`.github/workflows/`)을 push 하려면 토큰에 `workflow` 권한이 필요하다: `gh auth refresh -s workflow`.
4. `gh auth status --hostname github.com`으로 확인.

토큰은 **터미널에만** 입력한다. 저장소·커밋·대화창에 넣지 않는다. 노출되면 즉시 폐기한다.

원격 저장소를 처음 연결하는 순서(빈 저장소 만들기·첫 push·저장소 설정·기본 브랜치 보호·첫 CI 확인)는 [remote-setup.md](remote-setup.md)에 있다. 새로 만든(빈) 원격 저장소의 첫 push 는 사람이 직접 한다: `git push -u origin <기본 브랜치>`. hook 이 Claude 의 기본 브랜치 push 를 막는다. 기본 브랜치 보호의 필수 체크(GitHub `team-tdd`)는 첫 push 를 끝낸 뒤 정한다(필수 체크를 정하기 전에 첫 push 또는 첫 PR 머지를 끝낸다). GitLab 도 같다.

그다음 Claude Code 에 "푸시하고 MR 만들어줘"(GitHub 는 "PR 만들어줘"도 된다)라고 하면 설명 작성 → push → `glab mr create`(GitHub 는 `gh pr create`)까지 한다. "MR 설명만 써줘"는 설명만 준다. 머지는 사람이 한다.

## 4. 역할 에이전트와 역할 세션
기능 개발은 한 세션에서 `new-feature` 스킬로 한다. 테스트는 `team-tdd:test-writer`, 구현은 `team-tdd:implementer` 에이전트가 맡고, 플러그인 hook 이 각자 맡지 않은 파일의 수정을 막는다. 따로 설정할 것은 없다(플러그인 설치만).

엄격 모드(사람이 단계마다 지휘)는 터미널을 나눠 역할 세션으로 한다:
```powershell
$env:AI_ROLE="test-writer"; claude     # 테스트만(구현 수정 차단)
$env:AI_ROLE="implementer"; claude     # 구현만(테스트 수정 차단)
Remove-Item Env:AI_ROLE                # 평소 세션으로
```
```bash
AI_ROLE=test-writer claude
AI_ROLE=implementer claude
```
VS Code 확장에서 환경변수 전달이 확실하지 않으면 터미널에서 `claude`로 띄운다.

## 5. Windows 메모
- 격리 검사는 `node tools/tdd/check-test-isolation.cjs origin/{{DEFAULT_BRANCH}}`으로 어느 터미널에서나 돈다. 프로필 명령은 Git for Windows 의 bash 로 실행한다(PATH 의 `bash`가 WSL 이어도 상관없다).
