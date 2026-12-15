import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 4173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.css': 'text/css; charset=utf-8',
};

function buildPreviewHtml(readmeHtml, mode) {
  const isDark = mode === 'dark';
  const forcedHtml = readmeHtml.replace(/<picture>([\s\S]*?)<\/picture>/g, (_, inner) => {
    const imgMatch = inner.match(/<img\b[^>]*>/);
    if (!imgMatch) return inner;
    const imgTag = imgMatch[0].replace(/-light\.svg/g, `-${mode}.svg`);
    return imgTag;
  });

  return forcedHtml;
}

async function renderPage() {
  const readme = await fs.readFile(path.join(__dirname, 'README.md'), 'utf8');
  const lightBody = buildPreviewHtml(readme, 'light');
  const darkBody = buildPreviewHtml(readme, 'dark');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>GitHub Profile README Preview — codewithrabbi</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      background: #0b0d11;
      color: #e6edf3;
    }
    header {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 12px 24px;
      background: rgba(13, 17, 23, 0.92);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid #30363d;
    }
    header h1 {
      margin: 0;
      font-size: 14px;
      font-weight: 600;
      letter-spacing: 0.02em;
    }
    header span {
      color: #8b949e;
      font-weight: 400;
      margin-left: 8px;
    }
    .controls {
      display: flex;
      gap: 8px;
    }
    button {
      border: 1px solid #30363d;
      background: #161b22;
      color: #e6edf3;
      padding: 6px 14px;
      border-radius: 6px;
      font-size: 13px;
      cursor: pointer;
    }
    button.active {
      background: #E1141A;
      border-color: #E1141A;
      color: #ffffff;
      font-weight: 600;
    }
    main {
      display: flex;
      justify-content: center;
      gap: 28px;
      padding: 28px 24px 56px;
      flex-wrap: wrap;
    }
    .pane {
      width: 100%;
      max-width: 896px;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid #30363d;
    }
    .pane.light {
      background: #ffffff;
      color: #1f2328;
      border-color: #d0d7de;
    }
    .pane.dark {
      background: #0d1117;
      color: #e6edf3;
      border-color: #30363d;
    }
    .pane-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 16px;
      font-size: 12px;
      font-weight: 600;
      border-bottom: 1px solid currentColor;
      border-bottom-color: rgba(128, 128, 128, 0.22);
    }
    .readme {
      padding: 24px 32px;
    }
    .readme p {
      margin: 0 0 12px;
      line-height: 0;
      text-align: center;
    }
    .readme p:last-child {
      margin-bottom: 0;
    }
    .readme img {
      max-width: 100%;
      height: auto;
      vertical-align: top;
    }
    .readme a {
      text-decoration: none;
    }
    body[data-view="light"] .pane.dark { display: none; }
    body[data-view="dark"] .pane.light { display: none; }
    body[data-view="both"] .pane { flex: 1 1 560px; max-width: 896px; }
  </style>
</head>
<body data-view="both">
  <header>
    <h1>codewithrabbi/README.md <span>GitHub width preview (896px)</span></h1>
    <div class="controls">
      <button data-mode="light">Light</button>
      <button data-mode="dark">Dark</button>
      <button data-mode="both" class="active">Side by Side</button>
    </div>
  </header>
  <main>
    <section class="pane light">
      <div class="pane-bar"><span>GitHub Light Mode</span><span>README.md</span></div>
      <div class="readme">${lightBody}</div>
    </section>
    <section class="pane dark">
      <div class="pane-bar"><span>GitHub Dark Mode</span><span>README.md</span></div>
      <div class="readme">${darkBody}</div>
    </section>
  </main>
  <script>
    const buttons = document.querySelectorAll('button[data-mode]');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        document.body.dataset.view = btn.dataset.mode;
        buttons.forEach((b) => b.classList.toggle('active', b === btn));
      });
    });
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    if (urlPath === '/' || urlPath === '/index.html') {
      const html = await renderPage();
      res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
      res.end(html);
      return;
    }

    const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
    const filePath = path.join(__dirname, safePath);
    if (!filePath.startsWith(__dirname)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(content);
  } catch (err) {
    res.writeHead(err.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain' });
    res.end(err.code === 'ENOENT' ? 'Not found' : `Server error: ${err.message}`);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}`);
});
