#!/usr/bin/env node
// TDD 진행 표시 명령: new-feature 스킬이 역할 에이전트로 진행할 때 쓴다.
// 사용법: node tdd-flow.cjs start <기능ID> | end | status
//   종료 코드: 0 성공, 1 실패(이미 진행 중·git 저장소 아님 등), 2 사용법 오류
'use strict';

process.stderr.write('구현 전\n');
process.exit(1);
