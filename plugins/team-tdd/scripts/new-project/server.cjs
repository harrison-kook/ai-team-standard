// 새 프로젝트 생성 화면(로컬 서버). 127.0.0.1 에서만 열고, 실행할 때마다 만든 토큰이 있어야 쓸 수 있다.
// 실행: node server.cjs [--port 0] [--parent <상위 폴더>] [--no-open]
'use strict';
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { catalog, validate, generate } = require('./generate.cjs');
const { writeProject, ProjectError, gitAuthor, marketplaceUrlFrom, marketplaceFromInstall } = require('./write.cjs');

// 이 표준 저장소의 최상위 폴더(plugins/team-tdd/scripts/new-project 의 네 단계 위)
const STANDARD_DIR = path.resolve(__dirname, '..', '..', '..', '..');
// 플러그인 폴더(설치본이면 ~/.claude/plugins/cache/<마켓플레이스>/team-tdd/<버전>)
const PLUGIN_ROOT = path.resolve(__dirname, '..', '..');

const MAX_BODY = 1024 * 1024;

function sameToken(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    ...(type.startsWith('text/html') ? { 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'" } : {}),
  });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new ProjectError('요청이 너무 큽니다', 413));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch (e) {
        reject(new ProjectError('JSON 형식이 아닙니다', 400));
      }
    });
    req.on('error', reject);
  });
}

function openBrowser(url) {
  const [cmd, args] =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try {
    spawn(cmd, args, { detached: true, stdio: 'ignore', windowsVerbatimArguments: process.platform === 'win32' }).unref();
  } catch (e) {
    /* 주소를 콘솔에 출력하므로 무시 */
  }
}

/**
 * @returns Promise<{ url, token, close() }>
 */
function start({ port = 0, defaultParent = process.cwd(), openBrowser: open = true, standardDir = STANDARD_DIR, pluginRoot = PLUGIN_ROOT } = {}) {
  const token = crypto.randomBytes(24).toString('hex');
  // 화면 로직(ui-logic.cjs)은 테스트와 같은 코드를 화면에 그대로 넣는다(CSP 상 인라인 스크립트만 허용)
  const logic = fs.readFileSync(path.join(__dirname, 'ui-logic.cjs'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, 'ui.html'), 'utf8').replace('/*__UI_LOGIC__*/', () => logic);
  let hostHeader = '';
  const defaultAuthor = gitAuthor(process.cwd());
  // 마켓플레이스 주소 기본값(화면 입력이 우선): 화면을 띄운 표준 저장소 체크아웃의 origin, 설치본이면 known_marketplaces.json.
  // 비우면 .claude/settings.json 을 만들지 않는다. 생성기에 주소를 박지 않는다.
  const defaultMarketplaceUrl = marketplaceUrlFrom(standardDir) || marketplaceFromInstall(pluginRoot);

  const server = http.createServer(async (req, res) => {
    try {
      // DNS 리바인딩 방지: Host 가 우리 주소가 아니면 거절
      if (req.headers.host !== hostHeader) return send(res, 403, { errors: ['허용되지 않은 Host'] });
      const url = new URL(req.url, `http://${hostHeader}`);

      if (req.method === 'GET' && url.pathname === '/') {
        if (!sameToken(url.searchParams.get('token'), token)) return send(res, 403, '토큰이 맞지 않습니다. 콘솔에 출력된 주소로 여세요.', 'text/plain; charset=utf-8');
        return send(res, 200, html.replace('__TOKEN__', token), 'text/html; charset=utf-8');
      }
      if (!url.pathname.startsWith('/api/')) return send(res, 404, { errors: ['없는 주소'] });
      if (!sameToken(req.headers['x-token'], token)) return send(res, 403, { errors: ['토큰이 없거나 맞지 않습니다'] });

      if (req.method === 'GET' && url.pathname === '/api/catalog') return send(res, 200, { catalog, defaultParent, defaultAuthor, defaultMarketplaceUrl });
      if (req.method !== 'POST') return send(res, 405, { errors: ['POST 만 허용'] });
      const body = await readJson(req);
      const options = body.options || {};

      if (url.pathname === '/api/preview') {
        const errors = validate(options);
        if (errors.length) return send(res, 200, { errors, files: [], notes: [] });
        const gen = generate(options);
        return send(res, 200, { errors: [], files: gen.files.map((f) => f.path).sort(), notes: gen.notes, postSteps: gen.postSteps });
      }
      if (url.pathname === '/api/generate') {
        const errors = validate(options);
        if (errors.length) return send(res, 400, { errors });
        const gen = generate(options);
        const result = writeProject(gen, { parentDir: body.parentDir || defaultParent, git: body.git !== false, verify: !!body.verify, author: body.author && body.author.name ? body.author : defaultAuthor });
        return send(res, 200, { ...result, notes: gen.notes });
      }
      return send(res, 404, { errors: ['없는 주소'] });
    } catch (e) {
      const status = e instanceof ProjectError ? e.status : 500;
      return send(res, status, { errors: [e.message] });
    }
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const actual = server.address().port;
      hostHeader = `127.0.0.1:${actual}`;
      const url = `http://${hostHeader}`;
      if (open) openBrowser(`${url}/?token=${token}`);
      resolve({
        url,
        token,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

module.exports = { start };

if (require.main === module) {
  const args = process.argv.slice(2);
  // 같은 옵션이 여러 번 오면 뒤의 값을 쓴다(npm run new-project -- --parent <폴더> 로 기본값을 덮어쓸 수 있게)
  const arg = (name) => {
    const i = args.lastIndexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  start({ port: Number(arg('--port') || 0), defaultParent: path.resolve(arg('--parent') || process.cwd()), openBrowser: !args.includes('--no-open') }).then((s) => {
    console.log(`새 프로젝트 생성 화면: ${s.url}/?token=${s.token}`);
    console.log('끝내려면 Ctrl+C');
  });
}
