import { notes } from './notes.js';
import { cases, snapshot } from './cases.js';
import { animateRoom } from './room-motion.js';
import { readingPage, openReading } from './reading.js';

const view = document.querySelector('#view');
const localStudy = location.hostname === '127.0.0.1';
document.querySelector('nav a[href="#reading"]').hidden = !localStudy;
const toast = document.querySelector('#toast');
const storageKey = 'savepoint-study-v1';
let stored;
try { stored = JSON.parse(localStorage.getItem(storageKey)); } catch {}
const progress = {
  caseKey: Object.hasOwn(cases, stored?.caseKey ?? '') ? stored.caseKey : 'offset',
  steps: {}, last: stored?.last, night: stored?.night === true, paused: stored?.paused === true,
  drafts: {}, best: Number.isSafeInteger(stored?.best) ? stored.best : 0
};
for (const [key, scenario] of Object.entries(cases)) {
  const n = stored?.steps?.[key];
  progress.steps[key] = Number.isInteger(n) && scenario.steps[n] ? n : 0;
}
const queries = {
  stock: ['追踪托盘', "SELECT * FROM inventory\nWHERE pallet_id = 'TP-203';"],
  order: ['同单任务', "SELECT task_id, pallet_id, vehicle, origin, status\nFROM tasks WHERE order_no = 'CK-0815';"],
  bins: ['查看库位', 'SELECT code, locked, pallet_id\nFROM locations ORDER BY code;'],
  current: ['任务列表', 'SELECT * FROM tasks ORDER BY task_id DESC;']
};
for (const id of Object.keys(queries)) {
  if (typeof stored?.drafts?.[id] === 'string') progress.drafts[id] = stored.drafts[id];
}
progress.query = Object.hasOwn(queries, stored?.query ?? '') ? stored.query : 'stock';

let toastTimer;
function tell(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}
function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(progress)); }
  catch { tell('浏览器存储不可用，本次进度只保留到关闭页面。'); }
}
function remember(page) {
  progress.last = page;
  save();
}

function icon(name) {
  return `<span class="sprite ${name}" aria-hidden="true"></span>`;
}
function entries(keys) {
  return keys.map(key => `<a class="entry" href="#note/${key}">
    ${icon(notes[key].icon)}<span>${notes[key].title}</span><b>→</b></a>`).join('');
}
function room() {
  const [section, id] = (typeof progress.last === 'string' ? progress.last : '').split('/');
  const note = section === 'note' && Object.hasOwn(notes, id) ? notes[id] : null;
  const lab = section === 'sql';
  const current = cases[progress.caseKey];
  const path = note ? 'note/' + id : lab ? 'sql' : 'wms';
  const headline = note ? note.title : lab ? '用 SQL 追踪托盘' : current.title;
  const primary = note ? '继续阅读' : lab ? '继续实验' : progress.last ? '继续演练' : '进入演练';
  return `<section class="panorama" aria-label="互动书房">
    <div class="room-art">
      <img class="backdrop" src="./assets/room.png" alt="夕阳下，严浩坐在电脑前，橘猫趴在窗台上，搬运机器人阿七在仓库沙盘里。">
      <div class="actors" aria-hidden="true"></div>
      <div class="dusk"></div>
      <div class="dust" aria-hidden="true">${Array.from({length:16}, (_,i) =>
        `<i style="left:${31+(i*29)%60}%;top:${8+(i*19)%57}%;animation-delay:-${i*1.7}s"></i>`).join('')}</div>
      <a class="spot book" href="#notes"><span>学习笔记</span></a>
      <a class="spot pc" href="#sql"><span>编程实验</span></a>
      <a class="spot model" href="#wms" aria-label="WMS 演练 · 搬运机器人阿七 AGV-07"><span>WMS 演练</span><small>阿七 · AGV-07</small></a>
      <a class="secret shelf-link" href="${localStudy ? '#reading' : '#notes'}" aria-label="${localStudy ? '我的微信读书书架' : '书架上的笔记'}" title="${localStudy ? '我的书架' : '学习笔记'}"></a>
      <a class="secret wall" href="#note/mes" aria-label="墙上的 MES 工艺图" title="小火车补料"></a>
      <button type="button" class="secret light" data-act="light" title="台灯 · 切换光线" aria-label="切换书房光线" aria-pressed="${progress.night}"></button>
      <button type="button" class="secret cat" data-act="cat" title="摸摸猫" aria-label="摸摸窗台上的猫"></button>
      <a class="secret gamepad" href="#game" aria-label="手柄小游戏" title="试试手柄"></a>
      <a class="secret reader" href="#about" aria-label="认识严浩" title="认识严浩"></a>
      <i class="glow screen"></i><i class="glow bulb"></i>
      <span class="steam" aria-hidden="true"></span>
      <span class="cat-reply" role="status"></span>
    </div>
    <button type="button" class="motion-switch" data-act="motion" aria-label="暂停书房动画"></button>
  </section>
  <div class="mobile-links">
    <a href="#notes">学习笔记</a><a href="#sql">编程实验</a><a href="#wms">WMS 演练</a>
  </div>
  <div class="desk-bottom">
    <section class="resume">
      <h2>${icon('bookmark')}${progress.last ? '上次学到这里' : '从这里开始'}</h2>
      <h1>${headline}</h1>
      <div class="actions">
        <a class="pixel" href="#${path}">${primary} <span>→</span></a>
        ${note ? '<a class="text-link" href="#notes">全部笔记 ↗</a>' :
          `<a class="text-link" href="#note/${lab ? 'sql' : current.note}">读笔记 ↗</a>`}
      </div>
    </section>
    <section class="recent"><h2>${icon('sheet')}最近记录</h2>
      ${entries(['order','blocked','sql'])}
    </section>
  </div>`;
}

function back() {
  return '<a class="back" href="#room">← 回到书房</a>';
}
function library() {
  return `<section class="inside narrow">${back()}
    <h1>学习笔记</h1><div class="index">${entries(Object.keys(notes))}</div>
    <div class="actions"><a class="pixel" href="#sql">编程实验 →</a><a class="text-link" href="#wms">WMS 演练 ↗</a></div>
  </section>`;
}
function article(id) {
  const note = notes[id];
  remember('note/' + id);
  return `<article class="inside narrow">
    <div class="row">${back()}<a class="back" href="#notes">全部笔记 →</a></div>
    <p class="tag">${note.tag}</p><h1>${note.title}</h1>
    ${note.sections.map(([heading, text]) =>
      `<section class="paragraph"><h2>${heading}</h2><p>${text}</p></section>`).join('')}
    <div class="actions">
      ${note.caseKey ? `<a class="pixel" href="#wms/${note.caseKey}">对应演练 →</a>` : ''}
      <a class="text-link" href="#sql/${id === 'order' ? 'order' : 'stock'}">动手查一查 ↗</a>
    </div>
  </article>`;
}
function about() {
  return `<article class="inside narrow">${back()}
    <h1>你好，我是严浩。</h1>
    <p>我在制造业现场做过 MES 实施和 WMS 运维。车间里有些问题，我当时知道怎么处理，后来又想弄明白，系统里到底发生了什么。</p>
    <p>所以有了这间书房。我把现场经历写进笔记，把记不准的细节留作问题，再用虚构的数据和小实验验证自己的理解。</p>
    <p>沙盘里那辆搬运机器人叫「阿七」，车号是 AGV-07。它在取货点停了很久，调度系统却没报错。你会先查哪里？</p>
    <div class="actions"><a class="pixel" href="#wms/offset">去看看阿七 →</a>
      <a class="text-link" target="_blank" rel="noopener" href="https://github.com/yanhaha233">GitHub ↗</a></div>
  </article>`;
}

function table(headers, values) {
  const container = document.createElement('div');
  container.className = 'table-wrap';
  const table = document.createElement('table');
  const heading = table.createTHead().insertRow();
  for (const name of headers) {
    const cell = document.createElement('th');
    cell.textContent = name;
    heading.append(cell);
  }
  const body = table.createTBody();
  for (const entry of values) {
    const row = body.insertRow();
    for (const value of entry) row.insertCell().textContent = value ?? '—';
  }
  container.append(table);
  return container;
}

function currentState() {
  return snapshot(progress.caseKey, progress.steps[progress.caseKey]);
}

function warehousePicture(key, index, task, stock) {
  if (key === 'offset' && index === 3) {
    return '<div class="case-picture" role="img" aria-label="现场反馈，AGV-07 停在 B03，托盘摆偏了"></div>';
  }
  let caption;
  if (index === 0) caption = '待下发列表 · ' + task.order_no;
  else if (index === 1) caption = '当前任务 · ' + task.task_id + ' / ' + task.vehicle;
  else if (task.status === '运输中') caption = task.vehicle + ' · ' + task.origin + ' → D01';
  else if (task.status === '已完成') caption = stock.pallet_id + ' · 已送达 ' + stock.bin;
  else if (task.status === '人工结束') caption = stock.pallet_id + ' · ' + stock.area + ' / ' + stock.bin;
  else if (key === 'blocked' && index === 3) caption = '现场 · B03 被人工货占用';
  else caption = '调度 · ' + task.vehicle + ' 停留在 ' + task.origin;
  return `<div class="case-picture tabletop"><span>${caption}</span></div>`;
}

function exercise() {
  const key = progress.caseKey;
  const scenario = cases[key];
  const index = progress.steps[key];
  const { step, task, inventory, locations } = currentState();
  const selected = inventory[0];
  const blocked = locations.find(row => row.code === 'B03').locked;
  const tabs = Object.entries(cases).map(([id, item]) =>
    `<a href="#wms/${id}" ${key === id ? 'aria-current="page"' : ''}>${item.name}</a>`).join('');
  return `<section class="inside">
    <div class="row">${back()}<button data-act="reset" class="back">↻ 重新演练</button></div>
    <div class="row"><h1>${scenario.title}</h1><div class="tabs">${tabs}</div></div>
    <div class="practice">
      ${warehousePicture(key, index, task, selected)}
      <section class="task" aria-label="模拟出库任务">
        <div class="row"><h2>${step.title}</h2><span class="tag">${task.status}</span></div>
        <dl>
          <div><dt>出库单号</dt><dd>${task.order_no}</dd></div>
          <div><dt>车辆编号</dt><dd>${task.vehicle ?? '等待分配'}</dd></div>
          <div><dt>取货点</dt><dd>B03</dd></div>
        </dl>
        <p aria-live="polite">${step.text}</p>
        <div class="actions">
          ${step.action ? `<button class="pixel" data-act="advance" data-at="${index}">${step.action} →</button>` :
            `<a class="pixel" href="#note/${scenario.note}">回顾笔记 →</a>`}
          ${step.wrong ? `<button class="text-link" data-act="hint">${step.wrong}</button>` : ''}
        </div>
        <p id="hint" role="status"></p>
      </section>
    </div>
    <section class="ledger">
      <div class="row"><h2>${icon('shelf')}库存与任务</h2>
        <span class="muted">模拟数据 · 第 ${index + 1} / ${scenario.steps.length} 步</span></div>
      ${table(['托盘号','库存归属','账面位置','预留单号'],inventory.map(i => Object.values(i))).outerHTML}
      <p class="small">${index ? '原任务 ' + task.task_id + ' · ' + task.status : '待下发，尚未生成搬运任务'}　 /　 B03 · ${blocked ? '已锁定' : selected.bin === 'B03' ? '有货' : '空闲'}</p>
      ${key === 'blocked' ? '<p class="small muted">本例假设转库时同步锁住 B03。具体锁位时点以现场规则为准。</p>' : ''}
    </section>
    ${editor(progress.query)}
  </section>`;
}

function editor(id) {
  const options = Object.entries(queries).map(([key, [caption]]) =>
    `<option value="${key}" ${key === id ? 'selected' : ''}>${caption}</option>`).join('');
  return `<section class="editor">
    <div class="row"><h2>${icon('data')}动手查一查</h2>
      <select aria-label="选择查询练习" id="examples">${options}</select></div>
    <div class="edit-line">
      <textarea id="sql" maxlength="5000" rows="4" spellcheck="false" aria-label="SQL 查询"></textarea>
      <div class="query-actions">
        <button class="pixel" data-act="run">▷ 运行查询</button>
        <button class="back" data-act="restore">恢复示例</button>
      </div>
    </div>
    <div class="results" aria-live="polite"></div>
    <details><summary>查看表结构与练习提示</summary>
      <p>tasks 记录已下发的任务。可查 task_id、order_no、pallet_id、vehicle、origin、status。</p>
      <p>inventory 记录库存。可查 pallet_id、area、bin、reserved_by。</p>
      <p>locations 记录自动库位。可查 code、locked、pallet_id。locked 为 1 表示已锁定。</p>
      <p>试试把托盘号换成 TP-901。一次运行一条只读 SQLite 查询，按 Ctrl + Enter 也可以执行。</p>
    </details>
  </section>`;
}
function experiments(id) {
  return `<section class="inside narrow">${back()}<h1>编程实验</h1>
    <p>同一仓库，两套点位记录。跟着托盘号查一查，货物现在记在哪里？</p>
    <div class="row"><span class="muted">SQLite · 当前演练「${cases[progress.caseKey].name}」</span>
      <a href="#wms" class="text-link">去改变库存 ↗</a></div>
    ${editor(id)}
  </section>`;
}
let worker;
let timeout;
function endQuery() {
  clearTimeout(timeout);
  worker?.terminate();
  worker = null;
}
function fillQuery() {
  const id = document.querySelector('#examples').value;
  document.querySelector('#sql').value = progress.drafts[id] ?? queries[id][1];
  document.querySelector('.results').replaceChildren();
}
function runQuery() {
  endQuery();
  const output = document.querySelector('.results');
  const sql = document.querySelector('#sql').value;
  const { tasks, inventory, locations } = currentState();
  output.textContent = '正在查询…';
  worker = new Worker('./sql-worker.js');
  timeout = setTimeout(() => {
    endQuery();
    output.textContent = '查询时间过长，请缩小范围后重试。';
  }, 5000);
  worker.onmessage = ({data}) => {
    endQuery();
    if (data.error) {
      output.textContent = '请检查 SQL · ' + data.error;
      return;
    }
    const count = data.rows.length;
    output.textContent = count > 100 ? '显示前 100 行' : `查询结果 · ${count} 行`;
    output.append(table(data.columns, data.rows.slice(0,100)));
  };
  worker.onerror = () => {
    endQuery();
    output.textContent = 'SQLite 启动失败，请刷新页面重试。';
  };
  worker.postMessage({sql, tables: {tasks, inventory, locations}});
}

let sequence = [];
let matched = 0;
let playing = false;
let roundTimer;
function game() {
  return `<section class="inside narrow game">
    ${back()}<h1>货位记忆</h1><p>记住指示灯亮起的顺序，再依次点选货位。每轮多一个信号。</p>
    <div class="pads">${['A01','A02','B01','B02'].map((label, i) =>
      `<button data-pad="${i}" disabled>${icon(i % 2 ? 'shelf' : 'box')}${label}</button>`).join('')}</div>
    <p id="game-status" role="status">最高纪录 · ${progress.best} 轮</p>
    <button class="pixel" data-act="start">开始挑战 →</button>
  </section>`;
}
function newRound() {
  const pads = [...view.querySelectorAll('[data-pad]')];
  const message = document.querySelector('#game-status');
  sequence.push(Math.floor(Math.random() * pads.length));
  playing = false;
  matched = 0;
  pads.forEach(pad => pad.disabled = true);
  message.textContent = `第 ${sequence.length} 轮 · 看指示灯`;
  let pos = 0;
  function flash() {
    if (pos === sequence.length) {
      playing = true;
      pads.forEach(pad => pad.disabled = false);
      message.textContent = '轮到你了';
      return;
    }
    const pad = pads[sequence[pos++]];
    pad.classList.add('lit');
    roundTimer = setTimeout(() => {
      pad.classList.remove('lit');
      roundTimer = setTimeout(flash, 230);
    }, 570);
  }
  roundTimer = setTimeout(flash, 450);
}
function tapPad(pad) {
  if (!playing) return;
  const status = document.querySelector('#game-status');
  if (Number(pad.dataset.pad) !== sequence[matched]) {
    playing = false;
    status.textContent = `挑战结束 · 通过 ${sequence.length - 1} 轮 · 最佳 ${progress.best} 轮`;
    view.querySelector('[data-act="start"]').hidden = false;
    view.querySelectorAll('[data-pad]').forEach(item => item.disabled = true);
    return;
  }
  matched++;
  status.textContent = `已匹配 ${matched} / ${sequence.length}`;
  if (matched === sequence.length) {
    playing = false;
    progress.best = Math.max(progress.best, sequence.length);
    save();
    status.textContent = '正确！准备下一轮';
    roundTimer = setTimeout(newRound, 850);
  }
}

let motion;
let closeReading;
function render(scroll = true) {
  closeReading?.();
  closeReading = null;
  motion?.dispose();
  motion = null;
  endQuery();
  clearTimeout(roundTimer);
  const [route, id] = location.hash.slice(1).split('/');
  let page = route || 'room';
  let content;
  switch (page) {
    case 'reading':
      if (localStudy) content = readingPage();
      else { page = 'notes'; content = library(); }
      break;
    case 'wms':
      if (Object.hasOwn(cases, id)) progress.caseKey = id;
      remember('wms');
      content = exercise();
      break;
    case 'sql':
      if (Object.hasOwn(queries, id)) progress.query = id;
      remember('sql');
      content = experiments(progress.query);
      break;
    case 'note':
      content = Object.hasOwn(notes, id) ? article(id) : library();
      break;
    case 'notes': content = library(); break;
    case 'about': content = about(); break;
    case 'game': content = game(); break;
    default:
      page = 'room';
      content = room();
  }
  view.innerHTML = content;
  if (page === 'reading') closeReading = openReading(view);
  if (page === 'room') motion = animateRoom(view.querySelector('.panorama'), progress.paused);
  document.title = page === 'room' ? '存档点 · 严浩的书房' : view.querySelector('h1').textContent + ' · 存档点';
  const selected = page === 'note' ? 'notes' : page;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === '#' + selected) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.body.classList.toggle('night', progress.night);
  if (view.querySelector('#sql')) fillQuery();
  if (scroll) {
    window.scrollTo(0, 0);
    view.focus({ preventScroll: true });
  }
}

let catTimer;
let strokes = 0;
view.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.hasAttribute('data-pad')) return tapPad(button);
  const key = progress.caseKey;
  switch (button.dataset.act) {
    case 'advance':
      if (Number(button.dataset.at) !== progress.steps[key] || !currentState().step.action) return;
      progress.steps[key]++;
      save();
      render(false);
      view.querySelector('.task .pixel').focus({preventScroll:true});
      break;
    case 'hint':
      view.querySelector('#hint').textContent = currentState().step.hint;
      break;
    case 'reset':
      progress.steps[key] = 0;
      save();
      render();
      tell('当前演练已重新开始');
      break;
    case 'light':
      progress.night = !progress.night;
      document.body.classList.toggle('night', progress.night);
      button.setAttribute('aria-pressed', String(progress.night));
      save();
      break;
    case 'motion':
      progress.paused = motion.toggle();
      save();
      break;
    case 'cat': {
      motion.pet();
      const reply = view.querySelector('.cat-reply');
      reply.textContent = ['喵 ～','呼噜呼噜…','存档成功 ♥'][strokes++ % 3];
      reply.classList.add('show');
      clearTimeout(catTimer);
      catTimer = setTimeout(() => reply.classList.remove('show'), 1800);
      break;
    }
    case 'restore':
      delete progress.drafts[view.querySelector('#examples').value];
      save();
      endQuery();
      fillQuery();
      break;
    case 'run': runQuery(); break;
    case 'start':
      sequence = [];
      button.hidden = true;
      newRound();
      break;
  }
});
view.addEventListener('input', event => {
  if (event.target.id === 'sql') {
    progress.drafts[view.querySelector('#examples').value] = event.target.value;
    save();
  }
});
view.addEventListener('change', event => {
  if (event.target.id === 'examples') {
    endQuery();
    progress.query = event.target.value;
    if (location.hash.startsWith('#sql/')) history.replaceState(null, '', '#sql/' + progress.query);
    save();
    fillQuery();
  }
});
view.addEventListener('keydown', event => {
  if (event.target.id === 'sql' && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    runQuery();
  }
});
window.addEventListener('hashchange', () => render());
render();
