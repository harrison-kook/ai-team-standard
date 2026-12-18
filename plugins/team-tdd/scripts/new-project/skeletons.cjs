// 언어·프레임워크별 최소 골격: 빌드 파일 + 예시 코드 1개 + 예시 테스트 1개.
// 각 함수는 { files: [{path, content}], profile: {...tdd.config 프로필 덮어쓸 값}, postSteps: [], notes: [] } 를 돌려준다.
// 경로는 프로필 폴더(dir) 기준이며 generate.cjs 가 앞에 폴더를 붙인다.
'use strict';

const pascal = (s) => s.split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
const snake = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const json = (o) => JSON.stringify(o, null, 2) + '\n';

/**
 * Gradle group·Maven groupId. 기본 패키지의 마지막 칸이 프로젝트 이름에서 만든 칸이면 뺀 값(package = group + artifact),
 * 아니면 기본 패키지 전체(예: kr.co.acme 를 직접 주면 kr.co 가 아니라 kr.co.acme).
 */
function groupOf(basePackage, projectName) {
  const parts = String(basePackage).split('.');
  const fromName = String(projectName || '').replace(/[^a-z0-9]/g, '');
  return parts.length > 1 && parts[parts.length - 1] === fromName ? parts.slice(0, -1).join('.') : String(basePackage);
}

// ---------- Java · Spring Boot ----------

// Spring Boot 4 는 MockMvc 자동 설정이 webmvc 테스트 모듈로 옮겨졌다(3.x 와 패키지가 다르다).
const MOCKMVC_IMPORT = {
  3: 'org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc',
  4: 'org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc',
};
const bootMajor = (v) => (String(v).startsWith('3.') ? 3 : 4);
// DB 를 넣으면 예시 테스트는 웹 계층만 띄운다(DB 접속 정보 없이 돈다). 패키지는 Boot 4·3 이 다르다.
const WEBMVCTEST_IMPORT = {
  3: 'org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest',
  4: 'org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest',
};

/** application.yml: DB 를 고르면 접속 자리(환경변수 주석)만 둔다. 값은 넣지 않는다 */
function applicationYml(o) {
  if (!o.db) return `spring:
  application:
    name: ${o.projectName}
`;
  return `spring:
  application:
    name: ${o.projectName}
  # DB(${o.db.label}) 접속 정보는 저장소에 넣지 않는다. 환경변수로 준다(Spring Boot 가 그대로 읽는다):
  #   SPRING_DATASOURCE_URL=${o.db.jdbc.url}
  #   SPRING_DATASOURCE_USERNAME=<사용자>
  #   SPRING_DATASOURCE_PASSWORD=<비밀번호>
  # 자세한 것은 project-docs/guide/env.md${o.db.dataAccess.dep.includes('data-jpa') ? `
  jpa:
    open-in-view: false` : ''}
`;
}

function springTest(pkg, o, major) {
  const head = `package ${pkg};

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
`;
  const body = `
    @Autowired
    MockMvc mockMvc;

    @Test
    void 서버_상태는_UP() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
    }
}
`;
  if (o.db) {
    return `${head}import ${WEBMVCTEST_IMPORT[major]};
import org.springframework.test.web.servlet.MockMvc;

/** 예시 테스트: 골격이 빌드·테스트되는지 확인한다. 웹 계층만 띄워 DB 접속 없이 돈다. */
@WebMvcTest(HealthController.class)
class HealthControllerTest {
${body}`;
  }
  return `${head}import org.springframework.boot.test.context.SpringBootTest;
import ${MOCKMVC_IMPORT[major]};
import org.springframework.test.web.servlet.MockMvc;

/** 예시 테스트: 골격이 빌드·테스트되는지 확인한다. */
@SpringBootTest
@AutoConfigureMockMvc
class HealthControllerTest {
${body}`;
}

function springSources(o, major) {
  const pkg = o.basePackage;
  const dir = pkg.replace(/\./g, '/');
  return [
    {
      path: `src/main/java/${dir}/Application.java`,
      content: `package ${pkg};

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class Application {

    public static void main(String[] args) {
        SpringApplication.run(Application.class, args);
    }
}
`,
    },
    {
      path: `src/main/java/${dir}/HealthController.java`,
      content: `package ${pkg};

import java.util.Map;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** 예시 API: 서버 상태. 첫 기능을 만들면 지워도 된다. */
@RestController
public class HealthController {

    @GetMapping("/api/health")
    public Map<String, String> health() {
        return Map.of("status", "UP");
    }
}
`,
    },
    {
      path: `src/test/java/${dir}/HealthControllerTest.java`,
      content: springTest(pkg, o, major),
    },
    { path: 'src/main/resources/application.yml', content: applicationYml(o) },
  ];
}

function springGradle(o) {
  const group = groupOf(o.basePackage, o.projectName);
  const major = bootMajor(o.boot);
  const [web, webTest] = major === 3 ? ['spring-boot-starter-web', 'spring-boot-starter-test'] : ['spring-boot-starter-webmvc', 'spring-boot-starter-webmvc-test'];
  return {
    files: [
      {
        path: 'build.gradle',
        content: `plugins {
    id 'java'
    id 'org.springframework.boot' version '${o.boot}'
}

group = '${group}'
version = '0.0.1-SNAPSHOT'

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(${o.java})
    }
}

repositories {
    mavenCentral()
}

dependencies {
    // 버전은 Spring Boot BOM 이 관리한다(직접 쓰지 않는다)
    implementation platform(org.springframework.boot.gradle.plugin.SpringBootPlugin.BOM_COORDINATES)
    implementation 'org.springframework.boot:${web}'
${o.db ? `    implementation '${o.db.dataAccess.dep}'
    runtimeOnly '${o.db.jdbc.driver}'
` : ''}${o.springdoc ? `    // API 문서(Swagger UI /swagger-ui.html, /v3/api-docs). Spring Boot BOM 밖이라 Spring Boot ${o.boot} 기준 판을 고정한다(Boot 를 올리면 맞는 판으로 함께 올린다)
    implementation 'org.springdoc:springdoc-openapi-starter-webmvc-ui:${o.springdoc}'
` : ''}
    testImplementation 'org.springframework.boot:${webTest}'
    testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}

tasks.named('test') {
    useJUnitPlatform()
    // CI 에서만 테스트를 병렬로 돌린다(코어 수의 절반)
    if (System.getenv('CI')) {
        maxParallelForks = Math.max(1, Runtime.runtime.availableProcessors().intdiv(2))
    }
}
`,
      },
      { path: 'settings.gradle', content: `rootProject.name = '${o.projectName}'\n` },
      ...springSources(o, major),
    ],
    profile: { ciImage: `eclipse-temurin:${o.java}-jdk`, run: './gradlew bootRun' },
    postSteps: [{ kind: 'gradle-wrapper', version: o.gradle }],
    notes: [],
  };
}

/** eGovFrame pom.xml 에 더할 의존성: DB(데이터 처리·드라이버, 버전은 부모 POM 관리), springdoc(부모 POM 밖, 고정 판) */
function egovExtraDeps(o) {
  const dep = (coord, extra = '') => {
    const [g, a] = coord.split(':');
    return `        <dependency>
            <groupId>${g}</groupId>
            <artifactId>${a}</artifactId>${extra}
        </dependency>
`;
  };
  let out = '';
  if (o.db) {
    out += `        <!-- 데이터 처리(MyBatis)·연결 풀(starter-jdbc, HikariCP)과 ${o.db.label} 드라이버: 버전은 부모 POM 이 관리한다. 접속 정보는 환경변수(project-docs/guide/env.md) -->
`;
    out += dep(o.db.dataAccess.dep);
    if (o.db.dataAccess.pool) out += dep(o.db.dataAccess.pool);
    out += dep(o.db.jdbc.driver, '\n            <scope>runtime</scope>');
  }
  if (o.springdoc) {
    out += `        <!-- API 문서(Swagger UI /swagger-ui.html, /v3/api-docs). 부모 POM 밖이라 Spring Boot ${o.boot} 기준 판을 고정한다 -->
`;
    out += dep('org.springdoc:springdoc-openapi-starter-webmvc-ui', `\n            <version>${o.springdoc}</version>`);
  }
  return out;
}

// eGovFrame(전자정부 표준프레임워크) Boot: 부모 POM 이 Spring Boot 3.x 와 실행환경(rte) 버전을 관리한다.
function egovMaven(o) {
  return {
    files: [
      {
        path: 'pom.xml',
        content: `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>

    <!-- eGovFrame Boot 부모: Spring Boot·eGovFrame 실행환경 버전을 관리한다(개별 버전을 쓰지 않는다) -->
    <parent>
        <groupId>org.egovframe.boot</groupId>
        <artifactId>egovframe-boot-starter-parent</artifactId>
        <version>${o.egov}</version>
        <relativePath/>
    </parent>

    <groupId>${groupOf(o.basePackage, o.projectName)}</groupId>
    <artifactId>${o.projectName}</artifactId>
    <version>0.0.1-SNAPSHOT</version>

    <properties>
        <java.version>${o.java}</java.version>
    </properties>

    <repositories>
        <repository>
            <id>mvn2s</id>
            <url>https://repo1.maven.org/maven2/</url>
        </repository>
        <repository>
            <id>egovframe</id>
            <url>https://maven.egovframe.go.kr/maven/</url>
            <snapshots>
                <enabled>false</enabled>
            </snapshots>
        </repository>
    </repositories>

    <dependencies>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-web</artifactId>
        </dependency>
        <!-- eGovFrame 실행환경: 공통기반(fdl-cmmn), 화면처리(ptl-mvc) -->
        <dependency>
            <groupId>org.egovframe.rte</groupId>
            <artifactId>egovframe-rte-fdl-cmmn</artifactId>
        </dependency>
        <dependency>
            <groupId>org.egovframe.rte</groupId>
            <artifactId>egovframe-rte-ptl-mvc</artifactId>
        </dependency>
${egovExtraDeps(o)}        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-test</artifactId>
            <scope>test</scope>
        </dependency>
    </dependencies>

    <build>
        <plugins>
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
            </plugin>
        </plugins>
    </build>
</project>
`,
      },
      ...springSources(o, 3),
    ],
    // Maven wrapper 는 만들지 않는다(설치된 mvn 사용). 명령을 mvn 으로 바꾼다.
    profile: {
      ciImage: `maven:3.9-eclipse-temurin-${o.java}`,
      testCommand: 'mvn -q test',
      buildCommand: 'mvn -q verify',
      compile: 'mvn -q test-compile',
      clean: 'mvn -q clean',
      red: 'mvn -q test -Dsurefire.failIfNoSpecifiedTests=false -Dtest={join:,:{name}}',
      run: 'mvn spring-boot:run',
    },
    postSteps: [],
    notes: [
      'Maven 골격은 wrapper(mvnw) 없이 설치된 mvn 을 쓴다. 필요하면 `mvn wrapper:wrapper`로 추가하고 tdd.config.json 명령을 ./mvnw 로 바꾼다.',
      'eGovFrame 라이브러리는 https://maven.egovframe.go.kr/maven/ 에서 받는다. 사내망·CI 에서 이 주소가 막혀 있으면 첫 빌드가 실패한다.',
    ],
  };
}

// ---------- C# · ASP.NET Core ----------

function guid(seed) {
  // 이름에서 정해지는 GUID(솔루션 파일이 매번 같게)
  let h = 0x811c9dc5;
  const bytes = [];
  for (let i = 0; i < 16; i++) {
    for (const c of seed + i) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    bytes.push(h & 0xff);
  }
  const hex = bytes.map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/** API 프로젝트 패키지: .NET 8 은 Swashbuckle, 9·10 은 Microsoft.AspNetCore.OpenApi. DB 를 고르면 EF Core 제공자 */
function aspnetPackages(o) {
  const refs = [];
  if (String(o.dotnet) === '8') refs.push(`    <PackageReference Include="Swashbuckle.AspNetCore" Version="${o.swashbuckle || '10.*'}" />`);
  else refs.push(`    <PackageReference Include="Microsoft.AspNetCore.OpenApi" Version="${o.dotnet}.*" />`);
  if (o.db) refs.push(`    <PackageReference Include="${o.db.efCore.pkg}" Version="${o.dotnet}.*" />`);
  return `
  <ItemGroup>
${refs.join('\n')}
  </ItemGroup>
`;
}

function aspnetProgram(o, ns) {
  const swagger = String(o.dotnet) === '8';
  const lines = [];
  if (o.db) lines.push(`using Microsoft.EntityFrameworkCore;`, `using ${ns}.Data;`, '');
  lines.push('var builder = WebApplication.CreateBuilder(args);', '');
  if (swagger) {
    lines.push('// API 문서: Swashbuckle(Swagger UI /swagger, 문서 /swagger/v1/swagger.json)', 'builder.Services.AddEndpointsApiExplorer();', 'builder.Services.AddSwaggerGen();');
  } else {
    lines.push('// API 문서: ASP.NET Core OpenAPI(문서 /openapi/v1.json)', 'builder.Services.AddOpenApi();');
  }
  if (o.db) {
    lines.push(
      '',
      `// DB(${o.db.label}): 연결 문자열은 저장소에 넣지 않는다. 환경변수 ConnectionStrings__Default 로 준다(project-docs/guide/env.md).`,
      '// 접속은 DbContext 를 처음 쓸 때 한다(앱 시작·테스트는 DB 없이 된다).',
      'var connectionString = builder.Configuration.GetConnectionString("Default");',
      ...(o.db.efCore.note ? [`// ${o.db.efCore.note}`] : []),
      `builder.Services.AddDbContext<AppDbContext>(options => options.${o.db.efCore.use});`,
    );
  }
  lines.push('', 'var app = builder.Build();', '');
  if (swagger) lines.push('app.UseSwagger();', 'app.UseSwaggerUI();');
  else lines.push('app.MapOpenApi();');
  lines.push(
    '',
    '// 예시 API: 서버 상태. 첫 기능을 만들면 지워도 된다.',
    'app.MapGet("/api/health", () => Results.Ok(new { status = "UP" }));',
    '',
    'app.Run();',
    '',
    '// 테스트(WebApplicationFactory)에서 쓰도록 공개한다',
    'public partial class Program { }',
    '',
  );
  return lines.join('\n');
}

function aspnet(o) {
  const name = pascal(o.projectName);
  const api = `${name}.Api`;
  const tests = `${api}.Tests`;
  const tfm = `net${o.dotnet}.0`;
  const csharpType = 'FAE04EC0-301F-11D3-BF4B-00C04F79EFBC';
  const folderType = '2150E333-8FDC-42A3-9474-1A3956D46DE8';
  const gApi = guid(api);
  const gTests = guid(tests);
  const gSrc = guid(name + '.src');
  const gTestDir = guid(name + '.tests');
  const cfg = (g) =>
    ['Debug|Any CPU.ActiveCfg = Debug|Any CPU', 'Debug|Any CPU.Build.0 = Debug|Any CPU', 'Release|Any CPU.ActiveCfg = Release|Any CPU', 'Release|Any CPU.Build.0 = Release|Any CPU']
      .map((l) => `\t\t{${g}}.${l}`)
      .join('\n');
  const sln = `
Microsoft Visual Studio Solution File, Format Version 12.00
# Visual Studio Version 17
VisualStudioVersion = 17.0.31903.59
MinimumVisualStudioVersion = 10.0.40219.1
Project("{${folderType}}") = "src", "src", "{${gSrc}}"
EndProject
Project("{${csharpType}}") = "${api}", "src\\${api}\\${api}.csproj", "{${gApi}}"
EndProject
Project("{${folderType}}") = "tests", "tests", "{${gTestDir}}"
EndProject
Project("{${csharpType}}") = "${tests}", "tests\\${tests}\\${tests}.csproj", "{${gTests}}"
EndProject
Global
\tGlobalSection(SolutionConfigurationPlatforms) = preSolution
\t\tDebug|Any CPU = Debug|Any CPU
\t\tRelease|Any CPU = Release|Any CPU
\tEndGlobalSection
\tGlobalSection(ProjectConfigurationPlatforms) = postSolution
${cfg(gApi)}
${cfg(gTests)}
\tEndGlobalSection
\tGlobalSection(NestedProjects) = preSolution
\t\t{${gApi}} = {${gSrc}}
\t\t{${gTests}} = {${gTestDir}}
\tEndGlobalSection
EndGlobal
`;
  return {
    files: [
      { path: `${name}.sln`, content: sln.replace(/\n/g, '\r\n') },
      {
        path: `src/${api}/${api}.csproj`,
        content: `<Project Sdk="Microsoft.NET.Sdk.Web">

  <PropertyGroup>
    <TargetFramework>${tfm}</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
  </PropertyGroup>
${aspnetPackages(o)}
</Project>
`,
      },
      { path: `src/${api}/Program.cs`, content: aspnetProgram(o, api) },
      ...(o.db
        ? [
            {
              path: `src/${api}/Data/AppDbContext.cs`,
              content: `using Microsoft.EntityFrameworkCore;

namespace ${api}.Data;

// EF Core DbContext. 엔터티를 만들면 DbSet<엔터티> 속성을 더한다.
public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
}
`,
            },
            {
              path: `src/${api}/appsettings.json`,
              content: json({
                ConnectionStrings: { Default: '' },
                Logging: { LogLevel: { Default: 'Information', 'Microsoft.AspNetCore': 'Warning' } },
                AllowedHosts: '*',
              }),
            },
          ]
        : []),
      {
        path: `tests/${tests}/${tests}.csproj`,
        content: `<Project Sdk="Microsoft.NET.Sdk">

  <PropertyGroup>
    <TargetFramework>${tfm}</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <IsPackable>false</IsPackable>
  </PropertyGroup>

  <ItemGroup>
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="${o.dotnet}.*" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="17.*" />
    <PackageReference Include="xunit" Version="2.*" />
    <PackageReference Include="xunit.runner.visualstudio" Version="2.*" />
  </ItemGroup>

  <ItemGroup>
    <ProjectReference Include="..\\..\\src\\${api}\\${api}.csproj" />
  </ItemGroup>

</Project>
`,
      },
      {
        path: `tests/${tests}/HealthTests.cs`,
        content: `using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace ${tests};

// 예시 테스트: 골격이 빌드·테스트되는지 확인한다.
public class HealthTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public HealthTests(WebApplicationFactory<Program> factory) => _factory = factory;

    [Fact]
    public async Task 서버_상태는_UP()
    {
        var client = _factory.CreateClient();
        var response = await client.GetAsync("/api/health");
        response.EnsureSuccessStatusCode();
        Assert.Contains("UP", await response.Content.ReadAsStringAsync());
    }
}
`,
      },
    ],
    profile: { ciImage: `mcr.microsoft.com/dotnet/sdk:${o.dotnet}.0`, run: `dotnet run --project src/${api}` },
    postSteps: [],
    notes: [],
  };
}

// ---------- Python · FastAPI ----------

function fastapi(o) {
  return {
    files: [
      { path: 'app/__init__.py', content: '' },
      {
        path: 'app/main.py',
        content: `from fastapi import FastAPI

app = FastAPI(title="${o.displayName || o.projectName}")


# 예시 API: 서버 상태. 첫 기능을 만들면 지워도 된다.
@app.get("/api/health")
def health() -> dict:
    return {"status": "UP"}
`,
      },
      {
        path: 'tests/test_health.py',
        content: `from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


# 예시 테스트: 골격이 빌드·테스트되는지 확인한다.
def test_서버_상태는_UP():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "UP"}
`,
      },
      ...(o.db
        ? [
            {
              path: 'app/db.py',
              content: `"""DB(${o.db.label}) 접속. 접속 정보는 환경변수 DATABASE_URL 로 준다(저장소에 넣지 않는다, project-docs/guide/env.md).

형식: ${o.db.python.url}
엔진은 처음 쓸 때 만든다(import 할 때 접속하지 않는다). 테스트는 DB 없이 돈다.
"""

import os
from collections.abc import Iterator
from functools import lru_cache

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker


@lru_cache
def get_engine() -> Engine:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("환경변수 DATABASE_URL 이 없습니다(project-docs/guide/env.md).")
    return create_engine(url, pool_pre_ping=True)


def get_session() -> Iterator[Session]:
    """FastAPI 의존성: 요청마다 세션을 열고 닫는다(Depends(get_session))."""
    session = sessionmaker(bind=get_engine())()
    try:
        yield session
    finally:
        session.close()
`,
            },
          ]
        : []),
      { path: 'requirements.txt', content: `fastapi>=0.115\nuvicorn>=0.30\nhttpx>=0.27\npytest>=8\n${o.db ? `${o.db.dataAccess.dep}\n${o.db.python.pkg}\n` : ''}` },
      {
        path: 'pyproject.toml',
        content: `[project]
name = "${o.projectName}"
version = "0.0.1"
requires-python = ">=${o.python}"

[tool.pytest.ini_options]
pythonpath = ["."]
testpaths = ["tests"]
`,
      },
    ],
    profile: { ciImage: `python:${o.python}`, main: ['app/**/*.py'], run: 'python -m uvicorn app.main:app --reload' },
    postSteps: [],
    notes: [],
  };
}

// ---------- 프런트: React · Vue (Vite + Vitest) ----------

const VITE_DEV = {
  jsdom: '^31.0.1',
  vite: '6.4.6',
  vitest: '^5.1.2',
};

/**
 * 프런트 개발 서버가 /api 요청을 넘길 백엔드 주소. 백엔드가 없으면 ''.
 * o.backend.port 는 generate.cjs 가 카탈로그의 백엔드 기본 포트로 채운다.
 */
function apiProxyTarget(o) {
  const b = (o && o.backend) || {};
  return b.stack && b.stack !== 'none' && b.port ? `http://localhost:${b.port}` : '';
}

/** Vite 설정 파일 내용. 백엔드가 있으면 개발 서버가 /api 를 백엔드로 넘긴다(대상은 BACKEND_URL 환경변수, 없으면 기본 포트). */
function viteConfig(o, plugin, pkg) {
  const target = apiProxyTarget(o);
  const server = target ? `\n  // /api 프록시 대상: 백엔드를 다른 포트로 띄우면 BACKEND_URL=http://localhost:<포트> 로 개발 서버를 띄운다.\n  server: { proxy: { '/api': process.env.BACKEND_URL || '${target}' } },` : '';
  return `import { defineConfig } from 'vite';
import ${plugin} from '${pkg}';

export default defineConfig({
  plugins: [${plugin}()],${server}
  test: { environment: 'jsdom' },
});
`;
}

/** 프록시 안내(생성 결과 notes) */
function proxyNotes(o, app, file) {
  const target = apiProxyTarget(o);
  return target
    ? [`프런트 ${app.name}: 개발 서버가 /api 요청을 백엔드(${target})로 넘긴다(${file}). 백엔드를 다른 포트로 띄우면 환경변수 BACKEND_URL=http://localhost:<포트> 를 주고 개발 서버를 띄운다(기본 포트를 바꾸면 ${file} 도 바꾼다).`]
    : [];
}

function indexHtml(title, entry) {
  return `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="${entry}"></script>
  </body>
</html>
`;
}

function react(o, app) {
  const reactVersion = app.react === '19' ? '^19.0.0' : app.react;
  return {
    files: [
      {
        path: 'package.json',
        content: json({
          name: `${o.projectName}-${app.name}`,
          private: true,
          version: '0.0.1',
          type: 'module',
          scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview', test: 'vitest run' },
          dependencies: { react: reactVersion, 'react-dom': reactVersion },
          devDependencies: {
            '@testing-library/dom': '^10.4.2',
            '@testing-library/react': '^16.3.3',
            '@testing-library/user-event': '^14.6.13',
            '@vitejs/plugin-react': '4.7.0',
            ...VITE_DEV,
          },
          engines: { node: `>=${o.node}` },
        }),
      },
      { path: 'index.html', content: indexHtml(o.displayName || o.projectName, '/src/main.jsx') },
      {
        path: 'vite.config.js',
        content: viteConfig(o, 'react', '@vitejs/plugin-react'),
      },
      {
        path: 'src/main.jsx',
        content: `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';

createRoot(document.getElementById('app')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
`,
      },
      {
        path: 'src/App.jsx',
        content: `// 예시 화면. 첫 화면을 만들면 바꾼다.
export default function App() {
  return <h1>${o.displayName || o.projectName}</h1>;
}
`,
      },
      {
        path: 'src/App.test.jsx',
        content: `import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import App from './App.jsx';

// 예시 테스트: 골격이 빌드·테스트되는지 확인한다.
test('제목을 보여 준다', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: '${o.displayName || o.projectName}' })).toBeTruthy();
});
`,
      },
    ],
    profile: { ciImage: `node:${o.node}` },
    postSteps: [],
    notes: proxyNotes(o, app, 'vite.config.js'),
  };
}

function vue(o, app) {
  return {
    files: [
      {
        path: 'package.json',
        content: json({
          name: `${o.projectName}-${app.name}`,
          private: true,
          version: '0.0.1',
          type: 'module',
          scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview', test: 'vitest run' },
          dependencies: { vue: `^${app.vue}.0` },
          devDependencies: { '@vitejs/plugin-vue': '^5.2.0', '@vue/test-utils': '^2.4.6', ...VITE_DEV },
          engines: { node: `>=${o.node}` },
        }),
      },
      { path: 'index.html', content: indexHtml(o.displayName || o.projectName, '/src/main.js') },
      {
        path: 'vite.config.js',
        content: viteConfig(o, 'vue', '@vitejs/plugin-vue'),
      },
      {
        path: 'src/main.js',
        content: `import { createApp } from 'vue';
import App from './App.vue';

createApp(App).mount('#app');
`,
      },
      {
        path: 'src/App.vue',
        content: `<!-- 예시 화면. 첫 화면을 만들면 바꾼다. -->
<template>
  <h1>${o.displayName || o.projectName}</h1>
</template>
`,
      },
      {
        path: 'src/App.test.js',
        content: `import { mount } from '@vue/test-utils';
import { expect, test } from 'vitest';
import App from './App.vue';

// 예시 테스트: 골격이 빌드·테스트되는지 확인한다.
test('제목을 보여 준다', () => {
  const wrapper = mount(App);
  expect(wrapper.get('h1').text()).toBe('${o.displayName || o.projectName}');
});
`,
      },
    ],
    profile: { ciImage: `node:${o.node}` },
    postSteps: [],
    notes: proxyNotes(o, app, 'vite.config.js'),
  };
}

// ---------- 프런트: Angular (unit-test 빌더 + Vitest) ----------

// ng new(Angular CLI 22.3.0)의 기본 구성을 줄인 것. 라우터·favicon·prettier 는 뺐다.
const ANGULAR = { '22': { angular: '^22.3.0', typescript: '~6.0.2' } };

function angular(o, app) {
  const v = ANGULAR[app.angular];
  const title = o.displayName || o.projectName;
  return {
    files: [
      {
        path: 'package.json',
        content: json({
          name: `${o.projectName}-${app.name}`,
          private: true,
          version: '0.0.1',
          scripts: { start: 'ng serve', build: 'ng build', test: 'ng test --watch=false' },
          dependencies: {
            '@angular/common': v.angular,
            '@angular/compiler': v.angular,
            '@angular/core': v.angular,
            '@angular/platform-browser': v.angular,
            rxjs: '~7.8.0',
            tslib: '^2.3.0',
          },
          devDependencies: {
            '@angular/build': v.angular,
            '@angular/cli': v.angular,
            '@angular/compiler-cli': v.angular,
            jsdom: VITE_DEV.jsdom,
            typescript: v.typescript,
            vitest: VITE_DEV.vitest,
          },
          engines: { node: `>=${o.node}` },
        }),
      },
      ...(apiProxyTarget(o)
        ? [
            {
              path: 'proxy.conf.cjs',
              content: `// /api 프록시 대상: 백엔드를 다른 포트로 띄우면 BACKEND_URL=http://localhost:<포트> 로 개발 서버를 띄운다.
module.exports = {
  '/api': { target: process.env.BACKEND_URL || '${apiProxyTarget(o)}', secure: false },
};
`,
            },
          ]
        : []),
      {
        path: 'angular.json',
        content: json({
          $schema: './node_modules/@angular/cli/lib/config/schema.json',
          version: 1,
          cli: { packageManager: 'npm', analytics: false },
          newProjectRoot: 'projects',
          projects: {
            [app.name]: {
              projectType: 'application',
              root: '',
              sourceRoot: 'src',
              prefix: 'app',
              architect: {
                build: {
                  builder: '@angular/build:application',
                  options: { browser: 'src/main.ts', tsConfig: 'tsconfig.app.json' },
                  configurations: {
                    production: { outputHashing: 'all' },
                    development: { optimization: false, extractLicenses: false, sourceMap: true },
                  },
                  defaultConfiguration: 'production',
                },
                serve: {
                  builder: '@angular/build:dev-server',
                  ...(apiProxyTarget(o) ? { options: { proxyConfig: 'proxy.conf.cjs' } } : {}),
                  configurations: {
                    production: { buildTarget: `${app.name}:build:production` },
                    development: { buildTarget: `${app.name}:build:development` },
                  },
                  defaultConfiguration: 'development',
                },
                test: { builder: '@angular/build:unit-test' },
              },
            },
          },
        }),
      },
      {
        path: 'tsconfig.json',
        content: json({
          compileOnSave: false,
          compilerOptions: {
            strict: true,
            noImplicitOverride: true,
            noImplicitReturns: true,
            skipLibCheck: true,
            isolatedModules: true,
            experimentalDecorators: true,
            importHelpers: true,
            target: 'ES2022',
            module: 'preserve',
          },
          angularCompilerOptions: { strictInjectionParameters: true, strictInputAccessModifiers: true, strictTemplates: true },
          files: [],
          references: [{ path: './tsconfig.app.json' }, { path: './tsconfig.spec.json' }],
        }),
      },
      {
        path: 'tsconfig.app.json',
        content: json({ extends: './tsconfig.json', compilerOptions: { types: [] }, include: ['src/**/*.ts'], exclude: ['src/**/*.spec.ts'] }),
      },
      {
        path: 'tsconfig.spec.json',
        content: json({ extends: './tsconfig.json', compilerOptions: { types: ['vitest/globals'] }, include: ['src/**/*.d.ts', 'src/**/*.spec.ts'] }),
      },
      {
        path: 'src/index.html',
        content: `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <base href="/" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
  </head>
  <body>
    <app-root></app-root>
  </body>
</html>
`,
      },
      {
        path: 'src/main.ts',
        content: `import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';

bootstrapApplication(App).catch((err) => console.error(err));
`,
      },
      {
        path: 'src/app/app.ts',
        content: `import { Component } from '@angular/core';

// 예시 화면. 첫 화면을 만들면 바꾼다.
@Component({
  selector: 'app-root',
  template: ${JSON.stringify(`<h1>${title}</h1>`)},
})
export class App {}
`,
      },
      {
        path: 'src/app/app.spec.ts',
        content: `import { TestBed } from '@angular/core/testing';
import { App } from './app';

// 예시 테스트: 골격이 빌드·테스트되는지 확인한다.
describe('App', () => {
  it('제목을 보여 준다', async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toBe(${JSON.stringify(title)});
  });
});
`,
      },
    ],
    profile: { ciImage: `node:${o.node}` },
    postSteps: [],
    notes: proxyNotes(o, app, 'proxy.conf.cjs'),
  };
}

// ---------- 프런트: Flutter ----------

function flutter(o, app) {
  const pkg = snake(`${o.projectName}_${app.name}`);
  return {
    files: [
      {
        path: 'pubspec.yaml',
        content: `name: ${pkg}
description: ${o.displayName || o.projectName} ${app.name}
publish_to: none
version: 0.0.1

environment:
  sdk: ">=3.4.0 <4.0.0"

dependencies:
  flutter:
    sdk: flutter

dev_dependencies:
  flutter_test:
    sdk: flutter

flutter:
  uses-material-design: true
`,
      },
      {
        path: 'lib/main.dart',
        content: `import 'package:flutter/material.dart';

void main() => runApp(const App());

// 예시 화면. 첫 화면을 만들면 바꾼다.
class App extends StatelessWidget {
  const App({super.key});

  @override
  Widget build(BuildContext context) {
    return const MaterialApp(
      home: Scaffold(body: Center(child: Text('${o.displayName || o.projectName}'))),
    );
  }
}
`,
      },
      {
        path: 'test/app_test.dart',
        content: `import 'package:flutter_test/flutter_test.dart';
import 'package:${pkg}/main.dart';

// 예시 테스트: 골격이 빌드·테스트되는지 확인한다.
void main() {
  testWidgets('제목을 보여 준다', (tester) async {
    await tester.pumpWidget(const App());
    expect(find.text('${o.displayName || o.projectName}'), findsOneWidget);
  });
}
`,
      },
    ],
    profile: {},
    postSteps: [],
    notes: [],
  };
}

module.exports = {
  backend: { 'spring-gradle': springGradle, 'egov-maven': egovMaven, aspnet, fastapi },
  frontend: { react, vue, angular, flutter },
  pascal,
  apiProxyTarget,
  groupOf,
};
