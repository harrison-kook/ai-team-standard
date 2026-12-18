# 시험 문서(QA)

MR 마다 시험 문서 하나를 이 폴더에 남긴다. MR 리뷰에서 코드와 함께 본다. 규칙은 [../guide/qa.md](../guide/qa.md).

- 파일: `<YYYYMMDD>-<기능ID>.md` (형식은 `_template.md`. 절 제목과 표 머리글은 바꾸지 않는다)
- 초안: `node tools/tdd/qa-draft.cjs origin/<기본 브랜치>` — 새로 더한 테스트 이름으로 시험 케이스 표를 채운다. 사전조건·절차·입력·예상 결과는 사람이 다듬는다.
- 스크린샷: 핵심만 `assets/<기능ID>/` 에 둔다(화면마다 정상 1장 + 차이가 있는 상태, 한 장 500KB 이하 권장).
- 제출용 엑셀: `node tools/tdd/qa-export.cjs --version <버전>` → `local/qa-export/시험절차서-<버전>.xlsx`, `시험결과서-<버전>.xlsx`. 표지·개정 이력은 `qa-docs.json`.
- 형식만 검사: `node tools/tdd/qa-export.cjs --check`
