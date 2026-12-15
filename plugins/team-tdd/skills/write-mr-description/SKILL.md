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
4. 결정·미결은 파일 이름으로 적는다. DB·환경변수·API·실행 방법 변화는 "다른 팀원이 알아야 할 점"에.
5. 체크리스트는 실제로 확인한 것만 체크한다. 비밀값·운영 주소·개인 연락처는 쓰지 않는다.
6. 설명은 임시 파일(세션 스크래치 폴더)에 쓴다. 저장소 안에 두지 않는다.

## MR 만들기 ("MR 만들어줘"까지 요청했을 때)
- push 는 요청 문구에 "푸시"가 있거나 따로 허락받았을 때만: `git push -u origin <브랜치>`. 대상 없는 `git push`는 쓰지 않는다(upstream 이 기본 브랜치로 잡혀 있으면 기본 브랜치로 갈 수 있다).
- `glab auth status`로 로그인을 확인한다. 안 돼 있으면 설명만 주고 `project-docs/guide/team-setup.md` 3장을 안내한다.
- 같은 브랜치에 열린 MR 이 있으면(`glab mr list --source-branch <브랜치>`) 새로 만들지 않고 필요하면 `glab mr update <번호> --description ...`.
- 만들기: `glab mr create --source-branch <브랜치> --target-branch <기본 브랜치> --title "<커밋 접두어 규칙 제목>" --description "<파일 내용>" --remove-source-branch --yes`
  - PowerShell: `$d = Get-Content <파일> -Raw -Encoding UTF8` 뒤 `--description $d`
  - bash: `--description "$(cat <파일>)"`
- MR 주소를 알려 준다. **머지는 사람이 한다.** 파이프라인 결과를 지켜봐 달라고 하면 `glab api "projects/:id/merge_requests/<번호>/pipelines"`로 확인한다.
