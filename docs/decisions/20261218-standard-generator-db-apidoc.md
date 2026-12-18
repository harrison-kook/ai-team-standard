---
title: 생성 골격에 DB 데이터 접근·드라이버·API 문서 도구, env.md·테스트 DB·스키마 칸(v0.9.3, A-4·B-8)
date: 2026-12-18
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

PM 결정(2026-12-18)과 실제 빌드로 정했다.

1. **데이터 접근(DB 를 고르면)** — 생성기 기본값이며 프로젝트가 바꿀 수 있다(생성 CLAUDE.md 기술 스택에 "데이터 접근: … 생성기 기본값이다. 다른 방식을 쓰려면 결정으로 남기고 바꾼다" 줄).
   - Spring Boot(Gradle): `spring-boot-starter-data-jpa`(BOM 관리), `application.yml`에 `spring.jpa.open-in-view: false`.
   - eGovFrame(Maven): `org.egovframe.rte:egovframe-rte-psl-dataaccess`(MyBatis) + 연결 풀 `org.springframework.boot:spring-boot-starter-jdbc`(HikariCP, DataSource·JdbcTemplate·트랜잭션 관리자 자동 구성). 둘 다 부모 POM `egovframe-boot-starter-parent` 5.0.0 이 버전 관리. QA 1차(2026-12-18): psl-dataaccess 만으로는 연결 풀이 없어 DataSource 가 만들어지지 않았다(`PooledDataSourceConfiguration: Did not match`) → starter-jdbc 추가.
   - eGovFrame MyBatis 설정(SqlSessionFactory·매퍼 위치)은 PM 결정(2026-12-18)으로 골격에 넣지 않는다. CLAUDE.md `- MyBatis 설정: 확인 필요 …` 줄과 미결 `project-docs/open-issues/<날짜>-mybatis-config.md`(선택지: XML 매퍼 `classpath*:mapper/**/*.xml` + `SqlSessionFactoryBean` 직접 설정 / 다른 방식, 최소 `MyBatisConfig` 예시 — mybatis-spring 3.0.5 로 컴파일·실제 MySQL 접속 확인)를 만든다.
   - ASP.NET Core: EF Core 제공자 패키지 `N.*`(제공자가 EF Core 를 끌어온다), `Data/AppDbContext.cs`, `AddDbContext<AppDbContext>`.
   - FastAPI: `SQLAlchemy>=2.0`, `app/db.py`(엔진은 `get_engine()`을 처음 부를 때 만든다 — import 때 접속하지 않는다).
2. **드라이버**(카탈로그 `catalog.dbs[].jdbc/efCore/python`): Java 는 Spring Boot BOM(eGovFrame 는 부모 POM → Spring Boot 3.5.6 BOM)이 관리하는 좌표만, 버전 없이.

   | DB | Java | .NET (N = .NET 버전) | Python |
   |---|---|---|---|
   | PostgreSQL | `org.postgresql:postgresql` | `Npgsql.EntityFrameworkCore.PostgreSQL` `N.*` | `psycopg[binary]>=3.2` |
   | MySQL | `com.mysql:mysql-connector-j` | `Pomelo.EntityFrameworkCore.MySql` `N.*`(.NET 8·9 만) | `PyMySQL>=1.1` |
   | MariaDB | `org.mariadb.jdbc:mariadb-java-client` | Pomelo(같음) | `PyMySQL>=1.1`(`mariadb+pymysql://`) |

   Pomelo 는 서버 버전을 고정한다: MySQL `new MySqlServerVersion(new Version(8, 0, 36))`, MariaDB `new MariaDbServerVersion(new Version(11, 4))`, "실제 서버 버전에 맞춰 고친다" 주석. `ServerVersion.AutoDetect(connectionString)`는 DbContext 옵션을 만들 때 서버에 접속하므로 쓰지 않는다(QA 1차 Nit).
   | Oracle | `com.oracle.database.jdbc:ojdbc11` | `Oracle.EntityFrameworkCore` `N.*` | `oracledb>=2.0` |
   | SQL Server | `com.microsoft.sqlserver:mssql-jdbc` | `Microsoft.EntityFrameworkCore.SqlServer` `N.*` | `pyodbc>=5` |
3. **API 문서 도구**
   - Spring·eGovFrame: `springdoc-openapi-starter-webmvc-ui`. BOM·부모 POM 밖이라 카탈로그 `springdocOf`에 Boot(eGovFrame) 버전별 고정 판: Spring Boot 4.2.0 → `3.3.0`, 3.5.16 → `2.10.2`, eGovFrame 5.0.0(Boot 3.5.6) → `2.8.13`. DB 와 무관하게 넣는다.
   - .NET 8: Swashbuckle(`Swashbuckle.AspNetCore` `10.*`, `AddEndpointsApiExplorer`·`AddSwaggerGen`·`UseSwagger`·`UseSwaggerUI`, `/swagger`). .NET 8 의 `Microsoft.AspNetCore.OpenApi`는 문서를 만들지 못한다(`AddOpenApi`는 .NET 9 부터). 카탈로그 `apiDocOf['8']`로 CLAUDE.md 문구도 Swashbuckle.
   - .NET 9·10: `Microsoft.AspNetCore.OpenApi` `N.*` + `AddOpenApi()`·`MapOpenApi()`(`/openapi/v1.json`).
   - FastAPI: 변경 없음(내장 `/docs`).
   - 문서 엔드포인트는 환경과 무관하게 켠다(골격 기본). 운영에서 숨기려면 프로젝트가 결정한다.
4. **예시 테스트는 DB 없이 돈다**: DB 를 고르면 Spring·eGovFrame 예시 테스트를 `@WebMvcTest(HealthController.class)`로 바꾼다(Boot 4 `org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest`, Boot 3·eGovFrame `org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest`). DB 없음이면 지금처럼 `@SpringBootTest` + `@AutoConfigureMockMvc`. .NET `WebApplicationFactory`·FastAPI `TestClient`는 바꾸지 않아도 DB 없이 통과한다(확인).
5. **접속 비밀값은 골격에 넣지 않는다**: 환경변수 자리와 주석만 — Spring `SPRING_DATASOURCE_URL/USERNAME/PASSWORD`(Boot 가 그대로 읽는다), .NET `appsettings.json` `ConnectionStrings:Default` 빈 값 + `ConnectionStrings__Default`, FastAPI `DATABASE_URL`. 예시 형식은 `<자리>`만.
6. **확인한 대로 안 되는 조합은 넣지 않는다**: `Pomelo.EntityFrameworkCore.MySql`은 .NET 10(EF Core 10) 판이 없다(2026-12-18 NuGet 최신 9.0.0). .NET 10 + MySQL·MariaDB 는 EF Core·DbContext 를 넣지 않고 생성 notes, CLAUDE.md "데이터 접근: 확인 필요", 미결 `project-docs/open-issues/<날짜>-db-ef-provider.md`를 남긴다. 선택지는 두 가지: 1) Pomelo 의 .NET 10 판을 기다림(MySQL·MariaDB 모두 지원), 2) Oracle 공식 `MySql.EntityFrameworkCore` 10.x(MySQL 전용, MariaDB 미지원, 이 표준에서 빌드 확인 안 함). 추천 없음. PM 결정(2026-12-18): 이 방식 그대로 간다. **Pomelo .NET 10 판이 나오면 다음 판에서 카탈로그(`dbs[].efCore.dotnet`)에 10 을 더해 반영한다**(빌드 확인 뒤).
7. **SQL Server + FastAPI(pyodbc)**: 설치·테스트는 되지만 실제 접속에는 OS 의 unixODBC 와 Microsoft ODBC Driver 18 이 있어야 한다(CI 이미지 `python:<버전>`에 없다). env.md 에 안내한다. SQL Server 예시의 인증서 신뢰 옵션(`trustServerCertificate=true` 등)은 로컬 개발용이고 운영은 인증서를 검증한다고 env.md 에 적는다(QA 1차 Nit).
8. **env.md(B-8)**: 새 템플릿 `templates/project-docs/guide/env.md`(변수·용도·예시 형식·필수·읽는 곳 표, 로컬 실행, 규칙). 생성기가 스택에 맞는 행을 채운다(DB 접속 변수, 프런트 `BACKEND_URL`). CLAUDE.md 상세 문서 표에 링크.
9. **테스트 DB·스키마 칸(B-8)**: CLAUDE.md 기술 스택에 `- 테스트 DB·스키마 준비: {{TEST_SCHEMA}}`. DB 없음 → "해당 없음(DB 없음)", DB 있음 → "확인 필요(미결 …)"와 미결 `project-docs/open-issues/<날짜>-db-test-schema.md`("테스트 DB·스키마 준비 방법", 추천 없음 — 팀의 CI·DB 정책을 모름). 테스트 DB 도구(Testcontainers·H2)는 넣지 않는다. `db-script` 스킬은 그 줄 이름을 따른다.
10. **Spring Boot 4 스타터 이름**: Boot 4.2.0 BOM 에는 3.x 이름(`spring-boot-starter-oauth2-client` 등)과 새 이름(`spring-boot-starter-security-oauth2-client` 등)이 함께 있고, 3.x 이름 POM 의 설명이 "deprecated in favor of spring-boot-starter-security-oauth2-client"다(Maven Central `spring-boot-starter-oauth2-client-4.2.0.pom` 확인). 카탈로그 `startersOf`에 두고 Boot 4 생성 CLAUDE.md 기술 스택에 새 이름을 적는다(웹 `spring-boot-starter-webmvc`, OAuth2 클라이언트·리소스 서버, 기능별 `-test` 스타터).

## 이유

파일럿에서 DB·API 문서 도구가 CLAUDE.md 문구에만 있고 골격에 없어 사람이 기능 브랜치에서 직접 더했다. 의존성을 넣으면 `@SpringBootTest`가 DB 없이 컨텍스트를 못 띄워 CI 첫 실행부터 실패하므로 예시 테스트를 웹 계층만 띄우게 했다. 버전은 BOM·부모 POM 에 맡겨 고정 버전 관리 부담을 springdoc 하나로 줄였다. springdoc 판은 각 판의 부모 POM 이 쓰는 Spring Boot 버전으로 골랐다(3.3.0 → Boot 4.2.0, 2.10.2 → 3.5.16, 2.8.13 → 3.5.5 — eGovFrame 의 3.5.6 에 가장 가까운 2.8.x).

## 영향

- `scripts/new-project/generate.cjs`(카탈로그 `springdocOf`·`dataAccess`·`startersOf`·`apiDocOf`·`swashbuckle`·`dbs[]`, `dbPlan`, `stackLines`, env.md·미결 생성, notes), `skeletons.cjs`(백엔드 4개), `templates/CLAUDE.md`, `templates/project-docs/guide/env.md`(새), `skills/db-script`·`init-project`·`new-project`.
- 이미 만든 프로젝트에는 영향이 없다(새로 만드는 프로젝트만).
- 실제 확인(2026-12-18, 이 PC Windows·JDK 21·Maven 3.9.9, Docker):

  | 조합 | 확인 | 결과 |
  |---|---|---|
  | Spring Boot 4.2.0 + PostgreSQL | DB 없이 `./gradlew test` / Docker `postgres:17` + 환경변수로 `bootRun` | 통과 / `/v3/api-docs` 200, `/swagger-ui.html` 200, Hikari 접속 |
  | Spring Boot 3.5.16 + PostgreSQL | `./gradlew test` | 통과(springdoc 2.10.2) |
  | Spring Boot 4.2.0 × MySQL·MariaDB·Oracle·SQL Server | runtimeClasspath 해석, Oracle·MariaDB `./gradlew test` | 드라이버 해석(26.10.0·3.5.11·23.26.4.0.0·13.6.2.jre11), 테스트 통과 |
  | eGovFrame 5.0.0 + MySQL | DB 없이 `mvn -q verify` / `mvn spring-boot:run` | 처음 확인: 통과 / `/v3/api-docs` 200, 그러나 연결 풀이 없어 DataSource 가 만들어지지 않았다(QA 1차 Must, 앞 기록의 "처음 쓸 때 접속"은 틀렸다). starter-jdbc 추가 뒤(QA 1차 반영): DB 없이 `mvn -q verify` 통과, 접속값 없이 실행하면 `Failed to configure a DataSource: 'url' attribute is not specified`로 기동 실패, Docker `mysql:8.4`(포트 18196) + 환경변수로 실행하면 기동(이때는 접속 없음, processlist 0) → 첫 DB 요청에서 HikariPool-1 시작, `select 1`·JdbcTemplate·`JdbcTransactionManager` 롤백(0건)·커밋(1건)·MyBatis `SqlSessionFactory` 세션 연결 확인(표본에만 임시 코드, 확인 뒤 되돌림) |
  | ASP.NET .NET 8 + PostgreSQL | Docker `dotnet/sdk:8.0` `dotnet test` / `dotnet run` | 통과 / `/swagger/v1/swagger.json`·`/swagger/index.html` 200 |
  | ASP.NET .NET 10 + PostgreSQL | `dotnet/sdk:10.0` `dotnet test` / `dotnet run` | 통과 / `/openapi/v1.json` 200, 임시 엔드포인트로 `CanConnectAsync` true(Docker postgres) |
  | ASP.NET .NET 9 + MySQL(Pomelo 9.*), .NET 10 + Oracle | `dotnet test` | 통과 |
  | FastAPI(Python 3.12) + PostgreSQL·Oracle·SQL Server | Docker `python:3.12` `pip install -r requirements.txt` + `pytest`, `import app.db` | 통과. PostgreSQL 은 `DATABASE_URL`로 실제 `select 1` 확인 |

## 관련

`20261218-standard-generator-skeleton-v092`, `20261218-standard-generator-jdk-guide`, `20261208-standard-skeleton-verify`
