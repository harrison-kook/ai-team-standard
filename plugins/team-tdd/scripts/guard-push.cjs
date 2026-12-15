#!/usr/bin/env node
// PreToolUse(Bash) hook: 대상 브랜치 없이 `git push`를 하는데 현재 브랜치의 upstream 이 다른 이름의 브랜치(예: origin/main)이면 막는다.
// 브랜치를 origin/<기본 브랜치>에서 --no-track 없이 만들면 upstream 이 기본 브랜치가 되어, 그냥 `git push`가 기본 브랜치로 갈 수 있다.
'use strict';

// 구현 전(스텁): 아무것도 막지 않는다.
process.exitCode = 0;
