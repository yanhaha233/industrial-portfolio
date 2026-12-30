const home = 'https://weread.qq.com/';
const service = location.origin === 'http://127.0.0.1:8316' ? 'http://127.0.0.1:8317' : '';
const messages = {
  missing: '先在本机窗口保存密钥，再点「重新同步」。',
  auth: '微信读书未接受当前密钥，请在本机重新连接。',
  unavailable: '微信读书暂时没有响应，稍后可以重新同步。',
  busy: '请稍等片刻再试。如果连接窗口已经打开，请先完成操作。',
  setup: '请在项目目录运行 python weread_key.py，保存后重新同步。',
  incomplete: '缺少完整的逐日数据，暂时无法计算这段时间。',
  not_found: '这本书已不在当前可见书架里，请重新同步。',
  static: '请在项目目录用 python study.py 启动带书架的本机书房。'
};

export function readingPage() {
  return `<section class="inside reading" aria-label="我的书架">
    <div class="row">
      <a class="back" href="#room">← 回到书房</a>
      <span class="shelf-local">仅本机可见 · 微信读书</span>
    </div>
    <div class="reading-head row">
      <h1>我的书架</h1>
      <button class="back" data-read="sync">↻ 重新同步</button>
    </div>
    <div class="reading-spread">
      <div class="shelf-art" aria-hidden="true"><i></i></div>
      <div id="reading-intro">
        <h2>阅读足迹</h2>
        <p id="intro-label" role="status">正在取回书架和笔记…</p>
        <div class="actions">
          <button class="pixel" data-read="connect" hidden>连接微信读书</button>
          <a class="text-link" id="key-link" href="https://weread.qq.com/r/weread-skills" target="_blank" rel="noopener noreferrer" hidden>获取密钥 ↗</a>
        </div>
      </div>
      <section id="reading-stats" hidden>
        <div class="row">
          <h2>阅读足迹</h2>
          <div class="tabs" role="group" aria-label="统计周期">
            <button data-period="since">起点至今</button><button data-period="weekly">本周</button>
            <button data-period="monthly">本月</button><button data-period="annually">今年</button>
            <button data-period="overall">全部</button>
          </div>
        </div>
        <dl>
          <div><dt>阅读与听书</dt><dd id="read-duration">—</dd></div>
          <div><dt>阅读天数</dt><dd id="read-days">—</dd></div>
          <div><dt id="finished-label">历史读完</dt><dd id="read-finished">—</dd></div>
        </dl>
        <p id="stats-note" class="muted" role="status"></p>
      </section>
    </div>
    <div class="library" hidden>
      <section class="bookcase" aria-label="书籍展示">
        <div class="tabs" role="group" aria-label="筛选书籍">
          <button data-filter="all">全部</button><button data-filter="finished">已读完</button>
          <button data-filter="marks">有划线</button><button data-filter="thoughts">想法与书摘</button>
        </div>
        <div id="book-grid"></div>
        <p id="no-books" class="muted" hidden>这里暂时没有书。</p>
        <div class="book-pager" hidden>
          <button data-read="prev" aria-label="上一页书籍">← 上一页</button>
          <span id="page-number" aria-live="polite"></span>
          <button data-read="next" aria-label="下一页书籍">下一页 →</button>
        </div>
      </section>
      <section class="notebook" tabindex="-1" aria-label="划线与感悟">
        <div class="note-header row">
          <h2><span class="sprite bookmark" aria-hidden="true"></span>划线与感悟</h2>
          <span class="muted" id="note-count"></span>
        </div>
        <div class="note-paper">
          <h3 id="book-title"></h3>
          <div class="row note-byline">
            <span class="muted" id="book-byline"></span>
            <a id="book-open" class="text-link" target="_blank" rel="noopener noreferrer" hidden>打开阅读 ↗</a>
          </div>
          <div class="row note-tools">
            <span id="book-count"></span>
            <button data-read="only" aria-pressed="false" hidden>只看感悟</button>
          </div>
          <div class="note-scroll" role="region" aria-label="本书笔记正文" tabindex="0">
            <p class="muted" id="notes-status" role="status"></p>
            <div id="note-list"></div>
            <button data-read="more" class="text-link" hidden>展开更多 ↓</button>
          </div>
        </div>
        <button data-read="back" class="back">↑ 返回选书</button>
      </section>
    </div>
    <div class="reading-foot row">
      <span id="shelf-status" class="muted" role="status"></span>
      <button class="back" data-read="manage" hidden>管理连接</button>
    </div>
  </section>`;
}

export function duration(seconds) {
  if (!Number.isFinite(seconds)) return '—';
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return parts.map((v, i) => v ? v + [' 小时', ' 分', ' 秒'][i] : '').filter(Boolean).join(' ') || '0 分钟';
}

async function load(name, signal) {
  let response;
  try {
    response = await fetch(service + '/api/reading/' + name, {
      method: 'POST', headers: {'X-Savepoint': 'reading'}, signal,
      cache: 'no-store', credentials: 'omit', redirect: 'error'
    });
  } catch {
    throw Error('static');
  }
  if (!response.headers.get('Content-Type')?.includes('application/json')) throw Error('static');
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data;
}

function node(tag, text, className) {
  const elem = document.createElement(tag);
  if (className) elem.className = className;
  elem.textContent = text;
  return elem;
}

function bookTile(book, showDetails) {
  const tile = node('button', '', 'book-tile');
  tile.title = [book.title, book.author].filter(Boolean).join(' · ');
  const cover = node('span', '', 'book-cover');
  cover.setAttribute('aria-hidden', 'true');
  cover.append(node('span', book.title));
  if (book.cover) {
    const img = new Image();
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => img.remove();
    img.src = book.cover;
    cover.append(img);
  }
  if (book.finished) cover.append(node('small', '读完'));
  const caption = node('span', '', 'book-caption');
  caption.append(node('span', book.title, 'book-name'));
  if (showDetails) {
    const details = [book.author, book.lastRead && '上次阅读 ' + book.lastRead].filter(Boolean);
    for (const detail of details) caption.append(node('span', detail, 'book-detail'));
  }
  tile.append(cover, caption);
  return tile;
}

function noteEntry(entry) {
  const item = document.createElement('article');
  item.append(node('div', [entry.chapter, entry.date].filter(Boolean).join(' · '), 'muted'));
  if (entry.quote) item.append(node('blockquote', entry.quote));
  for (const thought of entry.thoughts) {
    const date = thought.date && thought.date !== entry.date ? ' · ' + thought.date : '';
    item.append(node('strong', '我的想法' + date), node('p', thought.text));
  }
  return item;
}

export function openReading(view) {
  const pane = view.querySelector('.reading');
  const el = selector => pane.querySelector(selector);
  const button = name => el('[data-read="' + name + '"]');
  const status = el('#shelf-status');
  const grid = el('#book-grid');
  const notebook = el('.notebook');
  const scroll = el('.note-scroll');
  const list = el('#note-list');
  const periods = [...pane.querySelectorAll('[data-period]')];
  const filters = [...pane.querySelectorAll('[data-filter]')];
  const pageSize = 6;
  let books = [], filtered = [], selected, filter = 'all', page = 0;
  let entries = [], onlyThoughts = false, shown = 0;
  let period = 'since', notesAvailable, shelfRequest, statsRequest, notesRequest;
  let overall;

  function updateScrollEdge() {
    scroll.classList.toggle('more-below', scroll.scrollHeight - scroll.clientHeight > scroll.scrollTop + 1);
  }
  const observer = new ResizeObserver(updateScrollEdge);
  observer.observe(scroll);
  observer.observe(list);
  scroll.onscroll = updateScrollEdge;

  async function stats() {
    statsRequest?.abort();
    statsRequest = new AbortController();
    const {signal} = statsRequest;
    for (const tab of periods) tab.setAttribute('aria-pressed', String(tab.dataset.period === period));
    for (const field of pane.querySelectorAll('dd')) field.textContent = '—';
    const note = el('#stats-note');
    const lifetime = period === 'since' || period === 'overall';
    el('#finished-label').textContent = lifetime ? '历史读完' : '期间读完';
    note.textContent = '正在查看阅读记录…';
    try {
      const data = await (period === 'overall' && overall ? overall : load(period, signal));
      if (signal.aborted) return;
      el('#read-duration').textContent = duration(data.seconds);
      el('#read-days').textContent = data.days == null ? '—' : data.days + ' 天';
      note.textContent = period === 'since'
        ? data.start.replaceAll('-', '.') + ' 起  ·  今天 ' + duration(data.today) + '  ·  每天满 1 分钟计 1 天'
        : '按微信读书账号统计，读完本数不含有声专辑。';
      if (period === 'overall') overall = data;
      if (period === 'since' && !overall) {
        try {
          const history = await load('overall', signal);
          if (signal.aborted) return;
          overall = history;
        } catch {
          if (!signal.aborted) note.textContent += ' · 历史读完本数暂不可用';
          return;
        }
      }
      const finished = lifetime ? overall.finished : data.finished;
      el('#read-finished').textContent = finished == null ? '—' : finished + ' 本';
    } catch (error) {
      if (!signal.aborted) note.textContent = messages[error.message] || messages.unavailable;
    }
  }

  function showEntries(reset = false) {
    if (reset) {
      list.replaceChildren();
      scroll.scrollTop = 0;
      shown = 0;
    }
    const visible = onlyThoughts ? entries.filter(item => item.thoughts.length) : entries;
    const next = visible.slice(shown, shown + 4);
    list.append(...next.map(noteEntry));
    shown += next.length;
    button('only').hidden = !entries.some(e => e.thoughts.length) || entries.every(e => e.thoughts.length);
    button('only').setAttribute('aria-pressed', String(onlyThoughts));
    button('only').textContent = onlyThoughts ? '查看全部' : '只看感悟';
    button('more').hidden = shown >= visible.length;
    button('more').textContent = '展开更多 · 还剩 ' + (visible.length - shown) + ' 条 ↓';
  }

  async function selectBook(book, jump = false) {
    notesRequest?.abort();
    notesRequest = new AbortController();
    const {signal} = notesRequest;
    selected = book;
    const open = el('#book-open');
    const info = el('#notes-status');
    for (const [i, tile] of [...grid.children].entries()) {
      tile.setAttribute('aria-pressed', String(filtered[page * pageSize + i] === book));
    }
    el('#book-title').textContent = book?.title || '这一页还是空的';
    el('#book-byline').textContent = book
      ? [book.author, book.finished ? '已读完' : book.lastRead && '上次阅读 ' + book.lastRead].filter(Boolean).join(' · ')
      : '';
    open.hidden = !book;
    open.href = book?.reader || book?.detail || home;
    open.textContent = book?.reader ? '打开阅读 ↗' : book?.detail ? '查看详情 ↗' : '去微信读书 ↗';
    el('#book-count').textContent = book && notesAvailable
      ? book.marks + ' 处划线 · ' + book.thoughts + ' 条想法与书摘' : '';
    onlyThoughts = false;
    entries = [];
    showEntries(true);
    if (jump && matchMedia('(max-width: 860px)').matches) {
      notebook.focus({preventScroll: true});
      notebook.scrollIntoView({block: 'start'});
    }
    const empty = '这本书还没有划线或想法。';
    if (!book || !book.ref || (notesAvailable && !book.marks && !book.thoughts)) {
      info.textContent = book ? empty : '换一个分类看看。';
      return;
    }
    info.textContent = '正在翻阅这本书的笔记…';
    try {
      const data = await load('notes/' + book.ref, signal);
      if (signal.aborted) return;
      entries = data.entries;
      info.textContent = entries.length ? '' : '微信读书暂无可展示的笔记正文。';
      showEntries(true);
    } catch (error) {
      if (!signal.aborted) info.textContent = messages[error.message] || messages.unavailable;
    }
  }

  function showPage() {
    const lastPage = Math.ceil(filtered.length / pageSize);
    const batch = filtered.slice(page * pageSize, (page + 1) * pageSize);
    grid.replaceChildren();
    const showDetails = batch.length <= 3;
    grid.classList.toggle('book-rows', showDetails);
    for (const book of batch) {
      const tile = bookTile(book, showDetails);
      tile.onclick = () => selectBook(book, true);
      grid.append(tile);
    }
    el('#no-books').hidden = batch.length > 0;
    el('.book-pager').hidden = lastPage < 2;
    button('prev').disabled = page === 0;
    button('next').disabled = page + 1 >= lastPage;
    el('#page-number').textContent = (page + 1) + ' / ' + lastPage;
    selectBook(batch.includes(selected) ? selected : batch[0]);
  }

  function filterBooks(name) {
    filter = name;
    for (const tab of filters) {
      const field = tab.dataset.filter;
      const matches = field === 'all' ? books : books.filter(b => b[field]);
      tab.setAttribute('aria-pressed', String(field === name));
      tab.hidden = !notesAvailable && ['marks', 'thoughts'].includes(field);
      if (!tab.dataset.label) tab.dataset.label = tab.textContent;
      tab.textContent = tab.dataset.label + ' ' + matches.length;
      if (field === name) filtered = matches;
    }
    page = 0;
    showPage();
  }

  async function sync() {
    shelfRequest?.abort();
    statsRequest?.abort();
    notesRequest?.abort();
    shelfRequest = new AbortController();
    const {signal} = shelfRequest;
    button('sync').disabled = true;
    const previousRef = selected?.ref;
    selected = null;
    overall = null;
    filtered = [];
    books = [];
    entries = [];
    grid.replaceChildren();
    el('#note-list').replaceChildren();
    el('#reading-intro').hidden = false;
    el('#intro-label').textContent = '正在取回书架和笔记…';
    for (const item of [button('connect'), button('manage'), el('#key-link'), el('#reading-stats'), el('.library')]) item.hidden = true;
    status.textContent = '';
    try {
      const data = await load('shelf', signal);
      if (signal.aborted) return;
      books = data.books;
      notesAvailable = data.notesAvailable;
      if (!notesAvailable && filter !== 'finished') filter = 'all';
      const total = field => books.reduce((n, book) => n + book[field], 0);
      el('#note-count').textContent = notesAvailable
        ? '全架 ' + total('marks') + ' 处划线 · ' + total('thoughts') + ' 条想法与书摘' : '笔记统计暂不可用';
      selected = books.find(b => b.ref === previousRef) ||
        books.find(b => b.thoughts && b.marks) || books.find(b => b.thoughts) || books.find(b => b.marks);
      // Put the book open on the desk first. The rest keep their last-read order.
      if (selected) books = [selected, ...books.filter(b => b !== selected)];
      status.textContent = '仅展示书架上的非私密图书及其个人笔记。' + (data.upgrade ? ' 微信读书接口有新版本。' : '');
      el('#reading-intro').hidden = true;
      button('manage').hidden = false;
      el('#reading-stats').hidden = false;
      el('.library').hidden = false;
      filterBooks(filter);
      stats();
    } catch (error) {
      if (signal.aborted) return;
      el('#intro-label').textContent = messages[error.message] || messages.unavailable;
      status.textContent = '阅读记录只在本机加载，不写入网页存档。';
      button('connect').hidden = error.message === 'static';
      el('#key-link').hidden = false;
    } finally {
      if (!signal.aborted) button('sync').disabled = false;
    }
  }

  async function connect() {
    const {signal} = shelfRequest;
    for (const name of ['manage', 'connect', 'sync']) button(name).disabled = true;
    status.textContent = '请在 Windows 弹窗中操作，关闭窗口后将重新同步。';
    try {
      await load('connect', signal);
      if (!signal.aborted) await sync();
    } catch (error) {
      if (!signal.aborted) status.textContent = messages[error.message] || messages.setup;
    } finally {
      for (const name of ['manage', 'connect', 'sync']) button(name).disabled = false;
    }
  }

  button('connect').onclick = button('manage').onclick = connect;
  button('sync').onclick = sync;
  button('next').onclick = () => { page++; showPage(); };
  button('prev').onclick = () => { page--; showPage(); };
  button('only').onclick = () => { onlyThoughts = !onlyThoughts; showEntries(true); };
  button('more').onclick = () => showEntries();
  button('back').onclick = () => {
    el('.bookcase').scrollIntoView({block: 'start'});
    el('.bookcase [aria-pressed="true"]').focus({preventScroll: true});
  };
  for (const tab of periods) tab.onclick = () => { period = tab.dataset.period; stats(); };
  for (const tab of filters) tab.onclick = () => filterBooks(tab.dataset.filter);
  sync();
  return () => {
    observer.disconnect();
    shelfRequest?.abort();
    statsRequest?.abort();
    notesRequest?.abort();
  };
}
