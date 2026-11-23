// Render the real UI at two origins, just as browser + desktop use two backends.
// Both backends use the isolated test database created by chat-persistence-smoke.
const { app, BrowserWindow } = require('electron');
const { writeFileSync, mkdirSync } = require('node:fs');
const path = require('node:path');
const origins = [process.env.UI_SMOKE_FIRST, process.env.UI_SMOKE_SECOND].filter(Boolean);
const profile = path.resolve(process.env.UI_SMOKE_PROFILE);
mkdirSync(profile, { recursive: true });
app.setPath('userData', profile);
app.setPath('sessionData', profile);
writeFileSync(path.join(profile, 'main-started.txt'), process.versions.electron);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const windows = [];
async function until(window, expression) {
  for (let n = 0; n < 100; n++) {
    if (await window.webContents.executeJavaScript(expression)) return;
    await wait(100);
  }
  throw new Error(`UI did not reach expected state: ${expression}`);
}
app.whenReady().then(async () => {
  for (const origin of origins) {
    const window = new BrowserWindow({ width: 1280, height: 900, show: false, webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, partition: `fixture-${Math.random()}` } });
    windows.push(window);
    await window.loadURL(origin);
    await until(window, `Array.from(document.querySelectorAll('.thread')).some(el => el.textContent.includes('现在几点'))`);
    await window.webContents.executeJavaScript(`Array.from(document.querySelectorAll('.thread')).find(el => el.textContent.includes('现在几点')).click()`);
    await until(window, `document.querySelector('.message-list')?.textContent.includes('本地持久化自检完成')`);
  }
  const [first, second] = windows;
  const result = await second.webContents.executeJavaScript(`(async () => {
    const history = await fetch('/api/history').then(r => r.json());
    const session = history.sessions.find(s => s.id === 'persistence-smoke');
    const response = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      id: session.id, model: session.model, messages: [...session.messages, { id: 'sync-next-user', role: 'user', parts: [{ type: 'text', text: 'sync-next' }] }]
    }) });
    const text = await response.text();
    return { status: response.status, hasReply: text.includes('跨端同步回复') };
  })()`);
  if (result.status !== 200 || !result.hasReply) throw new Error(`Cross-backend request failed: ${JSON.stringify(result)}`);
  for (const window of windows) {
    await until(window, `document.querySelector('.message-list')?.textContent.includes('跨端同步回复')`);
    await until(window, `document.querySelector('.message-list')?.textContent.includes('本地持久化自检完成') && document.querySelectorAll('.chat-message').length === 4`);
    const state = await window.webContents.executeJavaScript(`({ legacy: localStorage.getItem('windows-assistant.chats.v1'), sqlite: document.querySelector('.sidebar-footer')?.textContent.includes('SQLite'), images: Array.from(document.images).every(image => image.complete && image.naturalWidth > 0) })`);
    if (state.legacy !== null || !state.sqlite || !state.images) throw new Error(`UI persistence check failed: ${JSON.stringify(state)}`);
  }
  const image = await first.webContents.capturePage();
  writeFileSync(path.resolve('data/sqlite-ui-smoke.png'), image.toPNG());
  writeFileSync(path.join(profile, 'result.json'), JSON.stringify({ passed: true, windows: windows.length }));
  console.log('PASS: two isolated Electron browser contexts at different backend ports auto-sync SQLite messages, restore attachments and do not write localStorage');
  app.exit(0);
}).catch(error => { writeFileSync(path.join(profile, 'result.json'), JSON.stringify({ passed: false, error: error.message })); console.error(error); app.exit(1); });
