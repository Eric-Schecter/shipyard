const { app, BrowserWindow, dialog } = require('electron');
const { createServer } = require('node:http');
const { createReadStream, existsSync } = require('node:fs');
const { stat } = require('node:fs/promises');
const path = require('node:path');

const root = existsSync(path.join(__dirname, 'web')) ? path.join(__dirname, 'web') : path.resolve(__dirname, '../../web');
const origin = 'http://127.0.0.1:18438';
const mime = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm' };
let window, server;

async function serve(req, res) {
  try {
    if (req.headers.host !== '127.0.0.1:18438' || req.method !== 'GET') {
      res.writeHead(403).end();
      return;
    }
    const pathname = decodeURIComponent(new URL(req.url, origin).pathname);
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep)) throw Error();
    const entry = await stat(file);
    if (!entry.isFile()) throw Error();
    res.setHeader('Content-Length', entry.size);
    res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    const stream = createReadStream(file);
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  } catch {
    res.writeHead(404).end();
  }
}

async function start() {
  server = createServer(serve);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(18438, '127.0.0.1', resolve);
  });
  window = new BrowserWindow({ title: 'Shipyard Studio', width: 1000, height: 663,
    useContentSize: true, backgroundColor: '#181a18', webPreferences: { sandbox: true } });
  window.webContents.setWindowOpenHandler(({ url }) => {
    const editor = new URL('https://eric-schecter.github.io/nova-editor/');
    editor.searchParams.set('shipyard', origin);
    return { action: url === editor.href ? 'allow' : 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin !== origin) event.preventDefault();
  });
  const ship = new URL(origin);
  const seed = process.argv.find(arg => /^--seed=\d{1,10}$/.test(arg));
  if (seed) ship.searchParams.set('seed', seed.slice(7));
  try {
    await window.loadURL(ship.href);
  } catch (error) {
    // A preset or restored URL may replace the initial navigation.
    if (error.code !== 'ERR_ABORTED') throw error;
  }
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (window) { window.restore(); window.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => server?.close());
  app.whenReady().then(start).catch(error => {
    console.error(error);
    dialog.showErrorBox('Shipyard Studio', error.message);
    app.quit();
  });
}
