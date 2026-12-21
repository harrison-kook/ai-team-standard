// 새 프로젝트 생성기 테스트: 입력(화면에서 고른 값) → 만들 파일 목록
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const { catalog, validate, generate } = require('../plugins/team-tdd/scripts/new-project/generate.cjs');
const PLUGIN = path.resolve(__dirname, '../plugins/team-tdd');

const base = {
  projectName: 'order-portal',
  displayName: '주문 포털',
  overview: '주문 접수와 배송 현황을 보는 포털',
  defaultBranch: 'main',
  branchLevel: '2-3',
  idRule: '화면ID `UP-OR-001` 형식',
  db: 'postgresql',
  docs: [
    { name: '기능구성도 v0.7', purpose: '기능 목록', featureIds: true },
    { name: '요구사항정의서 v1.0', purpose: '기능 범위' },
    { name: '화면설계서 v0.3', purpose: '화면 구성·문구' },
  ],
  backend: { stack: 'none' },
  frontends: [],
};

const file = (result, p) => {
  const f = result.files.find((x) => x.path === p);
  assert.ok(f, `${p} 가 없다. 있는 것: ${result.files.map((x) => x.path).join(', ')}`);
  return f.content;
};
const has = (result, p) => result.files.some((x) => x.path === p);

test('카탈로그: 백엔드·프런트·DB 선택지와 버전 목록', () => {
  const ids = (list) => list.map((x) => x.id);
  assert.deepEqual(ids(catalog.backends), ['none', 'spring-gradle', 'egov-maven', 'aspnet', 'fastapi']);
  assert.deepEqual(ids(catalog.frontends), ['react', 'vue', 'angular', 'flutter']);
  assert.ok(ids(catalog.dbs).includes('postgresql'));
  assert.ok(ids(catalog.dbs).includes('none'));
  const spring = catalog.backends.find((b) => b.id === 'spring-gradle');
  assert.ok(spring.versions.java.length > 0 && spring.versions.boot.length > 0);
  assert.ok(spring.versions.boot.some((v) => v.startsWith('4.')), 'Spring Boot 4.x');
  assert.ok(spring.versions.boot.some((v) => v.startsWith('3.')), 'Spring Boot 3.x');
  const egov = catalog.backends.find((b) => b.id === 'egov-maven');
  assert.match(egov.label, /eGovFrame/);
  assert.ok(egov.versions.egov.includes('5.0.0'));
  assert.ok(catalog.frontends.find((f) => f.id === 'react').versions.react.length > 0);
  assert.deepEqual(catalog.frontends.find((f) => f.id === 'angular').versions.angular, ['22']);
});

test('카탈로그: 모든 백엔드·프런트 골격을 실제로 빌드·테스트해 확인했다(verified)', () => {
  const unverified = [...catalog.backends.filter((b) => b.id !== 'none'), ...catalog.frontends].filter((x) => x.verified !== true);
  assert.deepEqual(unverified.map((x) => x.id), []);
});

test('검증: 이름 형식, 백엔드·프런트 중 하나 이상, 이름·폴더 중복, 자바 패키지', () => {
  assert.match(validate({ ...base, projectName: 'Order Portal' }).join(), /프로젝트 이름/);
  assert.match(validate(base).join(), /백엔드나 프런트/);
  assert.match(
    validate({ ...base, frontends: [{ stack: 'react', name: 'web' }, { stack: 'vue', name: 'web' }] }).join(),
    /web.*중복/,
  );
  assert.match(
    validate({ ...base, backend: { stack: 'spring-gradle', basePackage: 'Com.Example-x' } }).join(),
    /패키지/,
  );
  assert.deepEqual(validate({ ...base, frontends: [{ stack: 'react', name: 'web' }] }), []);
});

test('생성: 잘못된 입력이면 오류', () => {
  assert.throws(() => generate(base), /백엔드나 프런트/);
});

test('공통 표준 파일: CLAUDE.md 채움, 문서·설정·CI·tools/tdd', () => {
  const r = generate({ ...base, frontends: [{ stack: 'react', name: 'web' }] });
  const claude = file(r, 'CLAUDE.md');
  assert.doesNotMatch(claude, /\{\{/, '채워지지 않은 자리표시자');
  assert.match(claude, /# 주문 포털/);
  assert.match(claude, /주문 접수와 배송 현황/);
  assert.match(claude, /PostgreSQL/);
  assert.match(claude, /요구사항정의서 v1\.0/);
  assert.match(claude, /화면설계서 v0\.3/);
  assert.match(claude, /feature\/<2레벨기능ID>-<3레벨번호>-<계정>-<YYMMDD>/);
  assert.match(claude, /UP-OR-001/, '추가 식별자 규칙');
  assert.match(claude, /React 18\.3\.1/);
  for (const p of [
    'project-docs/decisions/README.md',
    'project-docs/decisions/_template.md',
    'project-docs/open-issues/README.md',
    'project-docs/guide/tdd.md',
    'project-docs/guide/dev-workflow.md',
    'project-docs/guide/team-setup.md',
    '.gitlab/merge_request_templates/Default.md',
    '.claude/rules/_example.md',
    '.gitignore',
    '.gitattributes',
    'README.md',
  ]) {
    assert.ok(has(r, p), p);
  }
  assert.match(file(r, '.gitignore'), /^local\/$/m);
  assert.match(file(r, '.gitignore'), /node_modules\//);
  // 프로젝트를 만든 선택을 결정으로 남긴다
  const decision = r.files.find((f) => /^project-docs\/decisions\/\d{8}-dev-process-team-tdd\.md$/.test(f.path));
  assert.ok(decision, '결정 파일');
  assert.match(decision.content, /status: 확정/);
  assert.match(decision.content, /React 18\.3\.1/);
  // tools/tdd 는 플러그인 스크립트와 똑같다
  for (const [p, src] of [
    ['tools/tdd/check-test-isolation.cjs', 'scripts/check-test-isolation.cjs'],
    ['tools/tdd/list-docs.cjs', 'scripts/list-docs.cjs'],
    ['tools/tdd/lib/tdd-config.cjs', 'scripts/lib/tdd-config.cjs'],
  ]) {
    assert.equal(file(r, p), fs.readFileSync(path.join(PLUGIN, src), 'utf8'), p);
  }
  assert.match(file(r, '.gitlab-ci.yml'), /^web:$/m);
  assert.match(file(r, '.gitlab-ci.yml'), /^test-isolation-web:$/m);
  assert.ok(!has(r, '.claude/settings.json'), '마켓플레이스 주소가 없으면 만들지 않는다');
});

test('브랜치 규칙: 기능ID 기준, 2레벨만 / 2레벨-3레벨 선택', () => {
  assert.deepEqual(catalog.branchLevels.map((x) => x.id), ['2-3', '2']);
  const fe = [{ stack: 'react', name: 'web' }];

  const two = file(generate({ ...base, branchLevel: '2', frontends: fe }), 'CLAUDE.md');
  assert.match(two, /feature\/<기능ID>-<계정>-<YYMMDD>/);
  assert.match(two, /feature\/AN1-<계정>-261208/);
  assert.doesNotMatch(two, /-[a-z]+-\d{6}`/, '예시 계정은 사람 이름처럼 보이는 값 대신 <계정> 자리표시자');
  assert.ok(catalog.branchLevels.every((x) => /-<계정>-\d{6}/.test(x.label)), '선택지 예시도 <계정>');
  assert.match(two, /기능구성도 v0\.7/);
  assert.doesNotMatch(two, /3레벨/);

  const three = generate({ ...base, branchLevel: '2-3', frontends: fe });
  const claude = file(three, 'CLAUDE.md');
  assert.match(claude, /feature\/AN1-1-<계정>-261208/);
  assert.doesNotMatch(claude, /-[a-z]+-\d{6}`/);
  assert.match(claude, /fix\//);
  // 기능ID 의 출처 문서를 밝힌다
  assert.match(claude, /기능ID[^\n]*기능구성도 v0\.7/);
  const decision = three.files.find((f) => /dev-process-team-tdd\.md$/.test(f.path)).content;
  assert.match(decision, /<2레벨기능ID>-<3레벨번호>/);

  // 고르지 않으면 2레벨-3레벨
  const { branchLevel, ...noLevel } = base;
  assert.match(file(generate({ ...noLevel, frontends: fe }), 'CLAUDE.md'), /<3레벨번호>/);
  assert.match(validate({ ...base, branchLevel: '4', frontends: fe }).join(), /브랜치/);
});

test('기능구성도(기능ID 기준 문서)는 필수', () => {
  const fe = [{ stack: 'react', name: 'web' }];
  const withoutFeatureDoc = base.docs.filter((d) => !d.featureIds);
  assert.match(validate({ ...base, docs: withoutFeatureDoc, frontends: fe }).join(), /기능구성도/);
  assert.match(validate({ ...base, docs: [{ name: ' ', featureIds: true }], frontends: fe }).join(), /기능구성도/);
  assert.match(
    validate({ ...base, docs: [{ name: 'A', featureIds: true }, { name: 'B', featureIds: true }], frontends: fe }).join(),
    /기능구성도/,
  );
});

test('기본 브랜치가 master 면 생성 파일 어디에도 origin/main 이 남지 않는다', () => {
  const r = generate({ ...base, defaultBranch: 'master', frontends: [{ stack: 'react', name: 'web' }] });
  for (const f of r.files) {
    assert.doesNotMatch(f.content, /origin\/main\b/, f.path);
    assert.doesNotMatch(f.content, /\{\{DEFAULT_BRANCH\}\}/, f.path);
  }
  assert.match(file(r, '.gitlab/merge_request_templates/Default.md'), /check-test-isolation\.cjs origin\/master/);
  assert.match(file(r, 'project-docs/guide/tdd.md'), /check-test-isolation\.cjs origin\/master/);
  assert.match(file(r, 'project-docs/guide/team-setup.md'), /check-test-isolation\.cjs origin\/master/);
  assert.match(file(r, 'CLAUDE.md'), /master/);
});

test('카탈로그: 기본 브랜치 선택지 main·master', () => {
  assert.deepEqual(catalog.branches, ['main', 'master']);
});

test('플러그인 공통 규칙·스크립트에 기본 브랜치 이름(origin/main)을 고정하지 않는다', () => {
  for (const p of ['rules/core.md', 'scripts/check-test-isolation.cjs']) {
    assert.doesNotMatch(fs.readFileSync(path.join(PLUGIN, p), 'utf8'), /origin\/main\b/, p);
  }
});

test('마켓플레이스 주소가 있으면 .claude/settings.json 에 넣는다', () => {
  const r = generate({ ...base, marketplaceUrl: 'https://git.example.com/std/ai-team-standard.git', frontends: [{ stack: 'react', name: 'web' }] });
  const s = JSON.parse(file(r, '.claude/settings.json'));
  assert.equal(s.extraKnownMarketplaces['ai-team-standard'].source.url, 'https://git.example.com/std/ai-team-standard.git');
  assert.equal(s.enabledPlugins['team-tdd@ai-team-standard'], true);
});

test('Spring Boot(Gradle): 빌드 파일·예시 코드·테스트, 프로필, Gradle wrapper 후처리', () => {
  const r = generate({
    ...base,
    backend: { stack: 'spring-gradle', basePackage: 'com.example.order', java: '21', boot: '4.2.0' },
  });
  const gradle = file(r, 'backend/build.gradle');
  assert.match(gradle, /id 'org\.springframework\.boot' version '4\.2\.0'/);
  assert.match(gradle, /JavaLanguageVersion\.of\(21\)/);
  assert.match(gradle, /spring-boot-starter-webmvc'/);
  assert.match(gradle, /spring-boot-starter-webmvc-test'/);
  assert.match(gradle, /group = 'com\.example\.order'/, 'B-6: 마지막 칸(order)이 프로젝트 이름(orderportal)이 아니면 패키지 전체');
  assert.match(file(r, 'backend/settings.gradle'), /rootProject\.name = 'order-portal'/);
  assert.match(file(r, 'backend/src/main/java/com/example/order/Application.java'), /^package com\.example\.order;/m);
  assert.match(file(r, 'backend/src/main/java/com/example/order/HealthController.java'), /\/api\/health/);
  assert.match(file(r, 'backend/src/test/java/com/example/order/HealthControllerTest.java'), /MockMvc/);
  assert.match(file(r, 'backend/src/main/resources/application.yml'), /order-portal/);

  const cfg = JSON.parse(file(r, 'tdd.config.json'));
  const p = cfg.profiles.find((x) => x.name === 'backend');
  assert.equal(p.preset, 'java-gradle');
  assert.equal(p.dir, 'backend');
  assert.deepEqual(p.main, ['backend/src/main/**']);
  assert.deepEqual(p.test, ['backend/src/test/**']);
  assert.deepEqual(p.classRoots, ['backend/src/test/java/']);
  assert.equal(p.ciImage, 'eclipse-temurin:21-jdk');
  assert.ok(r.postSteps.some((s) => s.kind === 'gradle-wrapper' && s.dir === 'backend' && s.version === '9.9.2'));
  assert.match(file(r, '.gitlab-ci.yml'), /image: eclipse-temurin:21-jdk/);
});

test('Spring Boot 3.x(Gradle): web 스타터와 Boot 3 테스트 패키지', () => {
  // DB 없음: 예시 테스트는 @SpringBootTest + @AutoConfigureMockMvc(DB 를 고르면 @WebMvcTest, A-4 테스트)
  const r = generate({ ...base, db: 'none', backend: { stack: 'spring-gradle', basePackage: 'com.example.order', java: '21', boot: '3.5.16' } });
  const gradle = file(r, 'backend/build.gradle');
  assert.match(gradle, /id 'org\.springframework\.boot' version '3\.5\.16'/);
  assert.match(gradle, /spring-boot-starter-web'/);
  assert.match(gradle, /spring-boot-starter-test'/);
  assert.doesNotMatch(gradle, /spring-boot-starter-webmvc/);
  const t = file(r, 'backend/src/test/java/com/example/order/HealthControllerTest.java');
  assert.match(t, /import org\.springframework\.boot\.test\.autoconfigure\.web\.servlet\.AutoConfigureMockMvc;/);
  assert.ok(r.postSteps.some((s) => s.kind === 'gradle-wrapper' && s.dir === 'backend'));
  assert.match(file(r, 'CLAUDE.md'), /Spring Boot 3\.5\.16/);
});

test('eGovFrame(Maven): eGovFrame 부모 POM·저장소·실행환경, 기본 패키지 egovframework, mvn 명령', () => {
  const r = generate({ ...base, db: 'none', backend: { stack: 'egov-maven', egov: '5.0.0', java: '17' } });
  const pom = file(r, 'backend/pom.xml');
  assert.match(pom, /<groupId>org\.egovframe\.boot<\/groupId>\s*<artifactId>egovframe-boot-starter-parent<\/artifactId>\s*<version>5\.0\.0<\/version>/);
  assert.match(pom, /https:\/\/maven\.egovframe\.go\.kr\/maven\//);
  assert.match(pom, /egovframe-rte-fdl-cmmn/);
  assert.match(pom, /egovframe-rte-ptl-mvc/);
  assert.match(pom, /spring-boot-starter-web</);
  assert.match(pom, /<java\.version>17<\/java\.version>/);
  // eGovFrame 관례: 기본 패키지 egovframework.<이름>
  assert.ok(has(r, 'backend/src/main/java/egovframework/orderportal/Application.java'));
  assert.match(
    file(r, 'backend/src/test/java/egovframework/orderportal/HealthControllerTest.java'),
    /org\.springframework\.boot\.test\.autoconfigure\.web\.servlet\.AutoConfigureMockMvc/,
  );
  const p = JSON.parse(file(r, 'tdd.config.json')).profiles[0];
  assert.equal(p.preset, 'java-maven');
  assert.match(p.testCommand, /^mvn /);
  assert.match(p.red, /^mvn /);
  assert.equal(p.ciImage, 'maven:3.9-eclipse-temurin-17');
  const claude = file(r, 'CLAUDE.md');
  assert.match(claude, /eGovFrame 5\.0\.0/);
  assert.match(claude, /Spring Boot 3\.5/);
});

test('eGovFrame: 패키지를 직접 주면 그대로 쓴다', () => {
  const r = generate({ ...base, backend: { stack: 'egov-maven', basePackage: 'egovframework.order' } });
  assert.ok(has(r, 'backend/src/main/java/egovframework/order/Application.java'));
});

test('ASP.NET Core: 앱·테스트 프로젝트, 대상 프레임워크, SDK 이미지', () => {
  const r = generate({ ...base, backend: { stack: 'aspnet', dotnet: '8' } });
  assert.match(file(r, 'backend/src/OrderPortal.Api/OrderPortal.Api.csproj'), /<TargetFramework>net8\.0<\/TargetFramework>/);
  assert.match(file(r, 'backend/src/OrderPortal.Api/Program.cs'), /\/api\/health/);
  const testProj = file(r, 'backend/tests/OrderPortal.Api.Tests/OrderPortal.Api.Tests.csproj');
  assert.match(testProj, /Microsoft\.AspNetCore\.Mvc\.Testing/);
  assert.match(testProj, /ProjectReference/);
  assert.match(file(r, 'backend/tests/OrderPortal.Api.Tests/HealthTests.cs'), /WebApplicationFactory/);
  assert.ok(has(r, 'backend/OrderPortal.sln') || has(r, 'backend/OrderPortal.slnx'));
  const p = JSON.parse(file(r, 'tdd.config.json')).profiles[0];
  assert.equal(p.preset, 'dotnet');
  assert.equal(p.ciImage, 'mcr.microsoft.com/dotnet/sdk:8.0');
  assert.deepEqual(p.main, ['backend/src/**']);
});

test('FastAPI: 앱·테스트·requirements, 패키지 경로, Python 이미지', () => {
  const r = generate({ ...base, backend: { stack: 'fastapi', python: '3.12' } });
  assert.match(file(r, 'backend/app/main.py'), /\/api\/health/);
  assert.match(file(r, 'backend/tests/test_health.py'), /TestClient/);
  assert.match(file(r, 'backend/requirements.txt'), /fastapi/);
  assert.match(file(r, 'backend/requirements.txt'), /pytest/);
  const p = JSON.parse(file(r, 'tdd.config.json')).profiles[0];
  assert.deepEqual(p.main, ['backend/app/**/*.py']);
  assert.equal(p.ciImage, 'python:3.12');
});

test('React·Vue: package.json 버전, Vitest 예시 테스트, Node 이미지', () => {
  const r = generate({
    ...base,
    node: '22',
    frontends: [
      { stack: 'react', name: 'admin', react: '18.3.1' },
      { stack: 'vue', name: 'user' },
    ],
  });
  const react = JSON.parse(file(r, 'frontend/admin/package.json'));
  assert.equal(react.dependencies.react, '18.3.1');
  assert.equal(react.scripts.test, 'vitest run');
  assert.ok(react.devDependencies.vitest);
  assert.match(file(r, 'frontend/admin/src/App.test.jsx'), /render/);
  assert.ok(has(r, 'frontend/admin/index.html'));
  assert.ok(has(r, 'frontend/admin/vite.config.js'));
  const vue = JSON.parse(file(r, 'frontend/user/package.json'));
  assert.ok(vue.dependencies.vue);
  assert.ok(vue.devDependencies['@vue/test-utils']);
  assert.match(file(r, 'frontend/user/src/App.test.js'), /mount/);
  const cfg = JSON.parse(file(r, 'tdd.config.json'));
  assert.deepEqual(cfg.profiles.map((p) => [p.name, p.dir, p.preset, p.ciImage]), [
    ['admin', 'frontend/admin', 'js-vitest', 'node:22'],
    ['user', 'frontend/user', 'js-vitest', 'node:22'],
  ]);
  assert.deepEqual(cfg.profiles[0].main, ['frontend/admin/src/**']);
  assert.ok(cfg.profiles[0].test.every((g) => g.startsWith('frontend/admin/')));
});

test('Angular: 최소 골격(Angular 22, unit-test 빌더 + Vitest), angular-vitest 프로필, Node 이미지', () => {
  const r = generate({ ...base, node: '24', frontends: [{ stack: 'angular', name: 'console' }] });
  assert.ok(!has(r, 'frontend/console/README.md'), '공식 생성기 안내 README 대신 골격을 만든다');
  const pkg = JSON.parse(file(r, 'frontend/console/package.json'));
  assert.match(pkg.dependencies['@angular/core'], /^\^22\./);
  assert.ok(pkg.devDependencies['@angular/build']);
  assert.ok(pkg.devDependencies['@angular/cli']);
  assert.ok(pkg.devDependencies.vitest);
  assert.ok(pkg.devDependencies.jsdom);
  assert.equal(pkg.devDependencies.karma, undefined);
  const ng = JSON.parse(file(r, 'frontend/console/angular.json'));
  const project = Object.values(ng.projects)[0];
  assert.equal(project.architect.build.builder, '@angular/build:application');
  assert.equal(project.architect.test.builder, '@angular/build:unit-test');
  assert.match(file(r, 'frontend/console/src/main.ts'), /bootstrapApplication/);
  assert.match(file(r, 'frontend/console/src/app/app.ts'), /주문 포털/);
  assert.match(file(r, 'frontend/console/src/app/app.spec.ts'), /TestBed/);
  assert.match(file(r, 'frontend/console/tsconfig.spec.json'), /vitest\/globals/);
  const p = JSON.parse(file(r, 'tdd.config.json')).profiles[0];
  assert.equal(p.preset, 'angular-vitest');
  assert.equal(p.ciImage, 'node:24');
  assert.doesNotMatch(p.testCommand, /ChromeHeadless/);
  assert.match(p.buildCommand, /ng test/, 'CI 빌드 작업에서 테스트도 돈다');
  assert.match(p.buildCommand, /ng build/);
  assert.doesNotMatch(file(r, '.gitlab-ci.yml'), /chromium/, 'jsdom 으로 테스트해 브라우저를 설치하지 않는다');
  assert.match(file(r, 'CLAUDE.md'), /Angular 22/);
});

test('Flutter: pubspec·위젯 테스트, flutter 프로필', () => {
  const r = generate({ ...base, frontends: [{ stack: 'flutter', name: 'mobile' }] });
  assert.match(file(r, 'frontend/mobile/pubspec.yaml'), /flutter_test/);
  assert.match(file(r, 'frontend/mobile/test/app_test.dart'), /testWidgets/);
  assert.equal(JSON.parse(file(r, 'tdd.config.json')).profiles[0].preset, 'flutter');
});

test('확인한 스택만 고르면 결과에 미검증 안내가 없다', () => {
  const r = generate({
    ...base,
    backend: { stack: 'aspnet' },
    frontends: [{ stack: 'angular', name: 'console' }, { stack: 'flutter', name: 'mobile' }, { stack: 'react', name: 'web' }],
  });
  assert.doesNotMatch(r.notes.join('\n'), /확인하지 않았|공식 생성기/);
  const r2 = generate({ ...base, backend: { stack: 'fastapi' } });
  assert.doesNotMatch(r2.notes.join('\n'), /확인하지 않았/);
});

test('원본 기준 문서 자리: project-docs/specs/README.md 를 만들고 CLAUDE.md 기준 문서 부분에 위치를 적는다', () => {
  const r = generate({ ...base, frontends: [{ stack: 'react', name: 'web' }] });
  const readme = file(r, 'project-docs/specs/README.md');
  assert.match(readme, /기능구성도/, '무엇을 넣는지 예를 든다');
  assert.match(readme, /원본/);
  assert.match(readme, /큰 파일/, '큰 바이너리 파일은 어떻게 하는지 안내');
  // 템플릿 그대로(init-project 와 같은 파일)
  assert.equal(readme, fs.readFileSync(path.join(PLUGIN, 'templates/project-docs/specs/README.md'), 'utf8'));
  const claude = file(r, 'CLAUDE.md');
  const section = claude.split(/^## /m).find((s) => s.startsWith('기준 문서'));
  assert.ok(section, 'CLAUDE.md 에 기준 문서 부분이 있다');
  assert.match(section, /project-docs\/specs\//, '기준 문서 부분에 원본 파일 위치');
  assert.match(section, /기능구성도 v0\.7/, '우선순위 목록은 그대로');
  // 프로젝트 README 에서도 찾을 수 있다
  assert.match(file(r, 'README.md'), /project-docs\/specs\//);
});

test('init-project 도 같은 구조: 템플릿 CLAUDE.md 에 specs 위치, 스킬이 specs/README.md 를 만든다', () => {
  const tpl = fs.readFileSync(path.join(PLUGIN, 'templates/CLAUDE.md'), 'utf8');
  const section = tpl.split(/^## /m).find((s) => s.startsWith('기준 문서'));
  assert.match(section, /project-docs\/specs\//);
  const skill = fs.readFileSync(path.join(PLUGIN, 'skills/init-project/SKILL.md'), 'utf8');
  assert.match(skill, /project-docs\/specs\/README\.md/);
});

test('CLAUDE.md: 플러그인이 로드되지 않은 세션이면 알리고 설치 안내로 보낸다(스킬을 흉내 내지 않는다)', () => {
  const md = file(generate({ ...base, frontends: [{ stack: 'react', name: 'web' }] }), 'CLAUDE.md');
  assert.match(md, /팀 공통 규칙 \(team-tdd 플러그인\)/, '로드 여부를 알아보는 표시(세션 시작 맥락의 제목)');
  assert.match(md, /`team-tdd:` 스킬/);
  assert.match(md, /사용자에게 알린다/);
  assert.match(md, /project-docs\/guide\/team-setup\.md/);
});

test('team-setup.md: 어느 세션에서나 되는 명령으로 설치하고 확인한다(마켓플레이스 주소를 채운다)', () => {
  const url = 'https://git.example.com/std/ai-team-standard.git';
  const withUrl = file(generate({ ...base, marketplaceUrl: url, frontends: [{ stack: 'react', name: 'web' }] }), 'project-docs/guide/team-setup.md');
  assert.ok(withUrl.includes(`claude plugin marketplace add ${url}`));
  assert.match(withUrl, /claude plugin install team-tdd@ai-team-standard/);
  assert.match(withUrl, /claude plugin list/);
  assert.match(withUrl, /--plugin-dir/, '설치 전 임시로 쓰는 법');
  assert.doesNotMatch(withUrl, /\{\{/);

  const noUrl = file(generate({ ...base, frontends: [{ stack: 'react', name: 'web' }] }), 'project-docs/guide/team-setup.md');
  assert.match(noUrl, /claude plugin marketplace add <마켓플레이스 Git 주소>/);
  assert.doesNotMatch(noUrl, /\{\{/);
});

test('보안: 화면에서 넣은 마켓플레이스 주소의 계정·토큰은 생성 파일 어디에도 남지 않는다', () => {
  const secrets = ['s3cr3t-tok', 'p@ss', 'qtok-999'];
  for (const marketplaceUrl of [
    'https://acct:s3cr3t-tok@git.example.com/std/ai-team-standard.git',
    'https://acct:p@ss@git.example.com/std/ai-team-standard.git',
    'ssh://acct:s3cr3t-tok@git.example.com/std/ai-team-standard.git',
    'https://git.example.com/std/ai-team-standard.git?private_token=qtok-999',
  ]) {
    const input = { ...base, marketplaceUrl, frontends: [{ stack: 'react', name: 'web' }] };
    assert.deepEqual(validate(input), []);
    const r = generate(input);
    for (const f of r.files) {
      const text = typeof f.content === 'string' ? f.content : String(f.content);
      for (const s of secrets) assert.ok(!text.includes(s), `${f.path} 에 ${s} 가 남았다 (${marketplaceUrl})`);
    }
    for (const s of secrets) {
      assert.ok(!JSON.stringify(r.postSteps).includes(s), 'postSteps');
      assert.ok(!r.options.marketplaceUrl.includes(s), 'options');
    }
    assert.match(file(r, '.claude/settings.json'), /git\.example\.com\/std\/ai-team-standard\.git/);
    assert.ok(r.notes.some((n) => /계정·토큰을 지웠/.test(n)), '지웠다는 안내');
  }
});

test('.claude/settings.json 의 주소는 JSON 으로 이스케이프한다(역슬래시가 든 로컬 경로)', () => {
  const marketplaceUrl = 'C:\\std\\ai-team-standard';
  const r = generate({ ...base, marketplaceUrl, frontends: [{ stack: 'react', name: 'web' }] });
  const settings = JSON.parse(file(r, '.claude/settings.json'));
  assert.equal(settings.extraKnownMarketplaces['ai-team-standard'].source.url, marketplaceUrl);
});

test('init-project: 마켓플레이스 주소의 계정·토큰을 지우고 제안, tdd.config.json 의 최상위 ci.variables 예외', () => {
  const skill = fs.readFileSync(path.join(PLUGIN, 'skills/init-project/SKILL.md'), 'utf8');
  const step7 = skill.split('\n').find((l) => l.startsWith('7. 마켓플레이스 주소'));
  assert.match(step7, /계정·토큰이 있으면 지우고 제안/);
  const sec4 = skill.split('## 4. tdd.config.json')[1].split('\n## ')[0];
  assert.match(sec4, /최상위 `ci\.variables`/);
});

test('생성: 프로필마다 로컬 실행 명령(run)을 넣고 CLAUDE.md 표에 실행 열을 둔다', () => {
  const expected = {
    'spring-gradle': './gradlew bootRun',
    'egov-maven': 'mvn spring-boot:run',
    aspnet: 'dotnet run --project src/OrderPortal.Api',
    fastapi: 'python -m uvicorn app.main:app --reload',
  };
  for (const [stack, run] of Object.entries(expected)) {
    const r = generate({ ...base, backend: { stack } });
    const p = JSON.parse(file(r, 'tdd.config.json')).profiles.find((x) => x.name === 'backend');
    assert.equal(p.run, run, stack);
    assert.equal(p.run.split(' ')[0], p.testCommand.split(' ')[0], `${stack}: run 과 testCommand 의 실행 파일이 같아야 한다`);
  }
  const fe = { react: 'npm run dev', vue: 'npm run dev', angular: 'npm start', flutter: 'flutter run' };
  for (const [stack, run] of Object.entries(fe)) {
    const r = generate({ ...base, frontends: [{ stack, name: 'web' }] });
    assert.equal(JSON.parse(file(r, 'tdd.config.json')).profiles[0].run, run, stack);
  }
  const r = generate({ ...base, backend: { stack: 'spring-gradle' }, frontends: [{ stack: 'react', name: 'web' }] });
  const md = file(r, 'CLAUDE.md');
  assert.match(md, /\| 프로필 \| 폴더 \| 테스트 \| 빌드\(CI\) \| 실행 \|/);
  assert.match(md, /\| backend \| `backend` \|.*\| `\.\/gradlew bootRun` \|/);
  assert.match(md, /\| web \| .*\| `npm run dev` \|/);
});

// ---------- v0.7.0 P1-3. 프런트 개발 서버의 /api 프록시 ----------

const { apiProxyTarget } = require('../plugins/team-tdd/scripts/new-project/skeletons.cjs');
const BACKEND_PORTS = { 'spring-gradle': 8080, 'egov-maven': 8080, aspnet: 5000, fastapi: 8000 };

test('카탈로그: 백엔드마다 로컬 실행 기본 포트(port)', () => {
  for (const [id, port] of Object.entries(BACKEND_PORTS)) {
    assert.equal(catalog.backends.find((b) => b.id === id).port, port, id);
  }
});

test('apiProxyTarget: 백엔드 포트로 http://localhost:<포트>, 백엔드가 없으면 빈 값', () => {
  assert.equal(apiProxyTarget({ backend: { stack: 'fastapi', port: 8000 } }), 'http://localhost:8000');
  assert.equal(apiProxyTarget({ backend: { stack: 'none' } }), '');
  assert.equal(apiProxyTarget({}), '');
});

test('React·Vue: vite.config.js 의 개발 서버가 /api 를 BACKEND_URL(없으면 고른 백엔드 포트)로 넘긴다', () => {
  for (const [stack, port] of Object.entries(BACKEND_PORTS)) {
    const r = generate({ ...base, backend: { stack }, frontends: [{ stack: 'react', name: 'admin' }, { stack: 'vue', name: 'user' }] });
    for (const app of ['admin', 'user']) {
      const cfg = file(r, `frontend/${app}/vite.config.js`);
      assert.match(cfg, /server:\s*\{\s*proxy:\s*\{\s*'\/api':\s*process\.env\.BACKEND_URL \|\| 'http:\/\/localhost:(\d+)'/, `${stack}/${app}`);
      assert.equal(cfg.match(/localhost:(\d+)/)[1], String(port), `${stack}/${app}`);
      assert.match(cfg, /test:\s*\{\s*environment:\s*'jsdom'/, '테스트 설정은 그대로');
    }
  }
});

test('React·Vue: 백엔드가 없으면 프록시를 넣지 않는다', () => {
  const r = generate({ ...base, frontends: [{ stack: 'react', name: 'web' }] });
  assert.doesNotMatch(file(r, 'frontend/web/vite.config.js'), /proxy/);
});

test('Angular: proxy.conf.cjs 와 serve 의 proxyConfig 로 /api 를 BACKEND_URL(없으면 백엔드 포트)로 넘긴다', () => {
  const r = generate({ ...base, backend: { stack: 'aspnet' }, frontends: [{ stack: 'angular', name: 'console' }] });
  assert.ok(!has(r, 'frontend/console/proxy.conf.json'), '환경변수를 읽도록 JSON 대신 JS 설정');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ng-proxy-'));
  const f = path.join(tmp, 'proxy.conf.cjs');
  fs.writeFileSync(f, file(r, 'frontend/console/proxy.conf.cjs'));
  const load = (env) => {
    const saved = process.env.BACKEND_URL;
    if (env === undefined) delete process.env.BACKEND_URL;
    else process.env.BACKEND_URL = env;
    try {
      delete require.cache[require.resolve(f)];
      return require(f);
    } finally {
      if (saved === undefined) delete process.env.BACKEND_URL;
      else process.env.BACKEND_URL = saved;
    }
  };
  assert.equal(load(undefined)['/api'].target, 'http://localhost:5000');
  assert.equal(load(undefined)['/api'].secure, false);
  assert.equal(load('http://localhost:5100')['/api'].target, 'http://localhost:5100');
  const ng = JSON.parse(file(r, 'frontend/console/angular.json'));
  assert.equal(Object.values(ng.projects)[0].architect.serve.options.proxyConfig, 'proxy.conf.cjs');
  const none = generate({ ...base, frontends: [{ stack: 'angular', name: 'console' }] });
  assert.ok(!has(none, 'frontend/console/proxy.conf.cjs'));
});

test('생성 안내: 프런트 /api 프록시가 가리키는 백엔드 포트와 바꿀 곳을 알린다', () => {
  const r = generate({ ...base, backend: { stack: 'spring-gradle' }, frontends: [{ stack: 'react', name: 'web' }] });
  assert.ok(r.notes.some((n) => /\/api/.test(n) && /8080/.test(n) && /vite\.config\.js/.test(n)), r.notes.join('\n'));
  assert.ok(r.notes.some((n) => /BACKEND_URL/.test(n)), '다른 포트로 띄울 때 쓰는 환경변수');
  const md = file(r, 'CLAUDE.md');
  assert.match(md, /\/api/);
  assert.match(md, /localhost:8080/);
  assert.match(md, /BACKEND_URL=http:\/\/localhost:<포트>/);
});

// ---------- v0.7.0 P1-4. 브랜치 이름: 2레벨 ID 브랜치, 점↔하이픈, 기능ID 없는 공통 작업 ----------

test('브랜치 규칙: 2레벨-3레벨이면 여러 3레벨을 덮는 2레벨 ID 브랜치와 점(.)→하이픈(-) 변환을 적는다', () => {
  const fe = [{ stack: 'react', name: 'web' }];
  const r = generate({ ...base, branchLevel: '2-3', frontends: fe });
  const rule = file(r, 'CLAUDE.md').split('\n').filter((l) => /브랜치 이름|^  /.test(l)).join('\n');
  assert.match(rule, /feature\/AN1-<계정>-261208/, '2레벨 ID 브랜치 예');
  assert.match(rule, /3레벨 여러 개/);
  assert.match(rule, /점\(\.\)/);
  assert.match(rule, /하이픈\(-\)/);
  assert.match(rule, /`AN1\.1` → `feature\/AN1-1-<계정>-261208`/);
  const decision = r.files.find((f) => /dev-process-team-tdd\.md$/.test(f.path)).content;
  assert.match(decision, /3레벨 여러 개/);
});

test('브랜치 규칙: 기능ID 없는 공통 작업은 feature/common-<영문>-<계정>-<YYMMDD>', () => {
  for (const branchLevel of ['2', '2-3']) {
    const md = file(generate({ ...base, branchLevel, frontends: [{ stack: 'react', name: 'web' }] }), 'CLAUDE.md');
    assert.match(md, /기능ID 가 없는 공통 작업/, branchLevel);
    assert.match(md, /feature\/common-<짧은 영문>-<계정>-<YYMMDD>/, branchLevel);
    assert.match(md, /feature\/common-layout-<계정>-261208/, branchLevel);
  }
});

// ---------- v0.8.0 보충: CLAUDE.md 자동 머지 허용 칸 ----------

test('CLAUDE.md 자동 머지 칸: 기본은 허용 안 함, autoMerge "pipeline" 이면 파이프라인 성공 조건(--sha)으로 예약 허용', () => {
  assert.deepEqual(catalog.autoMerge.map((x) => x.id), ['off', 'pipeline']);
  const off = file(generate({ ...base, frontends: [{ stack: 'react', name: 'web' }] }), 'CLAUDE.md');
  const line = off.split('\n').find((l) => /자동 머지 예약/.test(l));
  assert.ok(line, off);
  assert.match(line, /허용 안 함/);
  assert.doesNotMatch(off, /\{\{AUTO_MERGE\}\}/);
  const on = file(generate({ ...base, autoMerge: 'pipeline', frontends: [{ stack: 'react', name: 'web' }] }), 'CLAUDE.md');
  const onLine = on.split('\n').find((l) => /자동 머지 예약/.test(l));
  assert.match(onLine, /허용/);
  assert.match(onLine, /--auto-merge --sha/);
  assert.match(onLine, /사용자가 MR 생성을 요청/);
  assert.ok(validate({ ...base, autoMerge: 'always', frontends: [{ stack: 'react', name: 'web' }] }).some((e) => /자동 머지/.test(e)));
});

test('생성 화면: 협업 규칙에 자동 머지 선택지가 있고 입력에 autoMerge 를 넣는다', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../plugins/team-tdd/scripts/new-project/ui.html'), 'utf8');
  assert.match(html, /<select id="autoMerge">/);
  assert.match(html, /o\.autoMerge = \$\('autoMerge'\)\.value/);
  assert.match(html, /options\(\$\('autoMerge'\), catalog\.autoMerge\)/);
});

test('생성 tdd.config: eGovFrame(mvn) clean 은 mvn, Gradle 은 clean 없음, 프런트(JS)는 isolation.requirePaths', () => {
  const egov = JSON.parse(file(generate({ ...base, backend: { stack: 'egov-maven', egov: '5.0.0', java: '17' } }), 'tdd.config.json')).profiles[0];
  assert.equal(egov.clean, 'mvn -q clean');
  const gradle = JSON.parse(file(generate({ ...base, backend: { stack: 'spring-gradle' } }), 'tdd.config.json')).profiles[0];
  assert.equal(gradle.clean, undefined);
  const web = JSON.parse(file(generate({ ...base, frontends: [{ stack: 'react', name: 'web' }] }), 'tdd.config.json')).profiles.find((p) => p.name === 'web');
  assert.deepEqual(web.isolation, { requirePaths: ['node_modules'] });
});

// ── 저장소 플랫폼(GitLab·GitHub) ──
const { generate: genGithub } = require('../plugins/team-tdd/scripts/gen-github-actions.cjs');

test('카탈로그: 저장소 플랫폼 gitlab(기본)·github, 다른 값은 검증 오류', () => {
  assert.deepEqual(catalog.platforms.map((x) => x.id), ['gitlab', 'github']);
  assert.ok(validate({ ...base, platform: 'bitbucket', frontends: [{ stack: 'react', name: 'web' }] }).some((e) => /플랫폼/.test(e)));
  assert.deepEqual(validate({ ...base, platform: 'github', frontends: [{ stack: 'react', name: 'web' }] }), []);
});

test('GitHub: .github 워크플로·PR 템플릿을 만들고 .gitlab 파일은 만들지 않는다, tdd.config 에 platform', () => {
  const input = { ...base, defaultBranch: 'master', frontends: [{ stack: 'react', name: 'web' }] };
  const gh = generate({ ...input, platform: 'github' });
  const gl = generate(input);
  assert.ok(!gh.files.some((f) => f.path.startsWith('.gitlab')), gh.files.map((f) => f.path).join(', '));
  const config = JSON.parse(file(gh, 'tdd.config.json'));
  assert.equal(config.platform, 'github');
  assert.equal(file(gh, '.github/workflows/team-tdd.yml'), genGithub(config, { defaultBranch: 'master' }));
  assert.match(file(gh, '.github/workflows/team-tdd.yml'), /changed-profiles\.cjs/);
  // PR 템플릿은 MR 템플릿과 같은 원본(두 벌 두지 않는다)
  assert.equal(file(gh, '.github/pull_request_template.md'), file(gl, '.gitlab/merge_request_templates/Default.md'));
  // GitLab(기본)은 지금 그대로: platform 키 없음, .github 없음
  assert.equal(JSON.parse(file(gl, 'tdd.config.json')).platform, undefined);
  assert.ok(!gl.files.some((f) => f.path.startsWith('.github')));
  assert.ok(has(gl, '.gitlab-ci.yml'));
});

test('tools/tdd: 바뀐 프로필 판정 스크립트(changed-profiles.cjs)도 플러그인과 똑같이 복사한다', () => {
  for (const platform of ['gitlab', 'github']) {
    const r = generate({ ...base, platform, frontends: [{ stack: 'react', name: 'web' }] });
    assert.equal(file(r, 'tools/tdd/changed-profiles.cjs'), fs.readFileSync(path.join(PLUGIN, 'scripts/changed-profiles.cjs'), 'utf8'), platform);
    assert.match(file(r, 'tools/tdd/README.md'), /changed-profiles\.cjs/);
  }
});

test('GitHub: CLAUDE.md 저장소 플랫폼 줄·계정·자동 머지(gh --match-head-commit) 문구, README 는 gh', () => {
  const input = { ...base, frontends: [{ stack: 'react', name: 'web' }] };
  const ghOff = file(generate({ ...input, platform: 'github' }), 'CLAUDE.md');
  assert.doesNotMatch(ghOff, /\{\{/);
  const platformLine = (s) => s.split('\n').find((l) => /저장소 플랫폼/.test(l));
  assert.match(platformLine(ghOff), /GitHub/);
  assert.match(platformLine(ghOff), /PR/);
  assert.match(platformLine(ghOff), /`gh`/);
  assert.match(platformLine(file(generate(input), 'CLAUDE.md')), /GitLab.*`glab`/);
  assert.match(ghOff, /계정은 GitHub 계정/);
  assert.doesNotMatch(ghOff, /glab/);
  const on = file(generate({ ...input, platform: 'github', autoMerge: 'pipeline' }), 'CLAUDE.md');
  const line = on.split('\n').find((l) => /자동 머지 예약/.test(l));
  assert.match(line, /gh pr merge <번호> --auto --merge --match-head-commit <HEAD 해시>/);
  assert.match(line, /사용자가 PR 생성을 요청/);
  assert.match(line, /team-tdd/, '필수 체크 이름');
  assert.match(line, /예약하지 않고/, '저장소 설정이 안 맞으면 예약하지 않는다');
  assert.doesNotMatch(line, /glab/);
  // GitLab 문구는 그대로
  assert.match(file(generate({ ...input, autoMerge: 'pipeline' }), 'CLAUDE.md'), /glab mr merge <번호> --auto-merge --sha/);
  const readme = file(generate({ ...input, platform: 'github' }), 'README.md');
  assert.match(readme, /gh/);
  assert.doesNotMatch(readme, /glab/);
});

test('GitHub: 결정 파일 영향에 워크플로 파일, 생성 안내에 필수 체크 team-tdd 와 workflow 권한', () => {
  const r = generate({ ...base, platform: 'github', frontends: [{ stack: 'react', name: 'web' }] });
  const decision = r.files.find((f) => /^project-docs\/decisions\/\d{8}-dev-process-team-tdd\.md$/.test(f.path)).content;
  assert.match(decision, /\.github\/workflows\/team-tdd\.yml/);
  assert.doesNotMatch(decision, /\.gitlab-ci\.yml/);
  assert.match(decision, /저장소 플랫폼: GitHub/);
  const notes = r.notes.join('\n');
  assert.match(notes, /필수 체크.*team-tdd/);
  assert.match(notes, /gh auth refresh -s workflow/);
  assert.doesNotMatch(generate({ ...base, frontends: [{ stack: 'react', name: 'web' }] }).notes.join('\n'), /gh auth/);
});

test('템플릿 CLAUDE.md: 협업 규칙에 저장소 플랫폼 자리({{PLATFORM}})', () => {
  assert.match(fs.readFileSync(path.join(PLUGIN, 'templates/CLAUDE.md'), 'utf8'), /^- 저장소 플랫폼: \{\{PLATFORM\}\}$/m);
});

test('생성 화면: 저장소 플랫폼 선택지가 있고 입력에 platform 을 넣는다', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../plugins/team-tdd/scripts/new-project/ui.html'), 'utf8');
  assert.match(html, /<select id="platform">/);
  assert.match(html, /o\.platform = \$\('platform'\)\.value/);
  assert.match(html, /options\(\$\('platform'\), catalog\.platforms\)/);
  assert.match(html, /remoteHint\(/, '만든 뒤 안내 문구는 플랫폼별(ui-logic remoteHint)');
  assert.doesNotMatch(html, /GitLab 원격 저장소는 직접 만들어/);
});

test('A-3(QA M3): 프런트(JS)가 있으면 생성 안내에 생성기가 첫 커밋 전 package-lock.json 을 만든다고 적고, 그 단계가 실패했을 때 할 일을 적는다', () => {
  const notes = generate({ ...base, frontends: [{ stack: 'react', name: 'web' }] }).notes.join('\n');
  assert.match(notes, /npm install --package-lock-only/);
  assert.match(notes, /package-lock\.json/);
  assert.match(notes, /실패/);
  assert.doesNotMatch(notes, /만든 뒤 테스트를 돌려 본다/, 'lock 은 테스트 돌려 보기 칸과 상관없다');
  assert.match(notes, /frontend\/web/);
  assert.doesNotMatch(generate({ ...base, backend: { stack: 'fastapi' } }).notes.join('\n'), /package-lock/);
});

test('QA N4: 생성 화면 칸 설명 — 첫 커밋 작성자, 만든 뒤 테스트를 돌려 본다(lock 파일), 마켓플레이스 주소', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../plugins/team-tdd/scripts/new-project/ui.html'), 'utf8');
  const near = (id) => html.slice(html.indexOf(`id="${id}"`) - 400, html.indexOf(`id="${id}"`) + 400);
  assert.match(near('authorName'), /전역 git/);
  assert.match(near('verify'), /package-lock\.json/);
  assert.match(near('verify'), /첫 커밋/);
  assert.doesNotMatch(near('verify'), /끄면 첫 push 전에 npm install/, 'A-3: lock 은 이 칸과 상관없이 만든다');
  assert.match(near('marketplaceUrl'), /\.claude\/settings\.json/);
});

// ---------- v0.9.2 A-1: 마켓플레이스 주소는 표준(플러그인) 저장소, ref 는 쓰지 않는다 ----------

test('A-1 검증: 마켓플레이스 주소의 마지막 경로가 프로젝트 이름이면 오류(만들 프로젝트 주소를 넣은 경우)', () => {
  const input = (marketplaceUrl) => ({ ...base, projectName: 'order-portal', marketplaceUrl, frontends: [{ stack: 'react', name: 'web' }] });
  for (const url of [
    'https://git.example.com/team/order-portal.git',
    'https://git.example.com/team/order-portal',
    'https://git.example.com/team/order-portal/',
    'git@git.example.com:team/order-portal.git',
    'ssh://git@git.example.com/team/Order-Portal.git',
  ]) {
    const errors = validate(input(url));
    assert.ok(errors.some((e) => /마켓플레이스 주소/.test(e) && /표준/.test(e) && /프로젝트/.test(e)), `${url}: ${errors.join(' / ')}`);
    assert.throws(() => generate(input(url)));
  }
  for (const url of ['https://git.example.com/std/ai-team-standard.git', 'https://git.example.com/order-portal/ai-team-standard.git', 'git@git.example.com:team/order-portal-std.git', '']) {
    assert.deepEqual(validate(input(url)), [], url);
  }
});

test('A-1 .claude/settings.json: 마켓플레이스 source 에 ref 를 쓰지 않는다(표준 저장소 기본 브랜치를 따른다), 템플릿도 같다', () => {
  for (const defaultBranch of ['main', 'master']) {
    const r = generate({ ...base, defaultBranch, marketplaceUrl: 'https://git.example.com/std/ai-team-standard.git', frontends: [{ stack: 'react', name: 'web' }] });
    const settings = JSON.parse(file(r, '.claude/settings.json'));
    assert.deepEqual(settings.extraKnownMarketplaces['ai-team-standard'].source, { source: 'git', url: 'https://git.example.com/std/ai-team-standard.git' });
    assert.equal(settings.enabledPlugins['team-tdd@ai-team-standard'], true);
  }
  assert.doesNotMatch(fs.readFileSync(path.join(PLUGIN, 'templates/claude/settings.json'), 'utf8'), /"ref"/);
});

test('A-1 team-setup.md: 표준 저장소 접근 권한, GitHub 프로젝트가 표준 저장소에 접근하지 못하면 미러 주소를 쓰는 경우도 적는다', () => {
  const md = file(generate({ ...base, marketplaceUrl: 'https://git.example.com/std/ai-team-standard.git', frontends: [{ stack: 'react', name: 'web' }] }), 'project-docs/guide/team-setup.md');
  const sec2 = md.split('## 2. team-tdd 플러그인 설치')[1].split('\n## ')[0];
  assert.match(sec2, /표준 저장소/);
  assert.match(sec2, /이 프로젝트의 저장소가 아니다/);
  assert.match(sec2, /접근 권한/);
  assert.match(sec2, /미러/);
  assert.match(sec2, /GitHub/);
  assert.doesNotMatch(sec2, /사내 Git 저장소다/, '플랫폼과 상관없이 표준 저장소');
});

test('A-1 생성 화면: 마켓플레이스 주소 칸은 표준(플러그인) 저장소 주소이고 만들 프로젝트 주소가 아니라고 적는다', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../plugins/team-tdd/scripts/new-project/ui.html'), 'utf8');
  const label = html.slice(html.indexOf('<label for="marketplaceUrl"'), html.indexOf('id="marketplaceUrl"'));
  assert.match(label, /표준/);
  assert.match(label, /만들 프로젝트의? (저장소 )?주소가? 아니/);
});

test('A-1 init-project: 마켓플레이스 주소는 표준 저장소 주소(프로젝트 자신의 저장소가 아님)라고 묻는다', () => {
  const skill = fs.readFileSync(path.join(PLUGIN, 'skills/init-project/SKILL.md'), 'utf8');
  const step7 = skill.split('\n').find((l) => l.startsWith('7. 마켓플레이스 주소'));
  assert.match(step7, /이 프로젝트의 저장소 주소가 아니다/);
});

// ---------- v0.9.2 B-6: group 과 기본 패키지 ----------

const skeletons = require('../plugins/team-tdd/scripts/new-project/skeletons.cjs');

test('B-6 groupOf: 마지막 칸이 프로젝트 이름에서 만든 칸이면 뺀 값, 아니면 기본 패키지 전체', () => {
  assert.equal(skeletons.groupOf('com.example.orderportal', 'order-portal'), 'com.example');
  assert.equal(skeletons.groupOf('kr.co.acme', 'login-test'), 'kr.co.acme');
  assert.equal(skeletons.groupOf('com.acme.shop', 'order-portal'), 'com.acme.shop');
  assert.equal(skeletons.groupOf('egovframework.orderportal', 'order-portal'), 'egovframework');
  assert.equal(skeletons.groupOf('orderportal', 'order-portal'), 'orderportal', '한 칸이면 그대로');
});

test('B-6 생성: 기본 패키지(com.example.<이름>)면 group com.example, 직접 준 세 칸 패키지는 group 이 패키지 전체(Gradle·Maven 같은 규칙)', () => {
  const def = generate({ ...base, backend: { stack: 'spring-gradle' } });
  assert.match(file(def, 'backend/build.gradle'), /^group = 'com\.example'$/m);
  const own = generate({ ...base, backend: { stack: 'spring-gradle', basePackage: 'kr.co.acme' } });
  assert.match(file(own, 'backend/build.gradle'), /^group = 'kr\.co\.acme'$/m);
  assert.ok(has(own, 'backend/src/main/java/kr/co/acme/Application.java'));
  const egovDef = generate({ ...base, backend: { stack: 'egov-maven' } });
  assert.match(file(egovDef, 'backend/pom.xml'), /<groupId>egovframework<\/groupId>\s*<artifactId>order-portal<\/artifactId>/);
  const egovOwn = generate({ ...base, backend: { stack: 'egov-maven', basePackage: 'kr.co.acme' } });
  assert.match(file(egovOwn, 'backend/pom.xml'), /<groupId>kr\.co\.acme<\/groupId>\s*<artifactId>order-portal<\/artifactId>/);
});

// ---------- v0.9.2 B-7: 영역 규칙 예시 paths 는 프로필 폴더 기준 ----------

const { rulesExample } = require('../plugins/team-tdd/scripts/new-project/generate.cjs');

const pathsOf = (md) => md.split('---')[1].split('\n').filter((l) => l.trim().startsWith('- ')).map((l) => l.trim().slice(2).replace(/"/g, ''));

test('B-7 생성: .claude/rules/_example.md 의 paths 가 프로필 폴더(backend/·frontend/<앱>/) 기준이다', () => {
  const r = generate({ ...base, backend: { stack: 'spring-gradle' }, frontends: [{ stack: 'react', name: 'web' }] });
  const md = file(r, '.claude/rules/_example.md');
  const paths = pathsOf(md);
  assert.ok(paths.includes('backend/src/main/**/order/**'), paths.join(', '));
  assert.ok(paths.includes('backend/src/test/**/order/**'), paths.join(', '));
  assert.ok(paths.includes('frontend/web/src/**/order/**'), paths.join(', '));
  assert.ok(!paths.includes('src/main/**/order/**'), '앞 폴더 없는 단일 저장소 경로는 없다');
  assert.ok(paths.every((p) => /\/order\/\*\*$/.test(p)), paths.join(', '));
  assert.match(md, /# 주문 영역 규칙/, '본문은 템플릿 그대로');
});

test('B-7 rulesExample: 글롭의 와일드카드 앞 폴더(프로필 폴더보다 깊은 것)마다 <폴더>/**/order/**, 그런 폴더가 없는 프로필은 <프로필 폴더>/**/order/**', () => {
  const tpl = fs.readFileSync(path.join(PLUGIN, 'templates/claude/rules-example.md'), 'utf8');
  const md = rulesExample(tpl, [
    { name: 'backend', dir: 'backend', main: ['backend/src/**/*.py', 'backend/app/**/*.py'], test: ['backend/tests/**', 'backend/**/test_*.py'] },
    { name: 'web', dir: 'frontend/web', main: ['frontend/web/src/**'], test: ['frontend/web/**/*.spec.ts'] },
    { name: 'tool', dir: 'tool', main: ['tool/**/*.go'], test: ['tool/**/*_test.go'] },
  ]);
  assert.deepEqual(pathsOf(md), ['backend/src/**/order/**', 'backend/app/**/order/**', 'backend/tests/**/order/**', 'frontend/web/src/**/order/**', 'tool/**/order/**']);
  assert.equal(md.split('---').slice(2).join('---'), tpl.split('---').slice(2).join('---'), '머리말 밖은 그대로');
});

// ---------- v0.9.3: A-4 DB·API 문서 도구, B-8 env.md·테스트 스키마 칸, B-5 JDK 안내 ----------

const springBe = (boot, extra) => ({ stack: 'spring-gradle', basePackage: 'com.example.order', java: '21', boot, ...extra });
const springTestFile = (r) => file(r, 'backend/src/test/java/com/example/order/HealthControllerTest.java');
const be = (id) => catalog.backends.find((b) => b.id === id);

test('A-4 카탈로그: springdoc 은 Spring Boot·eGovFrame 버전마다 고정 판(springdocOf), DB 마다 JDBC 드라이버·EF Core·Python 드라이버', () => {
  const sp = be('spring-gradle');
  for (const v of sp.versions.boot) assert.match(String(sp.springdocOf[v]), /^\d+\.\d+\.\d+$/, `Boot ${v} 의 springdoc 판`);
  const eg = be('egov-maven');
  for (const v of eg.versions.egov) assert.match(String(eg.springdocOf[v]), /^\d+\.\d+\.\d+$/, `eGovFrame ${v} 의 springdoc 판`);
  for (const db of catalog.dbs.filter((d) => d.id !== 'none')) {
    assert.match(db.jdbc.driver, /^[a-z0-9.]+:[a-z0-9-]+$/, `${db.id} JDBC 드라이버 좌표(버전 없음)`);
    assert.ok(db.efCore && db.efCore.pkg, `${db.id} EF Core 제공자`);
    assert.ok(db.python && db.python.pkg, `${db.id} Python 드라이버`);
  }
});

test('A-4 Spring Boot 4 + PostgreSQL: data-jpa·드라이버(BOM 관리, 버전 없음)·springdoc(카탈로그 판), application.yml 환경변수 자리, 예시 테스트는 @WebMvcTest(Boot 4 패키지)', () => {
  const r = generate({ ...base, db: 'postgresql', backend: springBe('4.2.0') });
  const gradle = file(r, 'backend/build.gradle');
  assert.match(gradle, /implementation 'org\.springframework\.boot:spring-boot-starter-data-jpa'/);
  assert.match(gradle, /runtimeOnly 'org\.postgresql:postgresql'/);
  assert.ok(gradle.includes(`implementation 'org.springdoc:springdoc-openapi-starter-webmvc-ui:${be('spring-gradle').springdocOf['4.2.0']}'`), gradle);
  const yml = file(r, 'backend/src/main/resources/application.yml');
  assert.match(yml, /SPRING_DATASOURCE_URL/);
  assert.match(yml, /SPRING_DATASOURCE_USERNAME/);
  assert.match(yml, /SPRING_DATASOURCE_PASSWORD/);
  assert.match(yml, /open-in-view: false/);
  assert.doesNotMatch(yml, /^\s*(url|username|password):/m, '접속 값은 넣지 않는다(주석만)');
  const t = springTestFile(r);
  assert.match(t, /import org\.springframework\.boot\.webmvc\.test\.autoconfigure\.WebMvcTest;/);
  assert.match(t, /@WebMvcTest\(HealthController\.class\)/);
  assert.doesNotMatch(t, /@SpringBootTest/);
});

test('A-4 Spring Boot 3 + PostgreSQL: @WebMvcTest 는 Boot 3 패키지, springdoc 은 Boot 3 판', () => {
  const r = generate({ ...base, db: 'postgresql', backend: springBe('3.5.16') });
  const t = springTestFile(r);
  assert.match(t, /import org\.springframework\.boot\.test\.autoconfigure\.web\.servlet\.WebMvcTest;/);
  assert.match(t, /@WebMvcTest\(HealthController\.class\)/);
  assert.ok(file(r, 'backend/build.gradle').includes(`springdoc-openapi-starter-webmvc-ui:${be('spring-gradle').springdocOf['3.5.16']}'`));
});

test('A-4 Spring × DB 5종: 드라이버 좌표, DB 없음이면 JPA·드라이버 없이 @SpringBootTest 그대로(springdoc 은 넣는다)', () => {
  const drivers = {
    postgresql: 'org.postgresql:postgresql',
    mysql: 'com.mysql:mysql-connector-j',
    mariadb: 'org.mariadb.jdbc:mariadb-java-client',
    oracle: 'com.oracle.database.jdbc:ojdbc11',
    sqlserver: 'com.microsoft.sqlserver:mssql-jdbc',
  };
  for (const [db, coord] of Object.entries(drivers)) {
    const gradle = file(generate({ ...base, db, backend: springBe('4.2.0') }), 'backend/build.gradle');
    assert.ok(gradle.includes(`runtimeOnly '${coord}'`), `${db}: ${coord}`);
    assert.match(gradle, /spring-boot-starter-data-jpa/, db);
  }
  const r = generate({ ...base, db: 'none', backend: springBe('4.2.0') });
  const gradle = file(r, 'backend/build.gradle');
  assert.doesNotMatch(gradle, /data-jpa|runtimeOnly/);
  assert.match(gradle, /springdoc-openapi-starter-webmvc-ui/);
  assert.match(springTestFile(r), /@SpringBootTest/);
  assert.doesNotMatch(file(r, 'backend/src/main/resources/application.yml'), /SPRING_DATASOURCE/);
});

test('A-4 eGovFrame + MySQL: 데이터 처리(psl-dataaccess)·드라이버는 버전 없이(부모 POM 관리), springdoc 은 카탈로그 판, 예시 테스트 @WebMvcTest', () => {
  const r = generate({ ...base, db: 'mysql', backend: { stack: 'egov-maven', egov: '5.0.0', java: '17' } });
  const pom = file(r, 'backend/pom.xml');
  assert.match(pom, /<groupId>org\.egovframe\.rte<\/groupId>\s*<artifactId>egovframe-rte-psl-dataaccess<\/artifactId>\s*<\/dependency>/);
  assert.match(pom, /<groupId>com\.mysql<\/groupId>\s*<artifactId>mysql-connector-j<\/artifactId>\s*<scope>runtime<\/scope>/);
  assert.match(pom, new RegExp(`<artifactId>springdoc-openapi-starter-webmvc-ui</artifactId>\\s*<version>${be('egov-maven').springdocOf['5.0.0'].replace(/\./g, '\\.')}</version>`));
  assert.match(file(r, 'backend/src/main/resources/application.yml'), /SPRING_DATASOURCE_URL=jdbc:mysql:/);
  const t = file(r, 'backend/src/test/java/egovframework/orderportal/HealthControllerTest.java');
  assert.match(t, /import org\.springframework\.boot\.test\.autoconfigure\.web\.servlet\.WebMvcTest;/);
  assert.match(t, /@WebMvcTest\(HealthController\.class\)/);
});

test('A-4 ASP.NET 9 + PostgreSQL: Npgsql·OpenApi 패키지(9.*), AddOpenApi/MapOpenApi, AddDbContext, appsettings 연결 문자열은 빈 값', () => {
  const r = generate({ ...base, db: 'postgresql', backend: { stack: 'aspnet', dotnet: '9' } });
  const csproj = file(r, 'backend/src/OrderPortal.Api/OrderPortal.Api.csproj');
  assert.match(csproj, /<PackageReference Include="Npgsql\.EntityFrameworkCore\.PostgreSQL" Version="9\.\*" \/>/);
  assert.match(csproj, /<PackageReference Include="Microsoft\.AspNetCore\.OpenApi" Version="9\.\*" \/>/);
  assert.doesNotMatch(csproj, /Swashbuckle/);
  const program = file(r, 'backend/src/OrderPortal.Api/Program.cs');
  assert.match(program, /builder\.Services\.AddOpenApi\(\);/);
  assert.match(program, /app\.MapOpenApi\(\);/);
  assert.match(program, /AddDbContext<AppDbContext>\(options => options\.UseNpgsql\(connectionString\)\)/);
  assert.match(program, /GetConnectionString\("Default"\)/);
  assert.match(file(r, 'backend/src/OrderPortal.Api/Data/AppDbContext.cs'), /class AppDbContext/);
  assert.deepEqual(JSON.parse(file(r, 'backend/src/OrderPortal.Api/appsettings.json')).ConnectionStrings, { Default: '' });
  assert.match(file(r, 'CLAUDE.md'), /API 문서 도구: ASP\.NET Core OpenAPI \(Microsoft\.AspNetCore\.OpenApi/);
});

test('A-4 ASP.NET 8: API 문서는 Swashbuckle(AddEndpointsApiExplorer/AddSwaggerGen/UseSwagger), CLAUDE.md 도 Swashbuckle', () => {
  const r = generate({ ...base, db: 'none', backend: { stack: 'aspnet', dotnet: '8' } });
  const csproj = file(r, 'backend/src/OrderPortal.Api/OrderPortal.Api.csproj');
  assert.match(csproj, /<PackageReference Include="Swashbuckle\.AspNetCore"/);
  assert.doesNotMatch(csproj, /Microsoft\.AspNetCore\.OpenApi/);
  const program = file(r, 'backend/src/OrderPortal.Api/Program.cs');
  for (const call of ['AddEndpointsApiExplorer()', 'AddSwaggerGen()', 'UseSwagger()']) assert.ok(program.includes(call), call);
  assert.doesNotMatch(program, /AddOpenApi|AddDbContext/);
  assert.ok(!has(r, 'backend/src/OrderPortal.Api/Data/AppDbContext.cs'), 'DB 없음이면 DbContext 없음');
  const line = file(r, 'CLAUDE.md').split('\n').find((l) => l.startsWith('- API 문서 도구:'));
  assert.match(line, /Swashbuckle/);
  assert.doesNotMatch(line, /Microsoft\.AspNetCore\.OpenApi/);
});

test('A-4 ASP.NET 10 + MySQL: 제공자(Pomelo)에 .NET 10 판이 없으면 데이터 접근을 넣지 않고 미결·안내를 남긴다(지어내지 않는다)', () => {
  const r = generate({ ...base, db: 'mysql', backend: { stack: 'aspnet', dotnet: '10' } });
  assert.doesNotMatch(file(r, 'backend/src/OrderPortal.Api/OrderPortal.Api.csproj'), /Pomelo|EntityFrameworkCore/);
  assert.doesNotMatch(file(r, 'backend/src/OrderPortal.Api/Program.cs'), /AddDbContext/);
  assert.ok(r.files.some((f) => /^project-docs\/open-issues\/\d{8}-db-ef-provider\.md$/.test(f.path) && /status: 미결/.test(f.content)));
  assert.ok(r.notes.some((n) => /Pomelo/.test(n) && /\.NET 10/.test(n)));
  assert.match(file(r, 'CLAUDE.md'), /데이터 접근: 확인 필요/);
  // .NET 9 는 Pomelo 9.*
  const r9 = generate({ ...base, db: 'mariadb', backend: { stack: 'aspnet', dotnet: '9' } });
  assert.match(file(r9, 'backend/src/OrderPortal.Api/OrderPortal.Api.csproj'), /Pomelo\.EntityFrameworkCore\.MySql" Version="9\.\*"/);
});

test('A-4 FastAPI + Oracle: requirements 에 SQLAlchemy 2·oracledb, app/db.py 는 DATABASE_URL 을 쓰고 import 때 엔진을 만들지 않는다', () => {
  const r = generate({ ...base, db: 'oracle', backend: { stack: 'fastapi' } });
  const req = file(r, 'backend/requirements.txt');
  assert.match(req, /^SQLAlchemy>=2\.0$/m);
  assert.match(req, /^oracledb>=/m);
  const db = file(r, 'backend/app/db.py');
  assert.match(db, /DATABASE_URL/);
  // create_engine 은 함수 안(들여쓰기)에서만 부른다
  for (const l of db.split('\n').filter((x) => /create_engine\(/.test(x))) assert.match(l, /^\s+/, `모듈 최상위에서 엔진을 만들지 않는다: ${l}`);
  assert.doesNotMatch(file(r, 'backend/requirements.txt'), /psycopg|pyodbc/);
  const none = generate({ ...base, db: 'none', backend: { stack: 'fastapi' } });
  assert.doesNotMatch(file(none, 'backend/requirements.txt'), /SQLAlchemy/);
  assert.ok(!has(none, 'backend/app/db.py'));
});

test('A-4 FastAPI + SQL Server: pyodbc 는 실행에 ODBC 드라이버가 필요하다고 env.md 에 적는다', () => {
  const r = generate({ ...base, db: 'sqlserver', backend: { stack: 'fastapi' } });
  assert.match(file(r, 'backend/requirements.txt'), /^pyodbc>=/m);
  assert.match(file(r, 'project-docs/guide/env.md'), /ODBC Driver 18/);
});

test('A-4 보안: 모든 백엔드 × DB 골격·env.md 에 접속 비밀값이 없다(비밀번호 자리는 <자리>나 빈 값)', () => {
  const stacks = [springBe('4.2.0'), { stack: 'egov-maven' }, { stack: 'aspnet', dotnet: '9' }, { stack: 'fastapi' }];
  for (const backend of stacks) {
    for (const db of catalog.dbs.map((d) => d.id)) {
      const r = generate({ ...base, db, backend });
      for (const f of r.files.filter((x) => x.path.startsWith('backend/') || x.path === 'project-docs/guide/env.md')) {
        for (const l of f.content.split('\n')) {
          const m = l.match(/(password|pwd)[^:=\n]*[:=]\s*["']?([^\s"';|`]*)/i);
          if (m) assert.ok(m[2] === '' || m[2].startsWith('<'), `${backend.stack}·${db} ${f.path}: ${l}`);
        }
      }
    }
  }
});

test('B-8 env.md: 템플릿이 있고 생성 결과·CLAUDE.md 상세 문서 표에 들어간다, 스택에 맞는 변수 행', () => {
  assert.ok(fs.existsSync(path.join(PLUGIN, 'templates/project-docs/guide/env.md')));
  const r = generate({ ...base, db: 'postgresql', backend: springBe('4.2.0'), frontends: [{ stack: 'react', name: 'web' }] });
  const env = file(r, 'project-docs/guide/env.md');
  assert.doesNotMatch(env, /\{\{/);
  assert.match(env, /SPRING_DATASOURCE_URL/);
  assert.match(env, /BACKEND_URL/);
  assert.match(env, /저장소에 넣지 않는다/);
  assert.match(file(r, 'CLAUDE.md'), /\[project-docs\/guide\/env\.md\]\(project-docs\/guide\/env\.md\)/);
  assert.match(file(generate({ ...base, db: 'postgresql', backend: { stack: 'aspnet', dotnet: '10' } }), 'project-docs/guide/env.md'), /ConnectionStrings__Default/);
  assert.match(file(generate({ ...base, db: 'postgresql', backend: { stack: 'fastapi' } }), 'project-docs/guide/env.md'), /DATABASE_URL/);
});

test('B-8 CLAUDE.md "테스트 DB·스키마 준비" 줄: DB 없음은 해당 없음, DB 를 고르면 확인 필요 + 미결 파일', () => {
  const none = generate({ ...base, db: 'none', backend: { stack: 'fastapi' } });
  assert.match(file(none, 'CLAUDE.md'), /^- 테스트 DB·스키마 준비: 해당 없음\(DB 없음\)$/m);
  assert.ok(!none.files.some((f) => /db-test-schema/.test(f.path)));
  const r = generate({ ...base, db: 'postgresql', backend: { stack: 'fastapi' } });
  assert.match(file(r, 'CLAUDE.md'), /^- 테스트 DB·스키마 준비: 확인 필요\(/m);
  const issue = r.files.find((f) => /^project-docs\/open-issues\/\d{8}-db-test-schema\.md$/.test(f.path));
  assert.ok(issue, '미결 파일');
  assert.match(issue.content, /title: 테스트 DB·스키마 준비/);
  assert.match(issue.content, /status: 미결/);
  assert.match(read('templates/CLAUDE.md'), /^- 테스트 DB·스키마 준비: \{\{TEST_SCHEMA\}\}$/m);
});

const read = (p) => fs.readFileSync(path.join(PLUGIN, p), 'utf8');

test('B-8 스킬: db-script 는 CLAUDE.md 의 "테스트 DB·스키마 준비" 줄을 따르고, init-project 는 env.md 와 {{TEST_SCHEMA}} 채우는 법을 적는다', () => {
  assert.match(read('skills/db-script/SKILL.md'), /`테스트 DB·스키마 준비`/);
  const init = read('skills/init-project/SKILL.md');
  assert.match(init, /env\.md/);
  assert.match(init, /\{\{TEST_SCHEMA\}\}/);
  assert.match(init, /\{\{ENV_ROWS\}\}/);
});

test('B-5 JDK: Java 25 를 고르면 CLAUDE.md 에 "로컬 빌드에 JDK 25 필요(Gradle 툴체인", team-setup 에 JDK 확인 절, 생성 안내에 툴체인', () => {
  const r = generate({ ...base, db: 'none', backend: { stack: 'spring-gradle', java: '25', boot: '4.2.0' } });
  assert.match(file(r, 'CLAUDE.md'), /로컬 빌드에 JDK 25 필요\(Gradle 툴체인/);
  const setup = file(r, 'project-docs/guide/team-setup.md');
  assert.match(setup, /### JDK 확인/);
  assert.match(setup, /java -version/);
  assert.ok(r.notes.some((n) => /JDK 25/.test(n) && /툴체인/.test(n)));
  assert.doesNotMatch(file(r, 'backend/settings.gradle'), /foojay/, 'foojay 는 넣지 않는다');
});

test('Spring Boot 4: CLAUDE.md 에 바뀐 스타터 이름(security-oauth2-client 등)을 적는다, Boot 3 은 적지 않는다', () => {
  assert.equal(be('spring-gradle').startersOf[4].oauth2Client, 'spring-boot-starter-security-oauth2-client');
  assert.match(file(generate({ ...base, backend: springBe('4.2.0') }), 'CLAUDE.md'), /spring-boot-starter-security-oauth2-client/);
  assert.doesNotMatch(file(generate({ ...base, backend: springBe('3.5.16') }), 'CLAUDE.md'), /Spring Boot 4 스타터/);
});

test('A-4 CLAUDE.md 데이터 접근 줄: 생성기 기본값이라고 적는다', () => {
  const r = generate({ ...base, db: 'postgresql', backend: springBe('4.2.0') });
  assert.match(file(r, 'CLAUDE.md'), /^- 데이터 접근: Spring Data JPA.*생성기 기본값/m);
});

// ---------- v0.9.3 추가: 원격 저장소 수동 연결 안내(remote-setup.md) ----------

test('원격 연결 안내: 템플릿 guide/remote-setup.md 를 생성 결과에 넣고 기본 브랜치를 채운다, team-setup·README 에서 링크', () => {
  const r = generate({ ...base, defaultBranch: 'master', frontends: [{ stack: 'react', name: 'web' }] });
  const doc = file(r, 'project-docs/guide/remote-setup.md');
  assert.doesNotMatch(doc, /\{\{/);
  assert.match(doc, /git push -u origin master/);
  assert.match(file(r, 'project-docs/guide/team-setup.md'), /remote-setup\.md/);
  assert.match(file(r, 'README.md'), /project-docs\/guide\/remote-setup\.md/);
  assert.match(file(r, 'CLAUDE.md'), /\[project-docs\/guide\/remote-setup\.md\]/);
});

test('원격 연결 안내 내용: GitHub·GitLab 절, 빈 저장소, 사람이 하는 첫 push(hook), 저장소 설정·보호, 필수 체크 team-tdd, 첫 CI 실패, 체크리스트', () => {
  const s = read('templates/project-docs/guide/remote-setup.md');
  assert.match(s, /^## GitHub/m);
  assert.match(s, /^## GitLab/m);
  for (const x of ['gh auth status', 'glab auth status', 'gh repo create <owner>/<repo>', '--source . --remote origin', 'glab repo create', '--defaultBranch {{DEFAULT_BRANCH}}']) assert.ok(s.includes(x), x);
  assert.match(s, /README/, '빈 저장소(README 없이)');
  assert.match(s, /guard-push/, 'hook 이 막는 것');
  assert.match(s, /git push -u origin \{\{DEFAULT_BRANCH\}\}/);
  for (const x of ['allow_auto_merge=true', 'delete_branch_on_merge=true', 'branches/{{DEFAULT_BRANCH}}/protection', '"checks":[{"context":"team-tdd","app_id":15368}]', 'only_allow_merge_if_pipeline_succeeds', 'protected_branches']) assert.ok(s.includes(x), x);
  assert.match(s, /Permission denied/, 'gradlew 실행 권한 실패');
  assert.match(s, /package-lock\.json/, 'lock 파일 없음 실패');
  assert.match(s, /^## .*체크리스트/m);
  assert.doesNotMatch(s, /https?:\/\/(?!github\.com|<)[a-z0-9.-]+\.[a-z]{2,}/i, '내부 호스트 주소를 넣지 않는다(<gitlab-host> 자리표시)');
});

test('원격 연결 안내: 표준 저장소 시작 안내(getting-started)와 init-project 템플릿 목록에서 가리킨다', () => {
  const gs = fs.readFileSync(path.resolve(__dirname, '../docs/getting-started.md'), 'utf8');
  assert.match(gs, /remote-setup\.md/);
  assert.match(read('skills/init-project/SKILL.md'), /remote-setup\.md/);
});

test('A-4 .NET 10 + MySQL 미결(db-ef-provider): 선택지 두 가지(Pomelo .NET 10 판 대기 — MySQL·MariaDB 모두 / Oracle 공식 MySql.EntityFrameworkCore 10.x — MySQL 전용·MariaDB 미지원·빌드 미확인), 확인 날짜와 Pomelo 최신 판', () => {
  for (const db of ['mysql', 'mariadb']) {
    const r = generate({ ...base, db, backend: { stack: 'aspnet', dotnet: '10' } });
    const issue = r.files.find((f) => /^project-docs\/open-issues\/\d{8}-db-ef-provider\.md$/.test(f.path)).content;
    const opts = issue.split('## 선택지')[1].split('\n## ')[0];
    const items = opts.split('\n').filter((l) => /^\d+\. /.test(l));
    assert.equal(items.length, 2, `${db}: 선택지 두 가지\n${opts}`);
    assert.match(items[0], /Pomelo\.EntityFrameworkCore\.MySql/);
    assert.match(items[0], /\.NET 10 판을 기다/);
    assert.match(items[0], /MySQL·MariaDB 모두 지원/);
    assert.match(items[1], /MySql\.EntityFrameworkCore/);
    assert.match(items[1], /10\.x/);
    assert.match(items[1], /MySQL 전용/);
    assert.match(items[1], /MariaDB 미지원/);
    assert.match(items[1], /빌드 확인(하지 않았다|안 함)/);
    assert.match(issue, /2026-12-18/);
    assert.match(issue, /최신 9\.0\.0/);
  }
});

// ---------- v0.9.3 QA 1차 ----------

const egovMysql = () => generate({ ...base, db: 'mysql', backend: { stack: 'egov-maven', egov: '5.0.0', java: '17' } });

test('QA1 Must: eGovFrame + DB 는 연결 풀(spring-boot-starter-jdbc, 버전 없이)을 넣어 DataSource 를 자동 구성한다, Spring 은 data-jpa(연결 풀 포함)', () => {
  const r = egovMysql();
  assert.match(file(r, 'backend/pom.xml'), /<groupId>org\.springframework\.boot<\/groupId>\s*<artifactId>spring-boot-starter-jdbc<\/artifactId>\s*<\/dependency>/);
  assert.match(file(r, 'CLAUDE.md'), /^- 데이터 접근: .*spring-boot-starter-jdbc/m);
  assert.doesNotMatch(file(generate({ ...base, db: 'none', backend: { stack: 'egov-maven' } }), 'backend/pom.xml'), /starter-jdbc/);
  assert.equal(be('spring-gradle').dataAccess.dep, 'org.springframework.boot:spring-boot-starter-data-jpa');
});

test('QA1 Must: eGovFrame env.md 는 실제 동작대로 — DB 변수가 없으면 DataSource 구성 실패로 뜨지 않고, 접속은 DB 를 처음 쓸 때 한다', () => {
  const env = file(egovMysql(), 'project-docs/guide/env.md');
  assert.match(env, /'url' attribute is not specified/);
  assert.match(env, /처음 쓸 때 접속/);
});

test('QA1 Must(PM): eGovFrame + DB 는 MyBatis 설정을 넣지 않고 CLAUDE.md "MyBatis 설정: 확인 필요"와 미결(매퍼 위치·설정 방식 선택지, 최소 MyBatisConfig 예시)', () => {
  const r = egovMysql();
  assert.match(file(r, 'CLAUDE.md'), /^- MyBatis 설정: 확인 필요/m);
  assert.ok(!r.files.some((f) => /MyBatisConfig\.java$/.test(f.path)), '골격에 설정 코드를 넣지 않는다');
  const issue = r.files.find((f) => /^project-docs\/open-issues\/\d{8}-mybatis-config\.md$/.test(f.path));
  assert.ok(issue, '미결 파일');
  const s = issue.content;
  assert.match(s, /status: 미결/);
  assert.match(s, /## 선택지/);
  for (const x of ['SqlSessionFactoryBean', 'DataSource dataSource', 'setMapperLocations', 'org.mybatis.spring.SqlSessionFactoryBean']) assert.ok(s.includes(x), x);
  assert.match(s, /classpath\*?:mapper\/\*\*\/\*\.xml/);
  assert.match(s, /package egovframework\.orderportal\.config;/, '프로젝트 기본 패키지로 채운다');
  for (const other of [generate({ ...base, db: 'none', backend: { stack: 'egov-maven' } }), generate({ ...base, db: 'mysql', backend: springBe('4.2.0') })]) {
    assert.ok(!other.files.some((f) => /mybatis-config/.test(f.path)));
    assert.doesNotMatch(file(other, 'CLAUDE.md'), /MyBatis 설정/);
  }
});

test('QA1 Nit1: Pomelo 는 서버 버전을 고정(AutoDetect 는 옵션을 만들 때 서버에 접속), MySQL 은 MySqlServerVersion·MariaDB 는 MariaDbServerVersion, 실제 서버 버전에 맞춰 고치라는 주석', () => {
  const p = (db) => file(generate({ ...base, db, backend: { stack: 'aspnet', dotnet: '9' } }), 'backend/src/OrderPortal.Api/Program.cs');
  const my = p('mysql');
  assert.doesNotMatch(my, /AutoDetect/);
  assert.match(my, /new MySqlServerVersion\(new Version\(8, 0/);
  assert.match(my, /실제 서버 버전에 맞춰 고친다/);
  const maria = p('mariadb');
  assert.doesNotMatch(maria, /AutoDetect/);
  assert.match(maria, /new MariaDbServerVersion\(new Version\(/);
});

test('QA1 Nit4: SQL Server 예시의 trustServerCertificate 는 로컬 개발용, 운영은 인증서 검증이라고 적는다', () => {
  for (const backend of [springBe('4.2.0'), { stack: 'egov-maven' }, { stack: 'aspnet', dotnet: '9' }, { stack: 'fastapi' }]) {
    const env = file(generate({ ...base, db: 'sqlserver', backend }), 'project-docs/guide/env.md');
    assert.match(env, /로컬 개발용/, backend.stack);
    assert.match(env, /운영은 인증서/, backend.stack);
  }
});

test('QA1 Nit2·3: remote-setup GitLab api 의 숫자·불리언은 -F, https 첫 push 자격 증명(write_repository 토큰 또는 glab 자격 증명 도우미), GitHub gh auth setup-git', () => {
  const s = read('templates/project-docs/guide/remote-setup.md');
  for (const x of ['-F only_allow_merge_if_pipeline_succeeds=true', '-F remove_source_branch_after_merge=true', '-F push_access_level=0', '-F merge_access_level=40']) assert.ok(s.includes(x), x);
  assert.doesNotMatch(s, /-f [a-z_]+=(true|false|\d+)\b/, '숫자·불리언을 -f(문자열)로 보내지 않는다');
  const gitlab = s.split('## GitLab')[1];
  assert.match(gitlab, /write_repository/);
  assert.match(gitlab, /--setup-git-credential-helper/);
  assert.match(s.split('## GitLab')[0], /gh auth setup-git/);
});
