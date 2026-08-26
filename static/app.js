const API = '/api';

const state = {
  selectedDate: todayDate(),
  entry: null,
  entries: [],
  loading: false,
  showSummary: false,
};

const $ = (id) => document.getElementById(id);

function todayDate() {
  return new Date().toLocaleDateString('sv-SE');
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

function hasSummary(entry) {
  return !!(entry?.summary || entry?.nextActions?.length);
}

async function fetchJson(url, options) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || data.error || '요청에 실패했습니다.');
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

function setLoading(loading) {
  state.loading = loading;
  $('start-btn').disabled = loading || !$('journal').value.trim();
  $('chat-input').disabled = loading;
  $('summarize-btn').disabled = loading;
  $('chat-form').querySelector('button').disabled = loading;
}

async function loadEntries() {
  state.entries = await fetchJson(`${API}/entries`);
  renderEntryList();
}

async function loadEntry(date) {
  try {
    state.entry = await fetchJson(`${API}/entries/${date}`);
  } catch {
    state.entry = null;
  }
  render();
}

function renderEntryList() {
  const list = $('entry-list');
  if (state.entries.length === 0) {
    list.innerHTML = '<li style="color:var(--text-muted);font-size:0.85rem">아직 작성한 일기가 없습니다.</li>';
    return;
  }
  list.innerHTML = state.entries.map((e) => `
    <li>
      <button class="entry-item ${e.date === state.selectedDate ? 'active' : ''}" data-date="${e.date}">
        <span class="entry-date">${formatDate(e.date)}</span>
        <span class="entry-preview">${escapeHtml(e.summary || e.rawText)}</span>
      </button>
    </li>
  `).join('');

  list.querySelectorAll('.entry-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedDate = btn.dataset.date;
      state.showSummary = false;
      setError(null);
      loadEntry(state.selectedDate);
      loadEntries();
    });
  });
}

function renderMessages(conversation) {
  const container = $('chat-messages');
  if (!conversation?.length) {
    container.innerHTML = '<p class="chat-empty">일기를 작성하고 "대화 시작"을 누르면<br>에이전트가 질문을 던집니다.</p>';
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
    html += `<div class="summary-card"><h3>다음 행동</h3><ul>${entry.nextActions.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul></div>`;
  }
  container.innerHTML = html;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function render() {
  const isToday = state.selectedDate === todayDate();
  const entry = state.entry;
  const started = !!(entry?.conversation?.length);

  $('page-title').textContent = isToday ? '오늘 일기' : '일기 보기';
  $('display-date').textContent = formatDate(state.selectedDate);

  // Journal input (today, not started)
  $('journal-section').classList.toggle('hidden', !isToday || started);
  if (entry?.rawText && isToday && !started) {
    $('journal').value = entry.rawText;
  } else if (!started && isToday) {
    // keep current textarea value
  }

  // Past entry raw text
  $('past-raw-section').classList.toggle('hidden', isToday || !entry);
  if (!isToday && entry) {
    $('past-raw').value = entry.rawText;
  }

  // Chat section
  const showChat = (isToday && started) || (!isToday && entry?.conversation?.length);
  $('chat-section').classList.toggle('hidden', !showChat);
  if (showChat) {
    renderMessages(entry.conversation);
    const canChat = isToday && started && !hasSummary(entry);
    $('chat-form').classList.toggle('hidden', !canChat);
  }

  // Summary section
  const showSummarySection = (isToday && started) || (!isToday && hasSummary(entry));
  $('summary-section').classList.toggle('hidden', !showSummarySection);

  if (isToday && started) {
    $('summarize-btn').classList.toggle('hidden', hasSummary(entry));
    $('summary-cards').classList.toggle('hidden', !state.showSummary && !hasSummary(entry));
    if (state.showSummary || hasSummary(entry)) {
      renderSummaryCards(entry);
    } else {
      $('summary-cards').innerHTML = '';
    }
  } else if (!isToday && entry && hasSummary(entry)) {
    $('summarize-btn').classList.add('hidden');
    renderSummaryCards(entry);
  }

  renderEntryList();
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
    await loadEntries();
    render();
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
    if (data.summarized) state.showSummary = true;
    await loadEntries();
    render();
  } catch (e) {
    setError(e.message);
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
    state.showSummary = true;
    await loadEntries();
    render();
  } catch (e) {
    setError(e.message);
  } finally {
    setLoading(false);
  }
}

// Event listeners
$('start-btn').addEventListener('click', handleStart);
$('journal').addEventListener('input', () => {
  $('start-btn').disabled = state.loading || !$('journal').value.trim();
});
$('chat-form').addEventListener('submit', handleChat);
$('summarize-btn').addEventListener('click', handleSummarize);

// Init
loadEntries().then(() => loadEntry(state.selectedDate));
