/**
 * kinokoholic.com Chat — Vanilla JS client
 *
 * Streams responses from /api/chat (Cloudflare Worker → Claude Sonnet).
 * Persists conversation in localStorage.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'kinokoholic-chat-history';
  const API_ENDPOINT = '/api/chat';
  const MAX_HISTORY_MESSAGES = 50;
  const MAX_INPUT_CHARS = 4000;
  const STREAM_TIMEOUT_MS = 60000;

  if (typeof module === 'object' && module.exports) {
    module.exports = { sanitizeMessages, requestBody, readReply };
    return;
  }

  const ja = document.documentElement.lang === 'ja';
  const t = (en, jp) => ja ? jp : en;

  // ── State ───────────────────────────────────────────────────────────
  let messages = []; // { role: 'user'|'assistant', content: string }
  let isStreaming = false;

  // ── DOM refs ────────────────────────────────────────────────────────
  const container = document.getElementById('chat-app');
  if (!container) return;

  let messagesEl, inputEl, sendBtn, clearBtn;

  // ── Init ────────────────────────────────────────────────────────────
  function init() {
    // Load history
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) messages = sanitizeMessages(JSON.parse(saved));
    } catch {
      messages = [];
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    }

    // Build DOM
    container.innerHTML = `
      <div class="chat-wrapper">
        <div class="chat-header">
          <h1>${t("Ask about David's work", 'Davidの仕事について質問する')}</h1>
          <button class="chat-clear-btn" aria-label="${t('Clear chat history', '会話履歴を消去')}">${t('Start over', '最初から')}</button>
        </div>
        <div class="chat-messages" role="log" aria-live="polite" aria-label="${t('Chat messages', '会話履歴')}"></div>
        <div class="chat-input-area">
          <p class="chat-privacy">${t(
            'This browser saves your chat history. Sending a message shares recent conversation with Anthropic. Use Start over to clear local history.',
            '会話履歴はこのブラウザに保存されます。送信時に最近の会話がAnthropicに送られます。「最初から」でブラウザの履歴を消去できます。'
          )}</p>
          <div class="chat-input-row">
            <textarea class="chat-input"
              rows="1"
              maxlength="${MAX_INPUT_CHARS}"
              placeholder="${t("Ask about David's work, projects or experience.", 'Davidの仕事やプロジェクト、経験について質問してください。')}"
              aria-label="${t('Type your message', 'メッセージを入力')}"></textarea>
            <button class="chat-send-btn" aria-label="${t('Send message', '送信')}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="22" y1="2" x2="11" y2="13"></line>
                <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
              </svg>
            </button>
          </div>
        </div>
      </div>
    `;

    messagesEl = container.querySelector('.chat-messages');
    inputEl = container.querySelector('.chat-input');
    sendBtn = container.querySelector('.chat-send-btn');
    clearBtn = container.querySelector('.chat-clear-btn');

    // Event listeners
    sendBtn.addEventListener('click', handleSend);
    inputEl.addEventListener('keydown', handleKeydown);
    inputEl.addEventListener('input', autoResize);
    clearBtn.addEventListener('click', handleClear);

    // Render existing messages
    renderAll();
  }

  // ── Starter questions ────────────────────────────────────────────────
  const STARTER_GROUPS = ja ? [
    { label: '採用担当者の方', questions: [
      'Davidは現在どのような仕事を希望していますか？',
      '課題の発見から本番運用まで担当した代表的なプロジェクトは何ですか？',
      'プロジェクト管理の経験をAI開発にどう生かしていますか？',
    ] },
    { label: '協業をお考えの方', questions: [
      'どのような仕事を依頼できますか？',
      'RAGやAIエージェントを使うプロジェクトをどう進めますか？',
      'AIを使った試作品の開発にはどのくらいの期間が必要ですか？',
    ] },
    { label: 'スタートアップ創業者の方', questions: [
      '「-MON」シリーズの各プロダクトと目標を教えてください。',
      'JTESを最初から作り直すなら何を変えますか？',
      '公開するか、改善を続けるかをどう判断しますか？',
    ] },
  ] : [
    {
      label: 'Recruiter',
      questions: [
        "What's David's current availability and the type of roles he's open to?",
        "What's his strongest end-to-end project — from problem to production?",
        "How does his PM background change the way he builds AI systems?",
      ],
    },
    {
      label: 'Business partner',
      questions: [
        "What kind of engagements does David take on?",
        "How would he scope and approach a RAG or agentic workflow project?",
        "What's a realistic timeline and process for an AI-powered product MVP?",
      ],
    },
    {
      label: 'Startup founder',
      questions: [
        "Can you walk me through the -mon product family and what it's building toward?",
        "What would David build differently if he were starting the JTES project over?",
        "How does he decide when to ship vs. keep iterating?",
      ],
    },
  ];

  function renderStarterQuestions() {
    const wrap = document.createElement('div');
    wrap.className = 'chat-starters';
    wrap.innerHTML = `<p class="chat-starters__intro">${t("Ask about David's work, or pick a question below.", '質問を入力するか、以下から選んでください。')}</p>`;

    STARTER_GROUPS.forEach(group => {
      const section = document.createElement('div');
      section.className = 'chat-starters__group';
      section.innerHTML = `<span class="chat-starters__label">${escapeHtml(group.label)}</span>`;

      group.questions.forEach(q => {
        const btn = document.createElement('button');
        btn.className = 'chat-starter-btn';
        btn.textContent = q;
        btn.addEventListener('click', () => {
          inputEl.value = q;
          autoResize();
          handleSend();
        });
        section.appendChild(btn);
      });

      wrap.appendChild(section);
    });

    messagesEl.appendChild(wrap);
  }

  // ── Render ──────────────────────────────────────────────────────────
  function renderAll() {
    messagesEl.innerHTML = '';
    if (messages.length === 0) {
      renderStarterQuestions();
      return;
    }
    messages.forEach(msg => appendMessage(msg.role, msg.content));
    scrollToBottom();
  }

  function appendMessage(role, content) {
    const empty = messagesEl.querySelector('.chat-empty, .chat-starters');
    if (empty) empty.remove();

    const row = document.createElement('div');
    row.className = `chat-msg chat-msg--${role}`;

    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble';
    bubble.innerHTML = renderMarkdown(content);

    row.appendChild(bubble);
    messagesEl.appendChild(row);
    scrollToBottom();
    return bubble;
  }

  function showTypingIndicator() {
    const row = document.createElement('div');
    row.className = 'chat-msg chat-msg--assistant';
    row.id = 'chat-typing-row';
    row.innerHTML = '<div class="chat-typing"><span></span><span></span><span></span></div>';
    messagesEl.appendChild(row);
    scrollToBottom();
  }

  function removeTypingIndicator() {
    const el = document.getElementById('chat-typing-row');
    if (el) el.remove();
  }

  function showError(text) {
    const err = document.createElement('div');
    err.className = 'chat-error';
    err.setAttribute('role', 'alert');
    err.innerHTML = `${escapeHtml(text)} <button class="chat-error-retry">${t('Retry', '再試行')}</button>`;
    err.querySelector('.chat-error-retry').addEventListener('click', retryLastMessage);
    messagesEl.appendChild(err);
    scrollToBottom();
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    });
  }

  // ── Send logic ──────────────────────────────────────────────────────
  async function handleSend() {
    const text = inputEl.value.trim();
    if (!text || isStreaming) return;
    messages = sanitizeMessages([...messages, { role: 'user', content: text }]);
    inputEl.value = '';
    autoResize();
    appendMessage('user', text);
    save();
    await respond();
  }

  function retryLastMessage() {
    if (!isStreaming && messages.at(-1)?.role === 'user') respond();
  }

  async function respond() {
    isStreaming = sendBtn.disabled = clearBtn.disabled = true;
    messagesEl.querySelector('.chat-error')?.remove();
    showTypingIndicator();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), STREAM_TIMEOUT_MS);
    let bubble;
    let error = t('The answer was interrupted. Please try again.', '回答を受信できませんでした。もう一度お試しください。');
    try {
      const response = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: requestBody(messages),
        signal: controller.signal,
      });
      if (response.status === 429) {
        error = t('Chat limit reached. Please try later.', '利用上限に達しました。時間をおいてお試しください。');
      }
      if (!response.ok || !response.body) throw new Error('Chat unavailable');
      let answer = '';
      await readReply(response.body, token => {
        if (!bubble) {
          removeTypingIndicator();
          bubble = appendMessage('assistant', '');
        }
        answer += token;
        bubble.innerHTML = renderMarkdown(answer);
        scrollToBottom();
      });
      messages.push({ role: 'assistant', content: answer });
      save();
    } catch {
      bubble?.parentElement.remove();
      showError(controller.signal.aborted
        ? t('The request timed out.', '応答がタイムアウトしました。') : error);
    } finally {
      clearTimeout(timeout);
      removeTypingIndicator();
      isStreaming = sendBtn.disabled = clearBtn.disabled = false;
      inputEl.focus();
    }
  }

  // Bound the actual UTF-8 payload, including JSON escapes. Drop oldest turns
  // without deleting the visitor's saved transcript or the current question.
  function requestBody(history) {
    const recent = sanitizeMessages(history);
    const encoder = new TextEncoder();
    let body = JSON.stringify({ messages: recent });
    while (recent.length > 1 &&
           (recent[0].role !== 'user' || encoder.encode(body).length > 65536)) {
      recent.shift();
      body = JSON.stringify({ messages: recent });
    }
    return body;
  }

  async function readReply(stream, onText) {
    const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    let hasText = false;
    try {
      while (true) {
        const { value, done } = await reader.read();
        const lines = (buffer + (value || '')).split('\n');
        buffer = done ? '' : lines.pop();
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const event = JSON.parse(line.slice(5));
          if (event.error) throw new Error('Upstream error');
          if (event.done && hasText) return;
          if (event.text) {
            if (event.text.trim()) hasText = true;
            onText(event.text);
          }
        }
        if (done) throw new Error('Incomplete answer');
      }
    } finally {
      reader.cancel().catch(() => {});
    }
  }

  // ── Input handling ──────────────────────────────────────────────────
  function handleKeydown(e) {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  function autoResize() {
    inputEl.style.height = 'auto';
    inputEl.style.height = Math.min(inputEl.scrollHeight, 160) + 'px';
  }

  // ── Clear ───────────────────────────────────────────────────────────
  function handleClear() {
    if (isStreaming) return;
    messages = [];
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* Storage disabled */ }
    renderAll();
    inputEl.focus();
  }

  // ── Persistence ─────────────────────────────────────────────────────
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizeMessages(messages).slice(-MAX_HISTORY_MESSAGES)));
    } catch { /* quota exceeded, ignore */ }
  }

  function sanitizeMessages(value) {
    if (!Array.isArray(value)) return [];
    return value
      .filter(msg =>
        msg &&
        typeof msg === 'object' &&
        (msg.role === 'user' || msg.role === 'assistant') &&
        typeof msg.content === 'string' &&
        msg.content.trim().length > 0
      )
      .map(msg => ({ role: msg.role, content: msg.content.slice(0, MAX_INPUT_CHARS) }))
      .slice(-MAX_HISTORY_MESSAGES);
  }

  // ── Markdown-lite renderer ──────────────────────────────────────────
  function renderMarkdown(text) {
    if (!text) return '';
    let html = escapeHtml(text);

    // Code blocks (``` ... ```)
    html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) => {
      return `<pre><code>${code.trim()}</code></pre>`;
    });

    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Bold
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

    // Italic
    html = html.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, '<em>$1</em>');

    // Bullet lists — tag with a sentinel so wrapping picks the right list type
    html = html.replace(/^(\s*)[-*]\s+(.+)$/gm, '$1<li data-list="ul">$2</li>');
    // Numbered lists
    html = html.replace(/^\d+\.\s+(.+)$/gm, '<li data-list="ol">$1</li>');
    // Wrap consecutive <li>s of the same kind
    html = html.replace(/(?:<li data-list="ul">.*?<\/li>\n?)+/g, (block) =>
      `<ul>${block.replace(/ data-list="ul"/g, '')}</ul>`,
    );
    html = html.replace(/(?:<li data-list="ol">.*?<\/li>\n?)+/g, (block) =>
      `<ol>${block.replace(/ data-list="ol"/g, '')}</ol>`,
    );

    // Paragraphs (double newline)
    html = html.replace(/\n\n/g, '</p><p>');
    html = html.replace(/\n/g, '<br>');

    // Wrap in paragraph if not already block-level
    if (!html.startsWith('<')) {
      html = `<p>${html}</p>`;
    }

    return html;
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ── Boot ────────────────────────────────────────────────────────────
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
