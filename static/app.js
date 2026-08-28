const API = '/api';

const state = {
  view: 'home', // home | entry
  selectedDate: todayDate(),
  entry: null,
  entries: [],
  loading: false,
  appendMode: false,
};

const $ = (id) => document.getElementById(id);

function todayDate() {
  return new Date().toLocaleDateString('sv-SE');
}

function yesterdayDate() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toLocaleDateString('sv-SE');
}

function formatDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  });
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return '좋은 아침이에요';
  if (h < 18) return '좋은 오후예요';
  return '좋은 저녁이에요';
}

function hasSummary(entry) {
  return !!(entry?.summary || entry?.nextActions?.length);
}

function entryStatus(entry) {
  if (!entry) return 'empty';
  if (hasSummary(entry)) return 'done';
  if (entry.conversation?.length) return 'chatting';
  if (entry.rawText) return 'draft';
  return 'empty';
}

function statusLabel(status) {
  return {
    empty: '미작성',
    draft: '작성 중',
    chatting: '대화 중',
    done: '정리 완료',
  }[status] || '미작성';
}

async function fetchJson(url, options) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data.detail;
    const msg = typeof detail === 'string'
      ? detail
      : (Array.isArray(detail) ? detail.map((d) => d.msg).join(', ') : null);
    throw new Error(msg || data.error || '요청에 실패했습니다.');
  }
  return data;
}

function setError(msg) {
  const el = $('error-banner');
  if (msg) {
    el.textContent = msg;
    el.classList.remove('hidden');
  } else {
    el.classList.add('hidden');
  }
}

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 2200);
}

function setLoading(loading) {
  state.loading = loading;
  const busy = loading;
  ['start-btn', 'append-btn', 'summarize-btn', 'copy-btn', 'share-btn'].forEach((id) => {
    const el = $(id);
    if (el) el.disabled = busy;
  });
  const chatInput = $('chat-input');
  if (chatInput) chatInput.disabled = busy;
  const chatSubmit = $('chat-form')?.querySelector('button');
  if (chatSubmit) chatSubmit.disabled = busy;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text ?? '';
  return div.innerHTML;
}

function buildExportText(entry) {
  if (!entry) return '';
  const lines = [`📅 ${formatDate(entry.date)}`, ''];
  lines.push('## 일기 원문', entry.rawText || '(없음)', '');
  if (entry.summary) {
    lines.push('## 오늘의 정리', entry.summary, '');
  }
  if (entry.nextActions?.length) {
    lines.push('## 다음 행동');
    entry.nextActions.forEach((a) => lines.push(`- ${a}`));
    lines.push('');
  }
  return lines.join('\n').trim();
}

async function loadEntries() {
  state.entries = await fetchJson(`${API}/entries`);
}

async function loadEntry(date) {
  try {
    state.entry = await fetchJson(`${API}/entries/${date}`);
  } catch {
    state.entry = null;
  }
}

function showView(view) {
  state.view = view;
  $('view-home').classList.toggle('hidden', view !== 'home');
  $('view-entry').classList.toggle('hidden', view !== 'entry');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderYesterdayRecall(yesterdayEntry) {
  const section = $('yesterday-recall');
  if (!yesterdayEntry) {
    section.classList.add('hidden');
    return;
  }

  section.classList.remove('hidden');
  const status = entryStatus(yesterdayEntry);

  $('yesterday-date-label').textContent = formatDate(yesterdayEntry.date);
  const statusEl = $('yesterday-status');
  statusEl.textContent = statusLabel(status);
  statusEl.dataset.status = status;

  const rawEl = $('yesterday-raw');
  if (yesterdayEntry.rawText) {
    rawEl.textContent = yesterdayEntry.rawText;
    rawEl.classList.remove('empty');
  } else {
    rawEl.textContent = '일기 원문이 없어요.';
    rawEl.classList.add('empty');
  }

  const summaryBlock = $('yesterday-summary-block');
  const summaryEl = $('yesterday-summary');
  summaryEl.classList.remove('muted');
  if (yesterdayEntry.summary) {
    summaryBlock.classList.remove('hidden');
    summaryEl.textContent = yesterdayEntry.summary;
  } else if (yesterdayEntry.conversation?.length) {
    summaryBlock.classList.remove('hidden');
    summaryEl.textContent = '대화는 있지만 아직 정리되지 않았어요. 전체 보기에서 이어서 정리할 수 있어요.';
    summaryEl.classList.add('muted');
  } else {
    summaryBlock.classList.add('hidden');
    summaryEl.textContent = '';
  }

  const actionsBlock = $('yesterday-actions-block');
  const actionsEl = $('yesterday-actions');
  if (yesterdayEntry.nextActions?.length) {
    actionsBlock.classList.remove('hidden');
    actionsEl.innerHTML = yesterdayEntry.nextActions
      .map((a) => `<li>${escapeHtml(a)}</li>`)
      .join('');
  } else {
    actionsBlock.classList.add('hidden');
    actionsEl.innerHTML = '';
  }

  $('yesterday-open-btn').onclick = () => openEntry(yesterdayEntry.date);
}

function renderHome() {
  const today = todayDate();
  const yesterday = yesterdayDate();
  const todayEntry = state.entries.find((e) => e.date === today) || null;
  const yesterdayEntry = state.entries.find((e) => e.date === yesterday) || null;
  const status = entryStatus(todayEntry);

  $('home-greeting').textContent = greeting();
  $('home-today-date').textContent = formatDate(today);
  $('topbar-date').textContent = formatDate(today);

  const pill = $('today-status');
  pill.textContent = statusLabel(status);
  pill.dataset.status = status;

  const preview = $('today-preview');
  if (!todayEntry) {
    preview.textContent = '아직 오늘의 일기가 없어요. 짧게라도 적어볼까요?';
  } else if (todayEntry.summary) {
    preview.textContent = todayEntry.summary;
  } else {
    preview.textContent = todayEntry.rawText;
  }

  const btn = $('home-primary-btn');
  if (status === 'empty') {
    btn.textContent = '오늘 일기 쓰기';
  } else if (status === 'done') {
    btn.textContent = '오늘 일기 보기';
  } else {
    btn.textContent = '이어서 쓰기';
  }

  renderYesterdayRecall(yesterdayEntry);

  const list = $('home-entry-list');
  const past = state.entries.filter((e) => e.date !== today && e.date !== yesterday);
  if (past.length === 0 && !todayEntry) {
    list.innerHTML = '<li class="empty-hint">작성한 일기가 아직 없습니다.</li>';
  } else {
    const items = state.entries.slice(0, 30);
    list.innerHTML = items.map((e) => {
      const st = entryStatus(e);
      return `
        <li>
          <button type="button" class="home-entry-item" data-date="${e.date}">
            <div class="home-entry-top">
              <span class="home-entry-date">${formatDate(e.date)}</span>
              <span class="status-pill sm" data-status="${st}">${statusLabel(st)}</span>
            </div>
            <p class="home-entry-preview">${escapeHtml(e.summary || e.rawText)}</p>
          </button>
        </li>`;
    }).join('');
    list.querySelectorAll('.home-entry-item').forEach((btnEl) => {
      btnEl.addEventListener('click', () => openEntry(btnEl.dataset.date));
    });
  }
}

function renderMessages(conversation) {
  const container = $('chat-messages');
  if (!conversation?.length) {
    container.innerHTML = '<p class="chat-empty">대화가 시작되면 여기에 표시됩니다.</p>';
    return;
  }
  container.innerHTML = conversation.map((m) => `
    <div class="message ${m.role}">
      <div class="role">${m.role === 'agent' ? '에이전트' : '나'}</div>
      ${escapeHtml(m.content)}
    </div>
  `).join('');
  container.scrollTop = container.scrollHeight;
}

function renderSummaryCards(entry) {
  const container = $('summary-cards');
  if (!hasSummary(entry)) {
    container.innerHTML = '';
    return;
  }
  let html = '';
  if (entry.summary) {
    html += `<div class="summary-card"><h3>오늘의 정리</h3><p>${escapeHtml(entry.summary)}</p></div>`;
  }
  if (entry.nextActions?.length) {
    html += `<div class="summary-card"><h3>다음 행동</h3><ul>${
      entry.nextActions.map((a) => `<li>${escapeHtml(a)}</li>`).join('')
    }</ul></div>`;
  }
  container.innerHTML = html;
}

function renderEntry() {
  const isToday = state.selectedDate === todayDate();
  const entry = state.entry;
  const started = !!(entry?.conversation?.length);
  const done = hasSummary(entry);

  $('entry-date-label').textContent = formatDate(state.selectedDate);
  $('topbar-date').textContent = formatDate(state.selectedDate);

  // Raw display
  const rawDisplay = $('raw-display');
  if (entry?.rawText) {
    rawDisplay.textContent = entry.rawText;
    rawDisplay.classList.remove('hidden');
  } else {
    rawDisplay.textContent = '';
    rawDisplay.classList.add('hidden');
  }

  // Write / append box
  const writeBox = $('write-box');
  const startBtn = $('start-btn');
  const appendBtn = $('append-btn');
  const toggleAppend = $('toggle-append');
  const journalLabel = $('journal-label');

  const showNewWrite = isToday && !entry?.rawText;
  const showAppendPanel = isToday && !!entry?.rawText && state.appendMode;

  writeBox.classList.toggle('hidden', !(showNewWrite || showAppendPanel));
  startBtn.classList.toggle('hidden', !showNewWrite);
  appendBtn.classList.toggle('hidden', !showAppendPanel);
  toggleAppend.classList.toggle('hidden', !(isToday && entry?.rawText && !state.appendMode));

  if (showNewWrite) {
    journalLabel.textContent = '오늘 있었던 일, 생각';
    $('journal').placeholder = '자유롭게 적어보세요...';
  } else if (showAppendPanel) {
    journalLabel.textContent = '추가로 남길 내용';
    $('journal').placeholder = '더 쓰고 싶은 생각을 이어서 적어보세요...';
  }

  // Chat
  const showChat = started || (!isToday && entry?.conversation?.length);
  $('chat-section').classList.toggle('hidden', !showChat);
  if (showChat && entry) {
    renderMessages(entry.conversation);
    const canChat = isToday && started && !done;
    $('chat-form').classList.toggle('hidden', !canChat);
  }

  // Summary
  const showSummarySection = (isToday && started) || (!isToday && done) || (isToday && done);
  $('summary-section').classList.toggle('hidden', !showSummarySection);
  if (isToday && started && !done) {
    $('summarize-btn').classList.remove('hidden');
  } else {
    $('summarize-btn').classList.add('hidden');
  }
  if (done && entry) {
    renderSummaryCards(entry);
  } else if (!done) {
    $('summary-cards').innerHTML = '';
  }

  // Export: when there is raw text (and ideally summary)
  const canExport = !!(entry?.rawText);
  $('export-section').classList.toggle('hidden', !canExport);
  $('share-btn').classList.toggle('hidden', !navigator.share);
}

async function openEntry(date) {
  state.selectedDate = date;
  state.appendMode = false;
  setError(null);
  $('journal').value = '';
  await loadEntry(date);
  showView('entry');
  renderEntry();
}

async function openToday() {
  await openEntry(todayDate());
}

async function refreshAll() {
  await loadEntries();
  if (state.view === 'home') {
    renderHome();
  } else {
    await loadEntry(state.selectedDate);
    renderEntry();
  }
}

async function handleStart() {
  const rawText = $('journal').value.trim();
  if (!rawText) return;
  setLoading(true);
  setError(null);
  try {
    const data = await fetchJson(`${API}/entries/start`, {
      method: 'POST',
      body: JSON.stringify({ date: state.selectedDate, rawText }),
    });
    state.entry = data.entry;
    $('journal').value = '';
    state.appendMode = false;
    await loadEntries();
    renderEntry();
  } catch (e) {
    setError(e.message);
  } finally {
    setLoading(false);
  }
}

async function handleAppend() {
  const text = $('journal').value.trim();
  if (!text) return;
  setLoading(true);
  setError(null);
  try {
    state.entry = await fetchJson(`${API}/entries/append`, {
      method: 'POST',
      body: JSON.stringify({ date: state.selectedDate, text }),
    });
    $('journal').value = '';
    state.appendMode = false;
    await loadEntries();
    renderEntry();
    showToast('원문에 추가했어요');
  } catch (e) {
    setError(e.message);
  } finally {
    setLoading(false);
  }
}

async function handleChat(e) {
  e.preventDefault();
  const message = $('chat-input').value.trim();
  if (!message || state.loading) return;
  $('chat-input').value = '';
  setLoading(true);
  setError(null);
  try {
    const data = await fetchJson(`${API}/entries/chat`, {
      method: 'POST',
      body: JSON.stringify({ date: state.selectedDate, message }),
    });
    state.entry = data.entry;
    await loadEntries();
    renderEntry();
  } catch (err) {
    setError(err.message);
  } finally {
    setLoading(false);
  }
}

async function handleSummarize() {
  setLoading(true);
  setError(null);
  try {
    state.entry = await fetchJson(`${API}/entries/summarize`, {
      method: 'POST',
      body: JSON.stringify({ date: state.selectedDate }),
    });
    await loadEntries();
    renderEntry();
  } catch (e) {
    setError(e.message);
  } finally {
    setLoading(false);
  }
}

async function handleCopy() {
  const text = buildExportText(state.entry);
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    showToast('복사했어요. 메모에 붙여넣기 하세요');
  } catch {
    setError('복사에 실패했습니다. 길게 눌러 직접 복사해 주세요.');
  }
}

async function handleShare() {
  const text = buildExportText(state.entry);
  if (!text) return;
  const title = `일기 · ${formatDate(state.entry.date)}`;
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
    } catch (e) {
      if (e.name !== 'AbortError') setError('공유를 취소했거나 사용할 수 없습니다.');
    }
  } else {
    await handleCopy();
  }
}

// Events
$('nav-home').addEventListener('click', async () => {
  state.view = 'home';
  setError(null);
  await loadEntries();
  showView('home');
  renderHome();
});

$('back-home').addEventListener('click', () => $('nav-home').click());

$('home-primary-btn').addEventListener('click', () => openToday());

$('start-btn').addEventListener('click', handleStart);
$('append-btn').addEventListener('click', handleAppend);
$('toggle-append').addEventListener('click', () => {
  state.appendMode = true;
  renderEntry();
  $('journal').focus();
});

$('journal').addEventListener('input', () => {
  const empty = !$('journal').value.trim();
  $('start-btn').disabled = state.loading || empty;
  $('append-btn').disabled = state.loading || empty;
});

$('chat-form').addEventListener('submit', handleChat);
$('summarize-btn').addEventListener('click', handleSummarize);
$('copy-btn').addEventListener('click', handleCopy);
$('share-btn').addEventListener('click', handleShare);

// Init
(async () => {
  try {
    await loadEntries();
    showView('home');
    renderHome();
  } catch (e) {
    setError(e.message);
  }
})();
