const { app, BrowserWindow } = require('electron');
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const profile = path.resolve(process.env.FACT_UI_PROFILE);
mkdirSync(profile, { recursive: true });
app.setPath('userData', profile);
app.setPath('sessionData', profile);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(window, expression) {
  for (let n = 0; n < 100; n++) {
    if (await window.webContents.executeJavaScript(expression)) return;
    await wait(100);
  }
  throw Error('UI timeout: ' + expression);
}
app
  .whenReady()
  .then(async () => {
    const window = new BrowserWindow({
      width: 1320,
      height: 960,
      show: false,
      backgroundColor: '#f9faf7',
      webPreferences: {
        offscreen: true,
        backgroundThrottling: false,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    const js = async (code) => {
      try {
        return await window.webContents.executeJavaScript(code);
      } catch (error) {
        throw Error(code + ' -> ' + error.message);
      }
    };
    let requests = 0;
    window.webContents.session.webRequest.onBeforeRequest((details, callback) => {
      if (
        details.url.includes('/api/chat') ||
        (details.url.includes('/api/facts') && details.method !== 'GET')
      )
        requests++;
      callback({});
    });
    await window.loadURL(process.env.FACT_UI_ORIGIN);
    await window.webContents.insertCSS(
      '*,*::before,*::after{animation:none!important;transition:none!important}',
    );
    await until(window, "!!document.querySelector('.fact-trigger')");
    await js("document.querySelector('.fact-trigger').click()");
    await until(window, "document.querySelectorAll('.fact-group-card').length===2");
    const stats = await js("document.querySelector('.fact-summary-strip').innerText");
    if (!stats.includes('8') || !stats.includes('0')) throw Error('Incorrect statistics: ' + stats);
    await js(
      "Array.from(document.querySelectorAll('.fact-group-card')).find(b=>b.textContent.includes('生活')).click()",
    );
    await until(window, "document.querySelectorAll('.fact-version-card').length===6");
    await js(
      "document.querySelector('[data-fact-id=\"2\"]').open=true;document.querySelector('[data-fact-id=\"2\"]').scrollIntoView({block:'nearest'})",
    );
    if (
      !(await js(
        "document.querySelector('[data-fact-id=\"2\"]').innerText.includes('旧陈述已被纠正')",
      ))
    )
      throw Error('Correction label missing');
    await js('document.querySelector(\'[data-fact-id="5"]\').open=true');
    if (
      !(await js(
        "document.querySelector('[data-fact-id=\"5\"]').innerText.includes('不代表其内容一定被否定')",
      ))
    )
      throw Error('Pending resolution explanation missing');
    await js(
      "document.querySelector('[aria-label=筛选事实状态]').value='active';document.querySelector('[aria-label=筛选事实状态]').dispatchEvent(new Event('change',{bubbles:true}))",
    );
    await until(window, "document.querySelectorAll('.fact-group-card').length===0");
    await js("document.querySelector('.fact-detail-empty button').click()");
    await until(window, "document.querySelectorAll('.fact-group-card').length===2");
    await js(
      "Array.from(document.querySelectorAll('.fact-space-tabs button')).find(b=>b.textContent==='个人记忆').click()",
    );
    await until(window, "document.querySelectorAll('.fact-group-card').length===0");
    await js(
      "Array.from(document.querySelectorAll('.fact-space-tabs button')).find(b=>b.textContent==='全部').click()",
    );
    await until(window, "document.querySelectorAll('.fact-group-card').length===2");
    await js(
      "const input=document.querySelector('[aria-label=搜索事实记忆]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'不存在的字段');input.dispatchEvent(new Event('input',{bubbles:true}))",
    );
    await until(window, "document.querySelectorAll('.fact-group-card').length===0");
    await js("document.querySelector('.fact-detail-empty button').click()");
    await until(window, "document.querySelectorAll('.fact-group-card').length===2");
    await js(
      "Array.from(document.querySelectorAll('.fact-group-card')).find(b=>b.textContent.includes('生活')).click();document.querySelectorAll('.fact-version-card').forEach((el,i)=>el.open=i<2);document.querySelector('.fact-detail-pane').scrollTop=0",
    );
    await wait(250);
    writeFileSync(
      path.resolve('data/fact-memory-ui-desktop.png'),
      (await window.webContents.capturePage()).toPNG(),
    );
    const desktopFit = await js(
      "(()=>{const r=document.querySelector('.fact-dialog').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})()",
    );
    if (!desktopFit) throw Error('Desktop dialog overflow');
    window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    window.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
    await until(window, "!document.querySelector('.fact-dialog')");
    if (!(await js("document.activeElement.classList.contains('fact-trigger')")))
      throw Error('Focus not restored');
    window.setContentSize(420, 880);
    await js("document.querySelector('.fact-trigger').click()");
    await until(window, "document.querySelectorAll('.fact-group-card').length===2");
    await wait(200);
    const mobileFit = await js(
      "(()=>{const el=document.querySelector('.fact-dialog'),r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&el.scrollWidth<=el.clientWidth})()",
    );
    if (!mobileFit) throw Error('Mobile dialog overflow');
    writeFileSync(
      path.resolve('data/fact-memory-ui-mobile.png'),
      (await window.webContents.capturePage()).toPNG(),
    );
    if (requests) throw Error('UI issued unexpected writes: ' + requests);
    const result = {
      passed: true,
      groups: 2,
      versions: 8,
      checks: [
        'desktop/mobile layout',
        'grouped version timeline',
        'correction and resolved pending labels',
        'state and space filters',
        'search and reset',
        'escape and focus return',
        'read-only requests',
      ],
    };
    writeFileSync(process.env.FACT_UI_RESULT, JSON.stringify(result));
    app.exit(0);
  })
  .catch((error) => {
    writeFileSync(
      process.env.FACT_UI_RESULT,
      JSON.stringify({ passed: false, error: error.message }),
    );
    console.error(error);
    app.exit(1);
  });
