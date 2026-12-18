---
name: write-mr-description
description: GitLab MR 설명을 저장소 템플릿(.gitlab/merge_request_templates/Default.md)에 맞춰 쓰고, 요청하면 push 와 glab mr create 까지 한다. "MR 설명 만들어줘", "푸시하고 MR 만들어줘", "MR 설명만 써줘" 같은 요청에 호출한다.
---

# MR 설명 작성과 MR 만들기

팀원은 머지된 MR 설명으로 서로의 작업을 확인한다. 템플릿 **항목을 하나도 빼지 않는다.**

## 설명 쓰기
1. 템플릿을 읽고 항목 순서대로 채운다.
2. 사실은 커밋 로그와 `git diff <기본 브랜치>...HEAD --stat`, 이 대화에서 한 일(먼저 쓴 테스트와 결과, 확인받은 결정, 팀원이 알아야 할 점)로 확인한다.
3. **대화에 없는 내용은 지어내지 않고 "확인 필요"로 둔다.** 실행하지 않은 테스트를 통과했다고 쓰지 않는다. 실패·건너뛴 것은 그대로 밝힌다.
4. 결정·미결은 파일 이름으로 적는다. DB·API·실행 방법 변화는 "다른 팀원이 알아야 할 점"에. 새로 필수가 된 환경변수는 "새 필수 환경변수"에 이름·용도·없으면 생기는 일·알릴 대상을 적는다(값은 쓰지 않는다). 구현 뒤 `test:` 커밋과 기존 테스트 변경(대기 방식·기대값·삭제)은 "테스트"의 두 줄에 이유·근거 결정과 함께 적는다.
5. 체크리스트는 실제로 확인한 것만 체크한다. 비밀값·운영 주소·개인 연락처는 쓰지 않는다.
6. 설명은 임시 파일(세션 스크래치 폴더)에 쓴다. 저장소 안에 두지 않는다.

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
