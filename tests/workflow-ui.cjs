const { app, BrowserWindow } = require('electron');
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const profile = path.resolve(process.env.WORK_UI_PROFILE);
mkdirSync(profile, { recursive: true });
app.setPath('userData', profile);
app.setPath('sessionData', profile);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let window;
const js = (code) => window.webContents.executeJavaScript(code);
async function until(code) {
  for (let i = 0; i < 220; i++) {
    if (await js(code)) return;
    await wait(100);
  }
  throw Error('UI timeout: ' + code);
}
async function type(text) {
  await js(
    `(()=>{const el=document.querySelector('textarea[aria-label=消息]');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el,${JSON.stringify(text)});el.dispatchEvent(new Event('input',{bubbles:true}))})()`,
  );
}
app
  .whenReady()
  .then(async () => {
    window = new BrowserWindow({
      width: 1320,
      height: 960,
      show: false,
      backgroundColor: '#f9faf7',
      webPreferences: {
        offscreen: true,
        backgroundThrottling: false,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    await window.loadURL(process.env.WORK_UI_ORIGIN);
    await window.webContents.insertCSS(
      '*,*::before,*::after{animation:none!important;transition:none!important}',
    );
    await until("!!document.querySelector('.agent-mode')");
    if (process.env.WORK_UI_LEGACY_TASK) {
      const selector = '[data-legacy-task="' + process.env.WORK_UI_LEGACY_TASK + '"]';
      await until('!!document.querySelector(' + JSON.stringify(selector) + ')');
      await js(
        '(()=>{const b=document.querySelector(' +
          JSON.stringify(selector) +
          ');b.closest(".work-execution").open=true;b.click()})()',
      );
      await until(
        `fetch('/api/tasks').then(r=>r.json()).then(b=>b.tasks[0]?.id===${JSON.stringify(process.env.WORK_UI_LEGACY_TASK)}&&b.tasks[0]?.state==='completed')`,
      );
      await until(
        "document.querySelector('.work-turn:last-child .user-text')?.textContent==='重试当前任务'",
      );
    }
    await until("!document.querySelector('.new-chat').disabled");
    await js("document.querySelector('.new-chat').click()");
    await until("!!document.querySelector('.empty-chat')");
    await js(
      "Array.from(document.querySelectorAll('.agent-mode button')).find(b=>b.textContent==='工作').click()",
    );
    await type('先生成计划，等我确认后下载测试文档，然后写入使用说明。');
    await until(
      "!!document.querySelector('button[type=submit]')&&!document.querySelector('button[type=submit]').disabled",
    );
    await js("document.querySelector('button[type=submit]').click()");
    await until(
      "Array.from(document.querySelectorAll('.composer button')).some(b=>b.textContent==='确认并继续')",
    );
    if (await js("!!document.querySelector('[aria-label=工作任务列表]')"))
      throw Error('Redundant task list remains');
    await js(
      "Array.from(document.querySelectorAll('.composer button')).find(b=>b.textContent==='确认并继续').click()",
    );
    await until(
      "document.querySelector('.work-progress-dock')?.textContent.includes('1/2 已验收')",
    );
    await js("document.querySelector('.composer button[aria-label=暂停任务]').click()");
    await until(
      "document.querySelector('.work-progress-dock > summary')?.textContent.includes('已暂停')",
    );
    await window.reload();
    await until(
      "document.querySelector('.work-progress-dock > summary')?.textContent.includes('已暂停')",
    );
    await js(
      "document.querySelector('.work-progress-dock').open=true;document.querySelector('.chat-scroll').scrollTop=document.querySelector('.chat-scroll').scrollHeight",
    );
    await wait(200);
    const fit = await js(
      "(()=>{const d=document.querySelector('.work-progress-dock'),r=d.getBoundingClientRect(),input=document.querySelector('.composer').getBoundingClientRect();return r.top>=0&&r.bottom<=input.top&&input.bottom<=innerHeight&&document.documentElement.scrollWidth<=innerWidth})()",
    );
    if (!fit) throw Error('Bottom progress/composer overflow');
    writeFileSync(
      path.resolve('data/dynamic-work-ui-desktop.png'),
      (await window.webContents.capturePage()).toPNG(),
    );
    window.setContentSize(460, 960);
    await wait(300);
    const mobile = await js(
      "(()=>{const r=document.querySelector('.work-progress-dock > summary').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&document.documentElement.scrollWidth<=innerWidth})()",
    );
    if (!mobile) throw Error('Mobile overflow');
    writeFileSync(
      path.resolve('data/dynamic-work-ui-mobile.png'),
      (await window.webContents.capturePage()).toPNG(),
    );
    await type('extra-fixture：请生成一个写有新增成功的附加文件');
    await js("document.querySelector('button[type=submit]').click()");
    await until(
      "document.querySelector('.work-progress-dock > summary')?.textContent.includes('验收完成')&&document.querySelector('.work-progress-dock > summary')?.textContent.includes('3/3')",
    );
    if (
      !(await js(
        "Array.from(document.querySelectorAll('.user-text')).some(e=>e.textContent.includes('extra-fixture'))",
      ))
    )
      throw Error('Follow-up message missing');
    if (
      await js(
        "Array.from(document.querySelectorAll('.composer button')).some(b=>b.textContent==='确认并继续')",
      )
    )
      throw Error('Internal replan wrongly requires another confirmation');
    const previousTask = await js("document.querySelector('.work-progress-dock').dataset.taskId");
    await type('新任务：在独立目录下载测试文档并生成另一份报告');
    await js("document.querySelector('button[type=submit]').click()");
    await until(
      `document.querySelector('.work-progress-dock')?.dataset.taskId!==${JSON.stringify(previousTask)}&&document.querySelector('.work-progress-dock > summary')?.textContent.includes('验收完成')&&document.querySelector('.work-progress-dock > summary')?.textContent.includes('2/2')`,
    );
    if (
      !(await js(
        "Array.from(document.querySelectorAll('.user-text')).some(e=>e.textContent.includes('extra-fixture'))",
      ))
    )
      throw Error('Previous task history lost');
    await window.reload();
    await until(
      `document.querySelector('.work-progress-dock')?.dataset.taskId!==${JSON.stringify(previousTask)}&&document.querySelector('.work-progress-dock > summary')?.textContent.includes('2/2')`,
    );
    writeFileSync(
      process.env.WORK_UI_RESULT,
      JSON.stringify({
        passed: true,
        checks: [
          'legacy failure retry targets the earlier task and appends at end of timeline',
          'one conversation without a nested task list',
          'initial explicit approval only',
          'pause in composer',
          'reload restores work mode and paused task',
          'bottom collapsible progress always visible',
          'follow-up through composer resumes same task',
          'internal plan revision auto-continues',
          'desktop and narrow viewport',
        ],
      }),
    );
    app.exit(0);
  })
  .catch((error) => {
    writeFileSync(
      process.env.WORK_UI_RESULT,
      JSON.stringify({ passed: false, error: error.message }),
    );
    console.error(error);
    app.exit(1);
  });
