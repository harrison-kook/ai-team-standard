---
name: write-mr-description
description: MR 설명을 저장소 템플릿(GitLab .gitlab/merge_request_templates/Default.md, GitHub .github/pull_request_template.md)에 맞춰 쓰고, 요청하면 push 와 glab mr create(GitHub 는 gh pr create)까지 한다. "MR 설명 만들어줘", "푸시하고 MR 만들어줘", "PR 만들어줘", "MR 설명만 써줘" 같은 요청에 호출한다.
---

# MR 설명 작성과 MR 만들기

팀원은 머지된 MR 설명으로 서로의 작업을 확인한다. 템플릿 **항목을 하나도 빼지 않는다.**

저장소 플랫폼은 `tdd.config.json`의 `platform`(없으면 GitLab)과 CLAUDE.md "저장소 플랫폼" 칸으로 안다. 설명 쓰기는 같고, GitLab 은 아래 "MR 만들기"·"스크린샷 첨부"·"자동 머지 예약", GitHub 는 끝의 "GitHub 갈래"를 따른다.

## 설명 쓰기
1. 템플릿을 읽고 항목 순서대로 채운다.
2. 사실은 커밋 로그와 `git diff <기본 브랜치>...HEAD --stat`, 이 대화에서 한 일(먼저 쓴 테스트와 결과, 확인받은 결정, 팀원이 알아야 할 점)로 확인한다.
3. **대화에 없는 내용은 지어내지 않고 "확인 필요"로 둔다.** 실행하지 않은 테스트를 통과했다고 쓰지 않는다. 실패·건너뛴 것은 그대로 밝힌다.
4. 결정·미결은 파일 이름으로 적는다. DB·API·실행 방법 변화는 "다른 팀원이 알아야 할 점"에. 새로 필수가 된 환경변수는 "새 필수 환경변수"에 이름·용도·없으면 생기는 일·알릴 대상을 적는다(값은 쓰지 않는다). 구현 뒤 `test:` 커밋과 기존 테스트 변경(대기 방식·기대값·삭제)은 "테스트"의 두 줄에 이유·근거 결정과 함께 적는다.
5. 시험 문서: `project-docs/qa/*-<기능ID>.md`가 있는지, 결과 표의 판정이 모두 채워졌는지(빈칸 = 미시험) 본다. 없거나 빈칸이 있으면 "테스트" 절에 `시험 문서 — 확인 필요`(빠진 시험ID)로 적는다. 시험 문서에 커밋한 스크린샷(`project-docs/qa/assets/…`)이 있으면 업로드 대신 저장소 파일 링크로 "화면 확인"에 붙인다.
6. 체크리스트는 실제로 확인한 것만 체크한다. 비밀값·운영 주소·개인 연락처는 쓰지 않는다.
7. 설명은 임시 파일(세션 스크래치 폴더)에 쓴다. 저장소 안에 두지 않는다.

## MR 만들기 ("MR 만들어줘"까지 요청했을 때)
- push 는 요청 문구에 "푸시"가 있거나 따로 허락받았을 때만: `git push -u origin <브랜치>`. 대상 없는 `git push`는 쓰지 않는다(upstream 이 기본 브랜치로 잡혀 있으면 기본 브랜치로 갈 수 있다).
- `glab auth status`로 로그인을 확인한다. 안 돼 있으면 설명만 주고 `project-docs/guide/team-setup.md` 3장을 안내한다.
- 같은 브랜치에 열린 MR 이 있으면(`glab mr list --source-branch <브랜치>`) 새로 만들지 않고 필요하면 `glab mr update <번호> --description ...`.
- 만들기: `glab mr create --source-branch <브랜치> --target-branch <기본 브랜치> --title "<커밋 접두어 규칙 제목>" --description "<파일 내용>" --remove-source-branch --yes`
  - PowerShell: `$d = Get-Content <파일> -Raw -Encoding UTF8` 뒤 `--description $d`
  - bash: `--description "$(cat <파일>)"`
- MR 주소를 알려 준다. **머지는 사람이 한다.** 파이프라인 결과를 지켜봐 달라고 하면 `glab mr view <번호> -F json`의 `head_pipeline`(상태 `status`)으로 확인한다(버전에 따라 `glab ci list --branch`가 없다).

## 스크린샷 첨부
화면 확인 스크린샷(`local/screens/...`)은 GitLab uploads API 에 올리고, 응답의 `markdown` 값을 MR 설명에 붙인다.

- **glab api -F 로 업로드하지 않는다.** `glab api -F file=@<경로>`는 multipart 로 보내지 않아 `POST /projects/:id/uploads`가 400 을 낸다. **curl 멀티파트**(`--form "file=@<경로>"`)로 올린다.
- 토큰은 명령줄·문서·설명에 값을 직접 쓰지 않는다. 환경 변수 `GITLAB_TOKEN`이 있으면 그것을, 없으면 `glab config get token`(호스트별이면 `--host <호스트>`)으로 셸 변수에 읽어 `PRIVATE-TOKEN` 헤더로 넘긴다. 토큰을 출력하지 않는다.
- 프로젝트 ID 는 `glab mr view <번호> -F json`의 `project_id`, 호스트는 `glab config get host` 또는 origin 주소.

bash:
```bash
TOKEN="${GITLAB_TOKEN:-$(glab config get token)}"
curl --silent --fail --header "PRIVATE-TOKEN: $TOKEN" --form "file=@local/screens/OR1/UP-OR-001-정상.png" "https://<호스트>/api/v4/projects/<프로젝트 ID>/uploads"
```
PowerShell:
```powershell
$token = if ($env:GITLAB_TOKEN) { $env:GITLAB_TOKEN } else { glab config get token }
curl.exe --silent --fail --header "PRIVATE-TOKEN: $token" --form "file=@local/screens/OR1/UP-OR-001-정상.png" "https://<호스트>/api/v4/projects/<프로젝트 ID>/uploads"
```

순서: 1) 화면마다 위 명령으로 올린다 → 2) 응답 JSON 의 `markdown`(예: `![UP-OR-001-정상](/uploads/<해시>/UP-OR-001-정상.png)`)을 설명 파일의 "화면 확인" 항목에 화면 이름과 함께 붙인다 → 3) MR 이 이미 있으면 `glab mr update <번호> --description <파일 내용>`, 없으면 그 설명으로 `glab mr create`. 업로드가 실패하면(401·403·400) 설명에 "스크린샷 첨부 실패 — 확인 필요"로 남기고 사용자에게 알린다(웹 화면에서 끌어다 놓아도 된다).

## 자동 머지 예약
머지는 사람이 한다. 프로젝트 CLAUDE.md 의 "자동 머지 예약" 칸이 **명시적으로 허용**하고(칸이 없거나 "허용 안 함"이면 예약하지 않는다) 사용자가 MR 생성을 요청했을 때만 예약한다. 순서:

1. MR 을 만든 뒤 `glab mr view <번호> -F json`으로 `head_pipeline`이 생겼는지 본다(`null`이 아니고 `sha`가 `git rev-parse HEAD`와 같을 때까지 잠시 간격을 두고 다시 본다). 파이프라인이 생기기 전에 예약하면 확인할 파이프라인이 없어 바로 머지될 수 있다.
2. `glab mr merge <번호> --auto-merge --sha <HEAD 해시> --yes` (CLAUDE.md 가 정한 옵션이 있으면 그대로). `--sha`는 확인한 커밋 이후 누가 push 했으면 예약을 거부하게 한다.
3. 파이프라인이 실패하면 고치려고 다시 push 하지 않는다. 실패한 작업과 MR 주소를 사용자에게 알린다.
4. 허용이 없으면 예약하지 않고 MR 주소만 알린다.

## GitHub 갈래 (`platform: github`)
템플릿은 `.github/pull_request_template.md`(MR 템플릿과 같은 원본)이다. push 규칙은 위와 같다.

### PR 만들기
- `gh auth status --hostname github.com`으로 로그인을 확인한다. 안 돼 있으면 설명만 주고 `project-docs/guide/team-setup.md` 3장을 안내한다.
- 같은 브랜치에 열린 PR 이 있으면(`gh pr list --head <브랜치> --state open --json number,url`) 새로 만들지 않고 필요하면 `gh pr edit <번호> --body-file <파일>`.
- 만들기: `gh pr create --base <기본 브랜치> --head <브랜치> --title "<커밋 접두어 규칙 제목>" --body-file <파일>` (설명은 파일로 넘긴다. PowerShell·bash 가 같다).
- 원본 브랜치 삭제는 명령 옵션이 아니라 저장소 설정 "Automatically delete head branches"다. 꺼져 있으면 사용자에게 알린다.
- PR 주소를 알려 준다. **머지는 사람이 한다.** 체크 결과는 `gh pr checks <번호>` 또는 `gh pr view <번호> --json headRefOid,statusCheckRollup`으로 본다.

### 스크린샷
GitHub 에는 PR 첨부 업로드 공개 API 가 없다. 올리지 않는다. 설명의 "화면 확인" 항목에 "스크린샷: 웹에서 끌어다 놓기 — 확인 필요"로 두고, 사용자에게 붙일 파일 목록(`local/screens/...` 경로)을 알려 준다. 스크린샷을 저장소에 넣어 링크하지 않는다(산출물은 저장소에 두지 않는다).

### 자동 머지 예약
머지는 사람이 한다. 프로젝트 CLAUDE.md 의 "자동 머지 예약" 칸이 **명시적으로 허용**하고 사용자가 PR(MR) 생성을 요청했을 때만 예약한다. 머지 방식은 그 칸에 적힌 것(`--merge`·`--squash`·`--rebase`), 없으면 merge commit(`--merge`)이다. 아래 1~5 가운데 **하나라도 안 맞으면 예약하지 않고** PR 주소·이유·설정 방법만 알린다(필수 체크가 없는 저장소에서 `--auto`는 곧바로 머지될 수 있다).

1. 저장소 설정: `gh api repos/{owner}/{repo} --jq '{auto: .allow_auto_merge, merge: .allow_merge_commit, squash: .allow_squash_merge, rebase: .allow_rebase_merge}'` — `auto`(`allow_auto_merge`)가 true 이고 고른 머지 방식이 허용이어야 한다. 아니면 Settings > General 의 "Allow auto-merge"와 머지 방식을 안내한다.
2. 필수 체크: 기본 브랜치의 필수 체크에 `team-tdd`(생성 워크플로의 결과 모음 job)가 있어야 한다. 둘 다 본다.
   - 브랜치 보호: `gh api repos/{owner}/{repo}/branches/<기본 브랜치> --jq '.protection.required_status_checks.contexts'` (`required_status_checks`)
   - 규칙 세트: `gh api repos/{owner}/{repo}/rules/branches/<기본 브랜치> --jq '[.[] | select(.type=="required_status_checks") | .parameters.required_status_checks[].context]'`
   - 비어 있거나 `team-tdd`가 없으면 예약하지 않는다(비공개 저장소는 요금제에 따라 브랜치 보호를 못 쓴다 — 그때도 예약하지 않는다).
3. 체크 시작: `gh pr view <번호> --json headRefOid,statusCheckRollup` — `headRefOid`가 `git rev-parse HEAD`와 같고 `statusCheckRollup`에 이 SHA 의 워크플로 job 이 하나라도(보통 `changes`) 생길 때까지 간격을 두고 다시 본다. `team-tdd` 체크는 앞 job 이 모두 끝난 뒤 마지막에 생긴다. 2단계에서 필수 체크로 확인했으므로 GitHub 는 그것이 생겨 성공할 때까지 기다린다.
4. 예약: `gh pr merge <번호> --auto --merge --match-head-commit <HEAD 해시>` (`--merge` 자리에 CLAUDE.md 가 정한 방식). `--match-head-commit`은 확인한 커밋 뒤 누가 push 했으면 거부하게 한다.
5. 확인: `gh pr view <번호> --json state,autoMergeRequest` — `autoMergeRequest`가 있으면 예약됨. `state`가 `MERGED`면 GitHub 가 바로 머지한 것이다. 예약할 때 이 head 의 `team-tdd`가 이미 성공이었으면 정상이다(조건이 이미 맞으면 바로 머지한다, 결과는 "즉시 머지됨"). 그렇지 않았는데 `MERGED`면 2단계 판정이 틀린 것이니 바로 사용자에게 알린다.

1~5 결과는 PR 설명 끝이나 보고에 한 줄로 남긴다(GitLab 판의 "head_pipeline sha = HEAD" 기록과 같은 이유):
`자동 머지 확인: auto-merge 허용 예, 방식 merge 허용 예, 필수 체크 team-tdd 있음, head <8자리> 체크 시작, 예약 결과 예약됨`
(안 맞은 항목은 "아니오"·"없음"으로, 예약 결과는 "예약됨"·"즉시 머지됨(team-tdd 이미 성공)"·"예약 안 함(이유)"으로 적는다.)

체크가 실패하면 고치려고 다시 push 하지 않는다. 실패한 체크와 PR 주소를 사용자에게 알린다. 허용이 없으면 예약하지 않고 PR 주소만 알린다.
