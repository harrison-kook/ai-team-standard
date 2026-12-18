// 새 프로젝트 생성기: 화면에서 고른 값 → 만들 파일 목록(디스크에 쓰지 않는다, 쓰기는 write.cjs).
// 표준 파일(CLAUDE.md·project-docs·tdd.config.json·tools/tdd·CI·MR 템플릿) + 언어별 최소 골격.
'use strict';
const fs = require('fs');
const path = require('path');
const skeletons = require('./skeletons.cjs');
const { generate: generateCi } = require('../gen-gitlab-ci.cjs');
const { generate: generateActions, WORKFLOW_FILE } = require('../gen-github-actions.cjs');
const { stripUrlCredentials } = require('./url.cjs');

const PLUGIN = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(PLUGIN, p), 'utf8');

/**
 * 화면의 선택지. verified: 이 표준에서 실제로 골격을 빌드·테스트해 본 스택인지.
 * 버전은 첫 항목이 기본값이다. 새 버전은 골격을 빌드해 본 뒤 추가한다.
 */
const catalog = {
  backends: [
    { id: 'none', label: '없음' },
    {
      id: 'spring-gradle',
      // 로컬 실행 기본 포트(프런트 개발 서버의 /api 프록시 대상)
      port: 8080,
      label: 'Java · Spring Boot (Gradle)',
      preset: 'java-gradle',
      versions: { java: ['21', '25', '17'], boot: ['4.2.0', '3.5.16'] },
      gradle: '9.9.2',
      javaPackage: 'com.example',
      apiDoc: 'springdoc-openapi (Swagger UI `/swagger-ui.html`, 문서 `/v3/api-docs`)',
      // springdoc 은 Spring Boot BOM 밖이다. Boot 버전마다 그 Boot 로 빌드된 판을 고정한다(Boot 를 올리면 함께 올린다)
      springdocOf: { '4.2.0': '3.3.0', '3.5.16': '2.10.2' },
      // DB 를 고르면 넣는 데이터 접근(생성기 기본값, 프로젝트가 바꿀 수 있다). 버전은 BOM 이 관리한다
      dataAccess: { label: 'Spring Data JPA', dep: 'org.springframework.boot:spring-boot-starter-data-jpa' },
      // Spring Boot 4 에서 이름이 바뀐 스타터(3.x 이름은 4 에서 deprecated). CLAUDE.md 기술 스택에 적는다
      startersOf: {
        4: { web: 'spring-boot-starter-webmvc', webTest: 'spring-boot-starter-webmvc-test', oauth2Client: 'spring-boot-starter-security-oauth2-client', oauth2ResourceServer: 'spring-boot-starter-security-oauth2-resource-server' },
        3: { web: 'spring-boot-starter-web', webTest: 'spring-boot-starter-test', oauth2Client: 'spring-boot-starter-oauth2-client', oauth2ResourceServer: 'spring-boot-starter-oauth2-resource-server' },
      },
      verified: true,
    },
    {
      id: 'egov-maven',
      // 로컬 실행 기본 포트(프런트 개발 서버의 /api 프록시 대상)
      port: 8080,
      label: 'Java · eGovFrame (Maven)',
      preset: 'java-maven',
      versions: { egov: ['5.0.0'], java: ['17', '21'] },
      // eGovFrame 부모 POM 이 정한 Spring Boot 버전(화면·CLAUDE.md 표시용)
      bootOf: { '5.0.0': '3.5.6' },
      javaPackage: 'egovframework',
      apiDoc: 'springdoc-openapi (Swagger UI `/swagger-ui.html`, 문서 `/v3/api-docs`)',
      // springdoc 은 eGovFrame 부모 POM·Spring Boot BOM 밖이다. eGovFrame 버전(그 Boot)마다 고정한다
      springdocOf: { '5.0.0': '2.8.13' },
      // DB 를 고르면 넣는 데이터 접근(eGovFrame 표준 MyBatis, 생성기 기본값). 버전은 부모 POM 이 관리한다
      // pool: 연결 풀(HikariCP)·DataSource 자동 구성. psl-dataaccess 만으로는 DataSource 가 만들어지지 않는다(QA 확인)
      dataAccess: { label: 'eGovFrame 데이터 처리(MyBatis)', dep: 'org.egovframe.rte:egovframe-rte-psl-dataaccess', pool: 'org.springframework.boot:spring-boot-starter-jdbc' },
      verified: true,
    },
    {
      id: 'aspnet',
      // 로컬 실행 기본 포트(프런트 개발 서버의 /api 프록시 대상)
      port: 5000,
      label: 'C# · ASP.NET Core (.NET)',
      preset: 'dotnet',
      versions: { dotnet: ['8', '9', '10'] },
      apiDoc: 'ASP.NET Core OpenAPI (Microsoft.AspNetCore.OpenApi, 문서 `/openapi/v1.json`)',
      // .NET 8 의 Microsoft.AspNetCore.OpenApi 는 문서를 만들지 못한다(AddOpenApi 는 .NET 9 부터) → .NET 8 은 Swashbuckle
      apiDocOf: { 8: 'Swashbuckle (Swashbuckle.AspNetCore, Swagger UI `/swagger`, 문서 `/swagger/v1/swagger.json`)' },
      swashbuckle: '10.*',
      dataAccess: { label: 'Entity Framework Core' },
      verified: true,
    },
    {
      id: 'fastapi',
      // 로컬 실행 기본 포트(프런트 개발 서버의 /api 프록시 대상)
      port: 8000,
      label: 'Python · FastAPI',
      preset: 'python-pytest',
      versions: { python: ['3.12', '3.13'] },
      apiDoc: 'FastAPI 기본 OpenAPI (/docs)',
      dataAccess: { label: 'SQLAlchemy 2', dep: 'SQLAlchemy>=2.0' },
      verified: true,
    },
  ],
  frontends: [
    { id: 'react', label: 'React (Vite + Vitest)', preset: 'js-vitest', versions: { react: ['18.3.1', '19'] }, verified: true },
    { id: 'vue', label: 'Vue 3 (Vite + Vitest)', preset: 'js-vitest', versions: { vue: ['3.5'] }, verified: true },
    { id: 'angular', label: 'Angular (Vitest)', preset: 'angular-vitest', versions: { angular: ['22'] }, verified: true },
    { id: 'flutter', label: 'Flutter (Dart)', preset: 'flutter', versions: { flutter: ['stable'] }, verified: true },
  ],
  node: ['26', '24', '22'],
  // 기본 브랜치 선택지(화면에서 직접 입력도 된다)
  branches: ['main', 'master'],
  // 브랜치 이름은 기능ID 기준. 기능구성도의 몇 레벨까지 쓸지만 고른다(첫 항목이 기본값).
  branchLevels: [
    { id: '2-3', label: '2레벨-3레벨 (예: feature/AN1-1-<계정>-261208)', pattern: '<2레벨기능ID>-<3레벨번호>', example: 'AN1-1', idDesc: '2레벨 기능ID와 3레벨 기능 번호(예: AN1-1)' },
    { id: '2', label: '2레벨만 (예: feature/AN1-<계정>-261208)', pattern: '<기능ID>', example: 'AN1', idDesc: '2레벨 기능ID(예: AN1)' },
  ],
  // 저장소 플랫폼(첫 항목이 기본값). CI 파일·MR(PR) 템플릿·도구(glab·gh) 문구가 갈린다. tdd.config.json 의 platform 으로 남긴다(gitlab 은 키를 쓰지 않는다)
  platforms: [
    { id: 'gitlab', label: 'GitLab — MR, glab, .gitlab-ci.yml', name: 'GitLab', claude: 'GitLab — MR(merge request), `glab`, CI 는 `.gitlab-ci.yml`', cli: 'glab' },
    { id: 'github', label: 'GitHub — PR, gh, GitHub Actions', name: 'GitHub', claude: 'GitHub — PR(pull request, 규칙·스킬의 "MR"), `gh`, CI 는 GitHub Actions(`.github/workflows/team-tdd.yml`)', cli: 'gh' },
  ],
  // CLAUDE.md "자동 머지 예약" 칸(첫 항목이 기본값). 공통 규칙은 이 칸이 허용할 때만 예약한다. text 는 플랫폼별.
  autoMerge: [
    {
      id: 'off',
      label: '허용 안 함(기본) — 머지는 사람이 한다',
      text: { gitlab: '허용 안 함(기본). MR 을 만들어도 머지는 사람이 한다.', github: '허용 안 함(기본). PR 을 만들어도 머지는 사람이 한다.' },
    },
    {
      id: 'pipeline',
      label: '사람이 지시하면 파이프라인(체크) 성공 조건으로 예약 허용',
      text: {
        gitlab: '허용 — 사용자가 MR 생성을 요청하면 파이프라인 성공 조건으로 예약한다(`glab mr merge <번호> --auto-merge --sha <HEAD 해시>`, `write-mr-description` "자동 머지 예약" 순서). 파이프라인이 실패하면 다시 push 하지 않고 알린다.',
        github: '허용 — 사용자가 PR 생성을 요청하면 필수 체크 `team-tdd` 성공 조건으로 예약한다(`gh pr merge <번호> --auto --merge --match-head-commit <HEAD 해시>`, `write-mr-description` "자동 머지 예약" 순서, 머지 방식을 바꾸려면 `--merge`를 `--squash`·`--rebase`로 고쳐 적는다). 저장소 설정(자동 머지 허용, 기본 브랜치 필수 체크 `team-tdd`)이 맞지 않으면 예약하지 않고 알린다. 체크가 실패하면 다시 push 하지 않고 알린다.',
      },
    },
  ],
  // DB 를 고르면 골격에 넣는 드라이버·접속 형식(값은 넣지 않는다, <자리>만).
  // jdbc: Spring·eGovFrame(버전은 Spring Boot BOM 관리), efCore: ASP.NET(버전은 .NET 버전 N 의 N.*, dotnet 이 있으면 그 .NET 만 판이 있다), python: FastAPI
  dbs: [
    { id: 'none', label: '없음' },
    {
      id: 'postgresql',
      label: 'PostgreSQL',
      jdbc: { driver: 'org.postgresql:postgresql', url: 'jdbc:postgresql://<호스트>:5432/<DB 이름>' },
      efCore: { pkg: 'Npgsql.EntityFrameworkCore.PostgreSQL', use: 'UseNpgsql(connectionString)', conn: 'Host=<호스트>;Port=5432;Database=<DB 이름>;Username=<사용자>;Password=<비밀번호>' },
      python: { pkg: 'psycopg[binary]>=3.2', url: 'postgresql+psycopg://<사용자>:<비밀번호>@<호스트>:5432/<DB 이름>' },
    },
    {
      id: 'mysql',
      label: 'MySQL',
      jdbc: { driver: 'com.mysql:mysql-connector-j', url: 'jdbc:mysql://<호스트>:3306/<DB 이름>' },
      // 서버 버전은 고정한다(ServerVersion.AutoDetect 는 옵션을 만들 때 서버에 접속한다)
      efCore: { pkg: 'Pomelo.EntityFrameworkCore.MySql', use: 'UseMySql(connectionString, new MySqlServerVersion(new Version(8, 0, 36)))', note: '서버 버전(MySQL 8.0.36)은 실제 서버 버전에 맞춰 고친다(서버 버전 자동 감지는 옵션을 만들 때 서버에 접속하므로 쓰지 않는다)', conn: 'Server=<호스트>;Port=3306;Database=<DB 이름>;User=<사용자>;Password=<비밀번호>', dotnet: ['8', '9'] },
      python: { pkg: 'PyMySQL>=1.1', url: 'mysql+pymysql://<사용자>:<비밀번호>@<호스트>:3306/<DB 이름>' },
    },
    {
      id: 'mariadb',
      label: 'MariaDB',
      jdbc: { driver: 'org.mariadb.jdbc:mariadb-java-client', url: 'jdbc:mariadb://<호스트>:3306/<DB 이름>' },
      efCore: { pkg: 'Pomelo.EntityFrameworkCore.MySql', use: 'UseMySql(connectionString, new MariaDbServerVersion(new Version(11, 4)))', note: '서버 버전(MariaDB 11.4)은 실제 서버 버전에 맞춰 고친다(서버 버전 자동 감지는 옵션을 만들 때 서버에 접속하므로 쓰지 않는다)', conn: 'Server=<호스트>;Port=3306;Database=<DB 이름>;User=<사용자>;Password=<비밀번호>', dotnet: ['8', '9'] },
      python: { pkg: 'PyMySQL>=1.1', url: 'mariadb+pymysql://<사용자>:<비밀번호>@<호스트>:3306/<DB 이름>' },
    },
    {
      id: 'oracle',
      label: 'Oracle',
      jdbc: { driver: 'com.oracle.database.jdbc:ojdbc11', url: 'jdbc:oracle:thin:@//<호스트>:1521/<서비스 이름>' },
      efCore: { pkg: 'Oracle.EntityFrameworkCore', use: 'UseOracle(connectionString)', conn: 'User Id=<사용자>;Password=<비밀번호>;Data Source=<호스트>:1521/<서비스 이름>' },
      python: { pkg: 'oracledb>=2.0', url: 'oracle+oracledb://<사용자>:<비밀번호>@<호스트>:1521/?service_name=<서비스 이름>' },
    },
    {
      id: 'sqlserver',
      label: 'SQL Server',
      jdbc: { driver: 'com.microsoft.sqlserver:mssql-jdbc', url: 'jdbc:sqlserver://<호스트>:1433;databaseName=<DB 이름>;encrypt=true;trustServerCertificate=true' },
      efCore: { pkg: 'Microsoft.EntityFrameworkCore.SqlServer', use: 'UseSqlServer(connectionString)', conn: 'Server=<호스트>,1433;Database=<DB 이름>;User Id=<사용자>;Password=<비밀번호>;TrustServerCertificate=True' },
      // pyodbc 는 실행할 때 OS 의 unixODBC 와 Microsoft ODBC Driver 18 이 있어야 한다(CI 이미지 python:<버전>에는 없다)
      python: { pkg: 'pyodbc>=5', url: 'mssql+pyodbc://<사용자>:<비밀번호>@<호스트>:1433/<DB 이름>?driver=ODBC+Driver+18+for+SQL+Server&TrustServerCertificate=yes' },
    },
  ],
};

const byId = (list, id) => list.find((x) => x.id === id);
const NAME_RE = /^[a-z][a-z0-9-]{1,48}[a-z0-9]$/;
const APP_RE = /^[a-z][a-z0-9-]{0,30}$/;
const PKG_RE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

/** Git 주소의 마지막 경로 이름(.git·끝 / 제외, 소문자). scp 형식(host:group/repo)도 된다 */
function repoName(url) {
  const last = String(url).replace(/[?#].*$/, '').replace(/[\\/]+$/, '').split(/[\\/:]/).pop() || '';
  return last.replace(/\.git$/i, '').toLowerCase();
}

/** 기본값을 채운 입력 */
function normalize(input) {
  const o = { defaultBranch: 'main', docs: [], db: 'none', node: catalog.node[0], branchLevel: catalog.branchLevels[0].id, autoMerge: catalog.autoMerge[0].id, platform: catalog.platforms[0].id, ...input };
  o.backend = { stack: 'none', ...(input.backend || {}) };
  const be = byId(catalog.backends, o.backend.stack);
  if (be && be.versions) {
    for (const [k, list] of Object.entries(be.versions)) o.backend[k] = o.backend[k] || list[0];
  }
  if (be && be.gradle) o.backend.gradle = be.gradle;
  if (!o.backend.dir) o.backend.dir = 'backend';
  if (be && be.port) o.backend.port = be.port;
  if (be && be.bootOf) o.backend.boot = be.bootOf[o.backend.egov];
  if (be && be.javaPackage && !o.backend.basePackage && o.projectName) {
    o.backend.basePackage = `${be.javaPackage}.${String(o.projectName).replace(/[^a-z0-9]/g, '')}`;
  }
  o.frontends = (input.frontends || []).map((f) => {
    const fe = byId(catalog.frontends, f.stack);
    const app = { ...f };
    if (fe) for (const [k, list] of Object.entries(fe.versions)) app[k] = app[k] || list[0];
    if (!app.dir) app.dir = `frontend/${app.name}`;
    return app;
  });
  o.docs = (o.docs || []).filter((d) => d && String(d.name || '').trim());
  // 화면에서 붙여 넣은 주소의 계정·토큰은 생성 파일(team-setup.md, .claude/settings.json)에 커밋되지 않게 지운다
  o.marketplaceUrl = String(o.marketplaceUrl || '').trim();
  let clean = '';
  try {
    clean = stripUrlCredentials(o.marketplaceUrl);
  } catch (e) {
    o.marketplaceUrlError = `마켓플레이스 주소: ${e.message}`; // 비밀값은 메시지에 없다
  }
  o.marketplaceUrlStripped = !o.marketplaceUrlError && clean !== o.marketplaceUrl;
  o.marketplaceUrl = clean;
  return o;
}

/** 입력 검증. 오류 메시지 배열(없으면 빈 배열). */
function validate(input) {
  const o = normalize(input);
  const errors = [];
  if (o.marketplaceUrlError) errors.push(o.marketplaceUrlError);
  else if (o.marketplaceUrl && repoName(o.marketplaceUrl) === String(o.projectName || '').toLowerCase()) {
    errors.push(`마켓플레이스 주소는 team-tdd 플러그인을 받는 표준 저장소 주소입니다. 만들 프로젝트(${o.projectName})의 저장소 주소를 넣지 마세요(모르면 비워 둡니다).`);
  }
  if (!NAME_RE.test(o.projectName || '')) errors.push('프로젝트 이름은 영문 소문자로 시작하는 3~50자 소문자·숫자·하이픈이어야 합니다(예: order-portal).');
  if (!/^[A-Za-z0-9._/-]+$/.test(o.defaultBranch)) errors.push('기본 브랜치 이름이 올바르지 않습니다.');
  if (!byId(catalog.backends, o.backend.stack)) errors.push(`알 수 없는 백엔드: ${o.backend.stack}`);
  if (!byId(catalog.dbs, o.db)) errors.push(`알 수 없는 DB: ${o.db}`);
  if (!byId(catalog.platforms, o.platform)) errors.push(`저장소 플랫폼은 ${catalog.platforms.map((x) => x.id).join(', ')} 중 하나여야 합니다.`);
  if (!byId(catalog.autoMerge, o.autoMerge)) errors.push(`자동 머지 예약은 ${catalog.autoMerge.map((x) => x.id).join(', ')} 중 하나여야 합니다.`);
  if (!byId(catalog.branchLevels, o.branchLevel)) errors.push(`브랜치 규칙의 기능ID 레벨은 ${catalog.branchLevels.map((x) => x.id).join(', ')} 중 하나여야 합니다.`);
  const featureDocs = o.docs.filter((d) => d.featureIds);
  if (featureDocs.length !== 1) errors.push('기능ID 의 기준인 기능구성도 문서 이름을 하나 입력하세요(브랜치 이름에 기능ID 를 씁니다).');
  if (o.backend.stack === 'none' && o.frontends.length === 0) errors.push('백엔드나 프런트 앱을 하나 이상 고르세요.');
  const beInfo = byId(catalog.backends, o.backend.stack);
  if (beInfo && beInfo.javaPackage && !PKG_RE.test(o.backend.basePackage || '')) {
    errors.push('자바 패키지는 소문자 점 표기여야 합니다(예: com.example.order).');
  }
  const be = byId(catalog.backends, o.backend.stack);
  if (be && be.versions) {
    for (const [k, list] of Object.entries(be.versions)) {
      if (!list.includes(String(o.backend[k]))) errors.push(`${be.label} 의 ${k} 버전은 ${list.join(', ')} 중 하나여야 합니다.`);
    }
  }
  if (!catalog.node.includes(String(o.node))) errors.push(`Node 버전은 ${catalog.node.join(', ')} 중 하나여야 합니다.`);
  const names = new Set(o.backend.stack !== 'none' ? ['backend'] : []);
  const dirs = new Set(o.backend.stack !== 'none' ? [o.backend.dir] : []);
  for (const f of o.frontends) {
    const fe = byId(catalog.frontends, f.stack);
    if (!fe) errors.push(`알 수 없는 프런트: ${f.stack}`);
    if (!APP_RE.test(f.name || '')) errors.push(`프런트 앱 이름 "${f.name || ''}"은 영문 소문자로 시작하는 소문자·숫자·하이픈이어야 합니다.`);
    if (names.has(f.name)) errors.push(`앱 이름 ${f.name} 이 중복됩니다.`);
    else if (dirs.has(f.dir)) errors.push(`폴더 ${f.dir} 가 중복됩니다.`);
    names.add(f.name);
    dirs.add(f.dir);
    if (fe) {
      for (const [k, list] of Object.entries(fe.versions)) {
        if (!list.includes(String(f[k]))) errors.push(`${fe.label} 의 ${k} 버전은 ${list.join(', ')} 중 하나여야 합니다.`);
      }
    }
  }
  for (const d of [...dirs]) {
    if (!/^[a-z0-9][a-z0-9/_-]*$/.test(d) || d.includes('..')) errors.push(`폴더 이름이 올바르지 않습니다: ${d}`);
  }
  return errors;
}

const GLOB_KEYS = ['main', 'test', 'classRoots', 'redInclude', 'redExclude'];

/** 프리셋을 프로필 폴더 기준으로 바꾼 tdd.config 프로필 */
function profileFrom(presetName, name, dir, overrides) {
  const p = JSON.parse(read(`profiles/${presetName}.json`));
  const pre = (g) => `${dir}/${g}`;
  const out = { name, preset: presetName, dir };
  for (const k of GLOB_KEYS) if (p[k]) out[k] = p[k].map(pre);
  for (const k of ['testCommand', 'buildCommand', 'compile', 'clean', 'red', 'run', 'isolation']) if (p[k]) out[k] = p[k];
  for (const [k, v] of Object.entries(overrides || {})) out[k] = GLOB_KEYS.includes(k) ? v.map(pre) : v;
  return out;
}

// .claude/rules/_example.md 의 paths: 를 프로필 폴더 기준으로 만든다(예: backend/src/main/**/order/**).
// 돌려주는 값: 예시 파일 내용
function rulesExample(template, profiles) {
  const paths = [];
  for (const p of profiles) {
    // 글롭에서 와일드카드가 든 칸 앞의 폴더(예: backend/src/main/** → backend/src/main). 프로필 폴더 자체는 빼고 모은다
    const dirs = [];
    for (const g of [...(p.main || []), ...(p.test || [])]) {
      const segs = g.split('/');
      const i = segs.findIndex((x) => /[*?{[]/.test(x));
      const d = segs.slice(0, i < 0 ? segs.length - 1 : i).join('/');
      if (d && d !== p.dir && !dirs.includes(d)) dirs.push(d);
    }
    const mine = dirs.length ? dirs.map((d) => `${d}/**/order/**`) : [`${p.dir}/**/order/**`];
    for (const x of mine) if (!paths.includes(x)) paths.push(x);
  }
  const [, , ...rest] = template.split('---');
  return ['---\npaths:', ...paths.map((x) => `  - "${x}"`), '---'].join('\n') + rest.join('---');
}

/**
 * DB 를 고른 백엔드 골격에 넣을 것. 백엔드나 DB 가 없으면 null.
 * supported: 그 백엔드 버전에 맞는 데이터 접근 판이 있는가(예: Pomelo 는 .NET 10 판이 없다)
 */
function dbPlan(o) {
  if (o.db === 'none' || o.backend.stack === 'none') return null;
  const db = byId(catalog.dbs, o.db);
  const be = byId(catalog.backends, o.backend.stack);
  const ef = db.efCore;
  const supported = !(o.backend.stack === 'aspnet' && ef.dotnet && !ef.dotnet.includes(String(o.backend.dotnet)));
  return { ...db, dataAccess: be.dataAccess, supported };
}

/** API 문서 도구 문구(.NET 8 은 Swashbuckle) */
function apiDocOf(be, b) {
  if (!be || !be.apiDoc) return '해당 없음(백엔드 없음)';
  return (be.apiDocOf && be.apiDocOf[b.dotnet]) || be.apiDoc;
}

/** 데이터 접근 줄(백엔드·DB 를 고른 경우) */
function dataAccessLine(o, plan) {
  const b = o.backend;
  if (!plan) return null;
  if (!plan.supported) {
    return `- 데이터 접근: 확인 필요 — ${plan.label} 용 EF Core 제공자(\`${plan.efCore.pkg}\`)는 .NET ${b.dotnet} 판이 없어 골격에 넣지 않았다(.NET ${plan.efCore.dotnet.join('·')} 만 있다). 미결 \`project-docs/open-issues/${today().compact}-db-ef-provider.md\``;
  }
  const what = {
    'spring-gradle': () => `${plan.dataAccess.label}(\`${plan.dataAccess.dep.split(':')[1]}\`) + 드라이버 \`${plan.jdbc.driver}\``,
    'egov-maven': () => `${plan.dataAccess.label}(\`${plan.dataAccess.dep.split(':')[1]}\`) + 연결 풀(\`${plan.dataAccess.pool.split(':')[1]}\`, HikariCP) + 드라이버 \`${plan.jdbc.driver}\``,
    aspnet: () => `${plan.dataAccess.label}(\`${plan.efCore.pkg}\` ${b.dotnet}.*, \`Data/AppDbContext.cs\`)`,
    fastapi: () => `${plan.dataAccess.label}(\`${plan.dataAccess.dep}\`, \`app/db.py\`) + 드라이버 \`${plan.python.pkg}\``,
  }[b.stack]();
  return `- 데이터 접근: ${what} — 생성기 기본값이다. 다른 방식을 쓰려면 결정으로 남기고 바꾼다`;
}

function stackLines(o) {
  const lines = [];
  const b = o.backend;
  const be = byId(catalog.backends, b.stack);
  if (b.stack === 'spring-gradle') {
    lines.push(`- 백엔드(\`${b.dir}\`): Java ${b.java} · Spring Boot ${b.boot} · Gradle ${b.gradle} · JUnit`);
    lines.push(`- 로컬 빌드에 JDK ${b.java} 필요(Gradle 툴체인: 그 버전 JDK 가 PC 에 있어야 빌드된다. 확인 \`java -version\`, \`project-docs/guide/team-setup.md\`)`);
    if (!String(b.boot).startsWith('3.')) {
      const st = be.startersOf[4];
      lines.push(`- Spring Boot 4 스타터 이름(3.x 와 다르다, 3.x 이름은 deprecated): 웹 \`${st.web}\`, OAuth2 클라이언트 \`${st.oauth2Client}\`, 리소스 서버 \`${st.oauth2ResourceServer}\`, 테스트는 기능별 \`-test\` 스타터(예: \`${st.webTest}\`)`);
    }
  }
  if (b.stack === 'egov-maven') {
    lines.push(`- 백엔드(\`${b.dir}\`): Java ${b.java} · eGovFrame ${b.egov} (Spring Boot ${b.boot}) · Maven · JUnit`);
    lines.push(`- 로컬 빌드에 JDK ${b.java} 이상 필요(Maven \`java.version\`, 확인 \`java -version\`)`);
  }
  if (b.basePackage && be.javaPackage) lines.push(`- 자바 기본 패키지: \`${b.basePackage}\``);
  if (b.stack === 'aspnet') lines.push(`- 백엔드(\`${b.dir}\`): C# · ASP.NET Core (.NET ${b.dotnet}) · xUnit`);
  if (b.stack === 'fastapi') lines.push(`- 백엔드(\`${b.dir}\`): Python ${b.python} · FastAPI · pytest`);
  for (const f of o.frontends) {
    if (f.stack === 'react') lines.push(`- 프런트 ${f.name}(\`${f.dir}\`): React ${f.react} · Vite 6 · Vitest · Testing Library (Node ${o.node})`);
    if (f.stack === 'vue') lines.push(`- 프런트 ${f.name}(\`${f.dir}\`): Vue ${f.vue} · Vite 6 · Vitest · Vue Test Utils (Node ${o.node})`);
    if (f.stack === 'angular') lines.push(`- 프런트 ${f.name}(\`${f.dir}\`): Angular ${f.angular} · Vitest (unit-test 빌더) (Node ${o.node})`);
    if (f.stack === 'flutter') lines.push(`- 프런트 ${f.name}(\`${f.dir}\`): Flutter (${f.flutter}) · flutter_test`);
  }
  const proxied = o.frontends.filter((f) => ['react', 'vue', 'angular'].includes(f.stack));
  if (b.port && proxied.length) {
    lines.push(`- 로컬 실행: 백엔드는 \`http://localhost:${b.port}\`, 프런트(${proxied.map((f) => f.name).join(', ')}) 개발 서버는 \`/api\` 요청을 백엔드로 넘긴다(Vite \`vite.config.js\`의 \`server.proxy\`, Angular \`proxy.conf.cjs\`). 백엔드를 다른 포트로 띄우면 프런트 개발 서버를 환경변수 \`BACKEND_URL=http://localhost:<포트>\`로 띄운다(설정 파일은 고치지 않는다). 기본 포트를 바꾸면 그 파일도 바꾼다.`);
  }
  const db = byId(catalog.dbs, o.db);
  lines.push(o.db === 'none' ? '- DB: 없음' : `- DB: ${db.label} (접속 정보는 환경변수로 주고 저장소에 넣지 않는다, \`project-docs/guide/env.md\`)`);
  const da = dataAccessLine(o, dbPlan(o));
  if (da) lines.push(da);
  if (b.stack === 'egov-maven' && o.db !== 'none') {
    lines.push(`- MyBatis 설정: 확인 필요 — SqlSessionFactory·매퍼 위치를 골격에 넣지 않았다(미결 \`project-docs/open-issues/${today().compact}-mybatis-config.md\`). 정해지면 결정으로 남기고 이 줄을 고친다`);
  }
  return lines;
}

/** env.md 의 변수 표 행과 로컬 실행 안내 */
function envDoc(o) {
  const b = o.backend;
  const plan = dbPlan(o);
  const rows = [];
  const run = [];
  if (plan && plan.supported) {
    if (b.stack === 'spring-gradle' || b.stack === 'egov-maven') {
      const where = `\`${b.dir}/src/main/resources/application.yml\`(Spring Boot 가 환경변수를 그대로 읽는다)`;
      rows.push(`| \`SPRING_DATASOURCE_URL\` | ${plan.label} 접속 주소 | \`${plan.jdbc.url}\` | 실행할 때 예 | ${where} |`);
      rows.push(`| \`SPRING_DATASOURCE_USERNAME\` | DB 사용자 | \`<사용자>\` | 실행할 때 예 | 같음 |`);
      rows.push(`| \`SPRING_DATASOURCE_PASSWORD\` | DB 비밀번호 | \`<비밀번호>\` | 실행할 때 예 | 같음 |`);
      const cmd = b.stack === 'spring-gradle' ? './gradlew bootRun' : 'mvn spring-boot:run';
      const test = b.stack === 'spring-gradle' ? './gradlew test' : 'mvn -q test';
      run.push(`- 백엔드 실행(\`${cmd}\`)은 위 DB 변수가 있어야 뜬다. 없으면 DataSource 자동 구성이 "Failed to configure a DataSource: 'url' attribute is not specified"로 실패해 기동하지 않는다. 테스트(\`${test}\`)는 DB 없이 돈다(예시 테스트는 \`@WebMvcTest\`로 웹 계층만 띄운다).`);
      run.push(b.stack === 'spring-gradle' ? '- JPA 는 기동할 때 DB 에 접속한다(연결 풀 HikariCP, `spring-boot-starter-data-jpa`에 포함). 접속이 안 되면 기동이 실패한다.' : '- 연결 풀(HikariCP, `spring-boot-starter-jdbc`)은 기동 때 접속하지 않고 DB 를 처음 쓸 때 접속한다. 접속 주소가 틀려도 기동은 되고 DB 를 쓰는 첫 요청에서 오류가 난다. MyBatis 설정은 CLAUDE.md "MyBatis 설정" 줄과 미결을 본다.');
      run.push('- PowerShell 예(값은 각자 넣는다):');
      run.push('  ```powershell');
      run.push(`  $env:SPRING_DATASOURCE_URL="${plan.jdbc.url}"`);
      run.push('  $env:SPRING_DATASOURCE_USERNAME="<사용자>"');
      run.push('  $env:SPRING_DATASOURCE_PASSWORD="<비밀번호>"');
      run.push(`  ${cmd}`);
      run.push('  ```');
      run.push('- API 문서: 실행 뒤 `http://localhost:' + b.port + '/swagger-ui.html`(문서 JSON `/v3/api-docs`).');
    }
    if (b.stack === 'aspnet') {
      rows.push(`| \`ConnectionStrings__Default\` | ${plan.label} 연결 문자열 | \`${plan.efCore.conn}\` | 실행할 때 예 | \`appsettings.json\` \`ConnectionStrings:Default\`(빈 값, 환경변수가 덮어쓴다) |`);
      run.push('- 백엔드 실행(`dotnet run --project src/<앱>.Api`)에서 DB 를 쓰는 API 는 위 변수가 있어야 한다. 테스트(`dotnet test`)는 DB 없이 돈다(DbContext 는 처음 쓸 때 접속한다).');
      run.push('- PowerShell 예: `$env:ConnectionStrings__Default="<연결 문자열>"`');
    }
    if (b.stack === 'fastapi') {
      rows.push(`| \`DATABASE_URL\` | ${plan.label} 접속 주소(SQLAlchemy URL) | \`${plan.python.url}\` | 실행할 때 예 | \`${b.dir}/app/db.py\` \`get_engine()\`(처음 쓸 때 읽는다) |`);
      run.push('- 백엔드 실행에서 DB 를 쓰는 API 는 위 변수가 있어야 한다. 테스트(`python -m pytest`)는 DB 없이 돈다(엔진은 import 때 만들지 않는다).');
      run.push('- PowerShell 예: `$env:DATABASE_URL="<접속 주소>"`');
      if (o.db === 'sqlserver') run.push('- SQL Server(`pyodbc`)는 실행 PC·이미지에 unixODBC 와 Microsoft ODBC Driver 18 for SQL Server 가 있어야 접속된다(Windows 는 드라이버 설치). CI 이미지(`python:<버전>`)에는 없다.');
    }
  }
  if (plan && plan.supported && o.db === 'sqlserver') {
    run.push('- SQL Server 예시의 인증서 신뢰 옵션(`trustServerCertificate=true`·`TrustServerCertificate=True`·`TrustServerCertificate=yes`)은 로컬 개발용이다. 운영은 인증서를 검증한다(옵션을 빼고 신뢰할 수 있는 인증서를 쓴다).');
  }
  const proxied = o.frontends.filter((f) => ['react', 'vue', 'angular'].includes(f.stack));
  if (b.port && proxied.length) {
    for (const f of proxied) {
      const file = f.stack === 'angular' ? 'proxy.conf.cjs' : 'vite.config.js';
      rows.push(`| \`BACKEND_URL\` | 프런트 ${f.name} 개발 서버의 \`/api\` 프록시 대상(백엔드를 다른 포트로 띄울 때) | \`http://localhost:<포트>\` | 아니오(기본 \`http://localhost:${b.port}\`) | \`${f.dir}/${file}\` |`);
    }
  }
  if (!rows.length) rows.push('| (없음) | 아직 쓰는 환경변수가 없다 | - | - | - |');
  if (!run.length) run.push('- 특별한 설정 없이 CLAUDE.md "구성과 명령" 표의 실행 명령으로 띄운다.');
  return { rows: rows.join('\n'), run: run.join('\n') };
}

/** 테스트 DB·스키마 준비 미결 파일 */
function testSchemaIssue(o, d, ciFile) {
  const db = byId(catalog.dbs, o.db);
  return `---
title: 테스트 DB·스키마 준비 방법
date: ${d.iso}
area: db
ids: []
status: 미결
---

## 확인할 것

1. DB(${db.label})에 기대는 테스트(리포지터리·통합 테스트)는 어느 DB 로 돌리나? (같은 DB 를 컨테이너로 / 공용 개발 DB 의 테스트 전용 스키마 / 메모리 DB)
2. 테스트 스키마(테이블·초기 데이터)는 어떻게 만드나? (\`project-docs/db/\` 스크립트를 테스트 전에 실행 / 마이그레이션 도구 / ORM 자동 생성)
3. CI(\`${ciFile}\`)에서도 같은 방법으로 돌리나? DB 서비스가 필요하면 \`tdd.config.json\`의 \`profiles[].ci.services\`를 쓴다(\`project-docs/guide/tdd.md\` "생성 CI 확장 지점").

## 지금 상태

생성 골격에는 DB 에 접속하지 않는 예시 테스트만 있다. DB 에 기대는 테스트를 어떻게 돌릴지는 정하지 않았고, 가정해서 테스트 DB 도구(Testcontainers·H2 등)를 넣지 않았다. CLAUDE.md 기술 스택의 \`테스트 DB·스키마 준비\` 줄은 "확인 필요"다.

## 선택지

- 같은 DB 를 컨테이너로 띄운다(Testcontainers 등): 운영과 같은 방언. 개발 PC·CI 에 Docker 가 필요하다.
- 공용 개발 DB 의 테스트 전용 스키마: 설치가 없다. 테스트·사람끼리 데이터가 섞일 수 있고 CI 에서 접속이 돼야 한다.
- 메모리 DB(H2·SQLite 등): 빠르다. 방언 차이로 운영과 다르게 동작할 수 있다.

## 추천

없음 — 팀의 CI 환경(Docker 사용 가능 여부)과 DB 접근 정책을 모른다. 결정은 사람이 한다.

## 영향 받는 곳

CLAUDE.md \`테스트 DB·스키마 준비\` 줄, \`db-script\` 스킬, \`tdd.config.json\` 프로필(\`isolation\`·\`ci\`), \`project-docs/guide/env.md\`
`;
}

/** eGovFrame + DB: MyBatis 설정 미결 파일(PM 결정: 골격에 넣지 않고 프로젝트가 고른다) */
function mybatisIssue(o, d) {
  const pkg = o.backend.basePackage;
  const fence = '```';
  return `---
title: MyBatis 설정 — SqlSessionFactory·매퍼 위치
date: ${d.iso}
area: db
ids: []
status: 미결
---

## 확인할 것

1. 매퍼를 어디에 어떤 방식으로 둘까? (XML 매퍼 / 애너테이션 매퍼, XML 위치)
2. SqlSessionFactory 를 어떻게 설정할까? (설정 클래스로 직접 / 다른 방식)
3. eGovFrame 관례(\`EgovAbstractMapper\` 상속 DAO, \`@Mapper\` 인터페이스 등) 중 무엇을 쓸까?

## 지금 상태

골격에는 eGovFrame 데이터 처리(\`egovframe-rte-psl-dataaccess\`, mybatis·mybatis-spring 포함)와 연결 풀(\`spring-boot-starter-jdbc\`, HikariCP)만 넣었다. DataSource·JdbcTemplate·트랜잭션 관리자는 Spring Boot 가 자동으로 만든다. SqlSessionFactory·매퍼 위치 설정은 가정해서 넣지 않았다. CLAUDE.md 의 \`MyBatis 설정\` 줄은 "확인 필요"다.

## 선택지

1. XML 매퍼(\`src/main/resources/mapper/**/*.xml\`) + 설정 클래스에서 \`SqlSessionFactoryBean\`을 직접 만든다(아래 예시). 매퍼 위치·설정을 코드에서 바로 본다.
2. 다른 방식(애너테이션 매퍼만 쓰기, mybatis-spring-boot-starter 자동 구성 추가 — 새 의존성이라 승인 필요 — 등): 팀이 정한다.

최소 예시(선택지 1, \`src/main/java/${pkg.replace(/\./g, '/')}/config/MyBatisConfig.java\`). eGovFrame 5.0.0 이 끌어오는 mybatis-spring 3.0.5·mybatis 3.5.19 로 컴파일·실제 MySQL 접속을 확인했다(team-tdd 표준, 2026-12-18):

${fence}java
package ${pkg}.config;

import javax.sql.DataSource;

import org.apache.ibatis.session.SqlSessionFactory;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

/** MyBatis 설정: Spring Boot 가 만든 DataSource 를 주입받는다. 매퍼 XML 은 src/main/resources/mapper/ 아래. */
@Configuration
public class MyBatisConfig {

    @Bean
    public SqlSessionFactory sqlSessionFactory(DataSource dataSource) throws Exception {
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(dataSource);
        factory.setMapperLocations(new PathMatchingResourcePatternResolver().getResources("classpath*:mapper/**/*.xml"));
        return factory.getObject();
    }

    @Bean
    public SqlSessionTemplate sqlSessionTemplate(SqlSessionFactory sqlSessionFactory) {
        return new SqlSessionTemplate(sqlSessionFactory);
    }
}
${fence}

- \`classpath*:\`는 여러 jar·폴더의 매퍼를 모두 찾는다(\`classpath:\`는 첫 위치만). 매퍼가 하나도 없어도 기동한다.
- 예시 테스트(\`@WebMvcTest\`)는 이 설정 클래스를 읽지 않아 DB 없이 그대로 돈다.

## 추천

없음 — 매퍼 방식·eGovFrame 관례 선택은 팀 규칙이다. 결정은 사람이 한다.

## 영향 받는 곳

\`${o.backend.dir}\` 골격(설정 클래스·\`src/main/resources/mapper/\`), CLAUDE.md 의 \`MyBatis 설정\` 줄, \`db-script\` 스킬(테이블과 매퍼 이름)
`;
}

/** 백엔드 버전에 맞는 EF Core 제공자가 없을 때의 미결 파일 */
function efProviderIssue(o, d) {
  const db = byId(catalog.dbs, o.db);
  const ef = db.efCore;
  return `---
title: ${db.label} EF Core 제공자 — .NET ${o.backend.dotnet} 판 없음
date: ${d.iso}
area: db
ids: []
status: 미결
---

## 확인할 것

1. .NET ${o.backend.dotnet} 에서 ${db.label} 에 어떤 데이터 접근(EF Core 제공자 등)을 쓰나?

## 지금 상태

생성기 기본 제공자 \`${ef.pkg}\`는 .NET ${ef.dotnet.join('·')} 판만 있다(.NET ${o.backend.dotnet} 판 없음, 2026-12-18 NuGet 확인, 최신 9.0.0). 그래서 골격에 EF Core·DbContext 를 넣지 않았다. 가정해서 다른 제공자를 넣지 않았다. .NET ${ef.dotnet[ef.dotnet.length - 1]} 로 만들면 기본 제공자를 그대로 쓴다.

## 선택지

1. \`${ef.pkg}\`의 .NET ${o.backend.dotnet} 판을 기다린다: MySQL·MariaDB 모두 지원한다. 그동안 DB 를 쓰는 기능을 만들 수 없다.
2. Oracle 공식 \`MySql.EntityFrameworkCore\` 10.x 를 쓴다: MySQL 전용이고 MariaDB 미지원이다. 이 표준에서 빌드 확인하지 않았다.

## 추천

없음 — 제공자 선택(공식 지원 범위·라이선스·MariaDB 여부)은 팀이 정한다.

## 영향 받는 곳

\`${o.backend.dir}\` 골격(\`Program.cs\`·csproj), CLAUDE.md 기술 스택의 데이터 접근 줄, \`project-docs/guide/env.md\`
`;
}

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return { compact: `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`, iso: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` };
}

function generate(input) {
  const errors = validate(input);
  if (errors.length) throw new Error(errors.join('\n'));
  const o = normalize(input);
  const pf = byId(catalog.platforms, o.platform);
  const github = pf.id === 'github';
  const ciFile = github ? WORKFLOW_FILE : '.gitlab-ci.yml';
  const files = [];
  const add = (p, content) => files.push({ path: p, content });
  const postSteps = [];
  const notes = [];
  const profiles = [];
  const withBranch = (s) =>
    s
      .split('{{DEFAULT_BRANCH}}').join(o.defaultBranch)
      .split('{{MARKETPLACE_URL}}').join(o.marketplaceUrl || '<마켓플레이스 Git 주소>');

  // 1. 언어별 골격과 프로필
  const parts = [];
  const be = byId(catalog.backends, o.backend.stack);
  if (o.backend.stack !== 'none') {
    const plan = dbPlan(o);
    const springdoc = be.springdocOf ? be.springdocOf[o.backend.stack === 'egov-maven' ? o.backend.egov : o.backend.boot] : undefined;
    const sk = skeletons.backend[o.backend.stack]({
      ...o.backend,
      projectName: o.projectName,
      displayName: o.displayName,
      db: plan && plan.supported ? plan : null,
      springdoc,
      swashbuckle: be.swashbuckle,
    });
    parts.push({ dir: o.backend.dir, sk });
    profiles.push(profileFrom(be.preset, 'backend', o.backend.dir, sk.profile));
    if (!be.verified) notes.push(`${be.label} 골격은 이 표준에서 실제 빌드·테스트를 확인하지 않았다. 처음 빌드할 때 오류가 나면 표준 담당에게 알려 주세요.`);
  }
  for (const f of o.frontends) {
    const fe = byId(catalog.frontends, f.stack);
    const sk = skeletons.frontend[f.stack](o, f);
    parts.push({ dir: f.dir, sk });
    profiles.push(profileFrom(fe.preset, f.name, f.dir, sk.profile));
    if (!fe.verified) notes.push(`${fe.label}(${f.name}) 골격은 이 표준에서 실제 빌드·테스트를 확인하지 않았다.`);
  }
  for (const { dir, sk } of parts) {
    for (const fl of sk.files) add(`${dir}/${fl.path}`, fl.content);
    for (const s of sk.postSteps) postSteps.push({ ...s, dir });
    notes.push(...sk.notes);
  }
  // JS 프런트: CI 는 npm ci 라 package-lock.json 이 저장소에 있어야 한다(골격에는 없다)
  const jsApps = o.frontends.filter((f) => ['react', 'vue', 'angular'].includes(f.stack));
  if (jsApps.length) {
    notes.push(
      `package-lock.json: CI 는 npm ci 라 lock 파일이 있어야 한다. 생성기가 첫 커밋 전에 ${jsApps.map((f) => f.dir).join(', ')} 에서 npm install --package-lock-only 로 만들어 첫 커밋에 넣는다(네트워크·npm 레지스트리 필요). 결과에 package-lock 단계 실패가 보이면 첫 push 전에 그 폴더에서 npm install 하고 package-lock.json 을 커밋한다.`,
    );
  }
  const plan = dbPlan(o);
  if (o.backend.stack === 'spring-gradle') {
    notes.push(`로컬 빌드에 JDK ${o.backend.java} 가 필요하다(Gradle 툴체인). 그 버전 JDK 가 없는 PC 에서는 "No locally installed toolchains match" 오류로 빌드가 실패한다. java -version 으로 확인하고 설치한다(CI 는 eclipse-temurin:${o.backend.java}-jdk 이미지라 상관없다).`);
  }
  if (plan && plan.supported) {
    notes.push('DB 접속 정보는 골격에 넣지 않았다. 백엔드를 실행하려면 환경변수가 필요하다(project-docs/guide/env.md). 예시 테스트는 DB 없이 돈다.');
  }
  if (plan && !plan.supported) {
    notes.push(`${plan.label} 용 EF Core 제공자(${plan.efCore.pkg})는 .NET ${o.backend.dotnet} 판이 없어 골격에 데이터 접근을 넣지 않았다. 미결 project-docs/open-issues/${today().compact}-db-ef-provider.md 를 보고 정한다.`);
  }
  if (o.db !== 'none') notes.push(`테스트 DB·스키마 준비 방법은 미결로 남겼다(project-docs/open-issues/${today().compact}-db-test-schema.md). 정해지면 결정으로 남기고 CLAUDE.md 의 "테스트 DB·스키마 준비" 줄을 고친다.`);
  const config = github ? { platform: 'github', profiles } : { profiles };
  add('tdd.config.json', JSON.stringify(config, null, 2) + '\n');

  // 2. tools/tdd (CI·팀원이 플러그인 없이 쓰는 스크립트 복사본)
  const version = JSON.parse(read('.claude-plugin/plugin.json')).version;
  add('tools/tdd/check-test-isolation.cjs', read('scripts/check-test-isolation.cjs'));
  add('tools/tdd/list-docs.cjs', read('scripts/list-docs.cjs'));
  add('tools/tdd/changed-profiles.cjs', read('scripts/changed-profiles.cjs'));
  add('tools/tdd/lib/tdd-config.cjs', read('scripts/lib/tdd-config.cjs'));
  add('tools/tdd/qa-draft.cjs', read('scripts/qa-draft.cjs'));
  add('tools/tdd/qa-export.cjs', read('scripts/qa-export.cjs'));
  for (const lib of ['qa-doc', 'test-names', 'xlsx']) add(`tools/tdd/lib/${lib}.cjs`, read(`scripts/lib/${lib}.cjs`));
  add(
    'tools/tdd/README.md',
    `# tools/tdd\n\nteam-tdd 플러그인(버전 ${version})이 관리하는 스크립트 복사본이다. 직접 고치지 말고 Claude Code 에서 \`/team-tdd:init-project\`(갱신 모드)로 다시 받는다.\n\n- \`check-test-isolation.cjs\` 테스트 격리 검사\n- \`list-docs.cjs\` 결정·미결 목록\n- \`changed-profiles.cjs\` 바뀐 프로필 판정(GitHub Actions)\n- \`qa-draft.cjs\` 시험 문서 초안(새 테스트 이름으로 케이스 표)\n- \`qa-export.cjs\` 제출용 시험 절차서·결과서 엑셀, \`--check\` 형식 검사\n`,
  );

  // 3. CLAUDE.md
  const profileTable = [
    '| 프로필 | 폴더 | 테스트 | 빌드(CI) | 실행 |',
    '|---|---|---|---|---|',
    ...profiles.map((p) => `| ${p.name} | \`${p.dir}\` | \`${p.testCommand}\` | \`${p.buildCommand}\` | ${p.run ? `\`${p.run}\`` : '-'} |`),
  ].join('\n');
  const docPriority = [
    '1. 결정사항 (`project-docs/decisions/`)',
    ...o.docs.map((d, i) => `${i + 2}. ${d.name}${d.featureIds ? ' (기능ID 기준)' : ''}${d.purpose ? ` — ${d.purpose}` : ''}`),
  ];
  // 브랜치 규칙: 기능ID 기준, 레벨만 고른다
  const level = byId(catalog.branchLevels, o.branchLevel);
  const featureDoc = o.docs.find((d) => d.featureIds).name;
  const branchRule = [
    `\`feature/${level.pattern}-<계정>-<YYMMDD>\` (예: \`feature/${level.example}-<계정>-261208\`). 기능ID 는 ${featureDoc} 의 ${level.idDesc}, 계정은 ${pf.name} 계정, 날짜는 브랜치를 만든 날.`,
    ...(level.id === '2-3'
      ? [
          '  기능 하나가 같은 2레벨 아래 3레벨 여러 개를 덮으면 2레벨 ID 브랜치를 쓴다(예: `feature/AN1-<계정>-261208`). 기능ID 의 점(.)은 브랜치에서 하이픈(-)으로 바꾼다(예: `AN1.1` → `feature/AN1-1-<계정>-261208`). 커밋·MR 제목에는 원래 기능ID(`AN1.1`)를 쓴다.',
        ]
      : []),
    '  기능ID 가 없는 공통 작업(공통 레이아웃·스타일·공통 컴포넌트·빌드 설정 등)은 `feature/common-<짧은 영문>-<계정>-<YYMMDD>` (예: `feature/common-layout-<계정>-261208`).',
    '  버그 수정은 접두어만 `fix/`로 바꿔 같은 형식을 쓰고, 문서·설정은 `docs/`·`chore/` 뒤에 짧은 영문 이름을 쓴다.',
  ].join('\n');
  const extraId = o.idRule && o.idRule.trim() && o.idRule.trim() !== '없음' ? `\n  그 밖의 식별자: ${o.idRule.trim()}` : '';
  const idRule = `기능ID 는 ${featureDoc} 의 ${level.idDesc}. 브랜치·커밋·MR 에 기능ID 를 남긴다.${extraId}`;
  const fill = {
    PROJECT_NAME: o.displayName || o.projectName,
    OVERVIEW: [o.overview || '(개요를 적는다)', '', `- 저장소 폴더: \`${o.projectName}\``].join('\n'),
    PROFILE_TABLE: profileTable,
    DEFAULT_BRANCH: o.defaultBranch,
    DOC_PRIORITY: docPriority.join('\n'),
    BRANCH_RULE: branchRule,
    ID_RULE: idRule,
    PLATFORM: pf.claude,
    AUTO_MERGE: byId(catalog.autoMerge, o.autoMerge).text[pf.id],
    STACK: stackLines(o).join('\n'),
    API_DOC_TOOL: apiDocOf(be, o.backend),
    TEST_SCHEMA:
      o.db === 'none'
        ? '해당 없음(DB 없음)'
        : `확인 필요(미결 \`project-docs/open-issues/${today().compact}-db-test-schema.md\`. 정해지면 결정으로 남기고 이 줄을 고친다)`,
  };
  add('CLAUDE.md', read('templates/CLAUDE.md').replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => (k in fill ? fill[k] : m)));

  // 4. project-docs, MR 템플릿, .claude
  for (const p of ['decisions/README.md', 'decisions/_template.md', 'open-issues/README.md', 'open-issues/_template.md', 'specs/README.md', 'guide/tdd.md', 'guide/dev-workflow.md', 'guide/team-setup.md', 'guide/remote-setup.md', 'guide/qa.md', 'qa/_template.md', 'qa/README.md', 'qa/qa-docs.json']) {
    add(`project-docs/${p}`, withBranch(read(`templates/project-docs/${p}`)));
  }
  const env = envDoc(o);
  add('project-docs/guide/env.md', read('templates/project-docs/guide/env.md').split('{{ENV_ROWS}}').join(env.rows).split('{{ENV_RUN}}').join(env.run));
  // MR·PR 템플릿은 같은 원본(두 벌 두지 않는다)
  const mrTemplate = withBranch(read('templates/gitlab/merge_request_templates/Default.md'));
  add(github ? '.github/pull_request_template.md' : '.gitlab/merge_request_templates/Default.md', mrTemplate);
  add('.claude/rules/_example.md', rulesExample(read('templates/claude/rules-example.md'), profiles));
  if (o.marketplaceUrl) add('.claude/settings.json', read('templates/claude/settings.json').replace('"{{MARKETPLACE_URL}}"', () => JSON.stringify(o.marketplaceUrl)));
  if (o.marketplaceUrlStripped) notes.push('마켓플레이스 주소에서 계정·토큰을 지웠다. 인증은 각 PC 의 git 자격 증명(credential helper·SSH 키)으로 한다.');

  // 5. 결정 기록(이 프로젝트를 만든 선택)
  const d = today();
  add(
    `project-docs/decisions/${d.compact}-dev-process-team-tdd.md`,
    `---
title: team-tdd 표준으로 프로젝트를 만든다 — 구성·스택·협업 규칙
date: ${d.iso}
area: dev-process
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

프로젝트 생성 화면에서 고른 값이다.

${stackLines(o).join('\n')}
- 기본 브랜치: \`${o.defaultBranch}\`
- 저장소 플랫폼: ${pf.claude}
- 브랜치 이름: ${fill.BRANCH_RULE}
- 식별자: ${fill.ID_RULE}
- 기준 문서 우선순위: ${docPriority.map((l) => l.replace(/^\d+\. /, '')).join(' → ')}
- 개발 방식: team-tdd 표준(TDD, 스텁 → 테스트 → 구현 커밋, 역할 세션, 테스트 격리 검사). 프로필은 \`tdd.config.json\`.

## 이유

새 프로젝트를 팀 공통 표준(team-tdd ${version})으로 시작하기 위해.

## 영향

CLAUDE.md, tdd.config.json, ${ciFile}, project-docs, tools/tdd 를 만들었다. 기준 문서 원본은 \`project-docs/specs/\`에 커밋한다.

## 관련

없음
`,
  );

  if (o.db !== 'none') add(`project-docs/open-issues/${d.compact}-db-test-schema.md`, testSchemaIssue(o, d, ciFile));
  if (plan && !plan.supported) add(`project-docs/open-issues/${d.compact}-db-ef-provider.md`, efProviderIssue(o, d));
  if (plan && o.backend.stack === 'egov-maven') add(`project-docs/open-issues/${d.compact}-mybatis-config.md`, mybatisIssue(o, d));

  // 6. CI, 저장소 기본 파일
  if (github) {
    add(WORKFLOW_FILE, generateActions(config, { defaultBranch: o.defaultBranch }));
    notes.push("GitHub 저장소 설정: 기본 브랜치 보호(또는 규칙 세트)에서 필수 체크로 team-tdd 하나를 지정한다(프로필 job 이 건너뛰어져도 team-tdd 가 결과를 모은다). 자동 머지를 쓰려면 Settings > General 의 'Allow auto-merge'도 켠다.");
    notes.push('워크플로 파일(.github/workflows/)을 push 하려면 gh 토큰에 workflow 권한이 필요하다: gh auth refresh -s workflow');
  } else add('.gitlab-ci.yml', generateCi(config));
  add(
    '.gitignore',
    ['# 개인 파일', 'local/', '.env', '.env.*', '', '# 빌드 산출물·의존성', 'build/', '.gradle/', '.gradle-home/', 'target/', '.m2/', 'bin/', 'obj/', '.nuget/', 'node_modules/', 'dist/', '.npm/', '__pycache__/', '.venv/', '.pytest_cache/', '.pip-cache/', '.dart_tool/', '.pub-cache/', '.junit/', '', '# IDE', '.idea/', '.vscode/', '*.iml', ''].join('\n'),
  );
  add('.gitattributes', '* text=auto eol=lf\n*.bat text eol=crlf\n*.cmd text eol=crlf\n*.ps1 text eol=crlf\n*.sln text eol=crlf\n*.jar binary\n');
  add(
    'README.md',
    `# ${o.displayName || o.projectName}

${o.overview || ''}

## 구성
${profileTable}

## 시작하기
1. 팀원 설정: [project-docs/guide/team-setup.md](project-docs/guide/team-setup.md) (team-tdd 플러그인, ${pf.cli}). 원격 저장소 처음 연결: [project-docs/guide/remote-setup.md](project-docs/guide/remote-setup.md)
2. 개발 방식: [project-docs/guide/dev-workflow.md](project-docs/guide/dev-workflow.md) — 스텁 → 테스트 → 구현, 역할 세션
3. 규칙: [CLAUDE.md](CLAUDE.md)
4. 기준 문서 원본: [project-docs/specs/](project-docs/specs/README.md) 에 커밋한다
`,
  );

  return { files, config, postSteps, notes, options: o };
}

module.exports = { catalog, validate, generate, normalize, rulesExample, dbPlan };
