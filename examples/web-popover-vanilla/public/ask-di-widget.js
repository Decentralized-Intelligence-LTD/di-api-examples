import { fetchKols, streamAskDI } from './di-ask-client.js';

const FALLBACK_KOLS = [
  { handle: 'cryptohayes', display_name: 'Arthur Hayes', avatar_url: 'https://cdn.di.xyz/kols/v1/cryptohayes.jpg', track_id: 'macro' },
  { handle: 'nicktimiraos', display_name: 'Nick Timiraos', avatar_url: 'https://cdn.di.xyz/kols/v1/nicktimiraos.jpg', track_id: 'macro' },
  { handle: 'phyrexni', display_name: 'Phyrex', avatar_url: 'https://cdn.di.xyz/kols/v1/phyrexni.jpg', track_id: 'macro' },
];

const FALLBACK_AVATAR =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="16" fill="#23293A"/><text x="16" y="20" text-anchor="middle" fill="#EAB84B" font-family="system-ui" font-size="11" font-weight="700">DI</text></svg>'
  );

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(s) {
  return escapeHtml(s).replace(/`/g, '&#96;');
}

/**
 * Mount the floating Ask DI popover widget inside any container element.
 */
export function mountAskDIWidget({
  anchor,
  endpoint = '/api/ask-di',
  kolsEndpoint = '/api/kols',
  defaultLang = 'en',
  getQuestion = () => '',
  docsUrl = 'https://docs.di.xyz',
} = {}) {
  if (!anchor) throw new Error('mountAskDIWidget requires an anchor element');

  anchor.classList.add('di-ask-anchor');
  anchor.innerHTML = `
    <button type="button" class="di-btn-trigger" data-role="trigger" aria-expanded="false">
      <span class="di-spark" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z"/>
        </svg>
      </span>
      <span>Ask DI</span>
    </button>

    <section class="di-popover" data-role="popover" role="dialog" aria-label="Ask DI Market Intelligence" hidden>
      <div class="di-popover-tail" aria-hidden="true"></div>

      <div class="di-pop-head">
        <div class="di-brand-group">
          <span class="di-mark" aria-hidden="true">DI</span>
          <div class="di-title-stack">
            <span class="di-name">DI Intelligence</span>
            <span class="di-status">
              <span class="di-status-dot" data-role="statusDot"></span>
              <span data-role="statusText">Ready</span>
            </span>
          </div>
        </div>
        <div class="di-head-controls">
          <div class="di-lang-switch" role="group" aria-label="Language">
            <button type="button" class="di-lang-btn active" data-lang="en">EN</button>
            <button type="button" class="di-lang-btn" data-lang="zh">中文</button>
          </div>
          <button type="button" class="di-icon-btn" data-role="close" title="Close" aria-label="Close">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 6L6 18M6 6l12 12"></path>
            </svg>
          </button>
        </div>
      </div>

      <div class="di-roster-bar">
        <div class="di-roster" data-role="roster"></div>
        <button type="button" class="di-shuffle-btn" data-role="shuffle" title="Shuffle KOLs" aria-label="Shuffle KOLs">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1">
            <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"></path>
            <path d="M21 3v5h-5"></path>
          </svg>
        </button>
      </div>

      <form class="di-prompt-bar" data-role="form">
        <textarea
          class="di-prompt-input"
          data-role="input"
          rows="2"
          autocomplete="off"
          aria-label="Ask DI question"
        ></textarea>
        <button type="submit" class="di-send-btn" data-role="send" title="Run deduction" aria-label="Run deduction">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <path d="M5 12h14M13 5l7 7-7 7"></path>
          </svg>
        </button>
      </form>

      <div class="di-pop-body" data-role="body" hidden>
        <div class="di-section">
          <div class="di-section-bar">
            <span class="di-section-label" data-role="roundtableLabel">KOL Roundtable</span>
            <span class="di-section-counter" data-role="turnCounter">0 / 6</span>
          </div>
          <div class="di-kol-scroll" data-role="feed"></div>
        </div>

        <div class="di-section">
          <div class="di-section-bar">
            <span class="di-section-label di-gold-label" data-role="summaryLabel">DI Verdict</span>
            <span class="di-stance-pill" data-role="stancePill" hidden></span>
          </div>
          <div class="di-summary-box">
            <div class="di-summary-pending" data-role="summaryPending" hidden>
              <span class="di-shimmer w-92"></span>
              <span class="di-shimmer w-78"></span>
              <span class="di-shimmer w-60"></span>
            </div>
            <div class="di-summary-content" data-role="summaryContent" hidden></div>
          </div>
        </div>
      </div>

      <div class="di-pop-foot">
        <a class="di-foot-link" data-role="docsLink" href="${escapeAttr(docsUrl)}" target="_blank" rel="noopener">
          Powered by api.di.xyz · API Docs ↗
        </a>
        <span class="di-foot-meta">
          <span data-role="factsAsOf"></span>
          <span data-role="latency"></span>
        </span>
      </div>
    </section>
  `;

  const q = (role) => anchor.querySelector(`[data-role="${role}"]`);
  const triggerBtn = q('trigger');
  const popover = q('popover');
  const closeBtn = q('close');
  const shuffleBtn = q('shuffle');
  const form = q('form');
  const input = q('input');
  const sendBtn = q('send');
  const statusDot = q('statusDot');
  const statusText = q('statusText');
  const rosterEl = q('roster');
  const bodyEl = q('body');
  const feedEl = q('feed');
  const turnCounter = q('turnCounter');
  const stancePill = q('stancePill');
  const summaryPending = q('summaryPending');
  const summaryContent = q('summaryContent');
  const roundtableLabel = q('roundtableLabel');
  const summaryLabel = q('summaryLabel');
  const docsLink = q('docsLink');
  const factsAsOf = q('factsAsOf');
  const latencyEl = q('latency');
  const langBtns = [...anchor.querySelectorAll('.di-lang-btn')];

  let lang = defaultLang === 'zh' ? 'zh' : 'en';
  let activeController = null;
  let completedTurns = 0;
  let speakingHandles = new Set();
  let hasLiveRun = false;
  let userEdited = false;
  let allKols = [];
  let selectedKols = [...FALLBACK_KOLS];
  let rosterMap = new Map(selectedKols.map((k) => [k.handle, k]));
  let catalogLoaded = false;

  function setStatus(mode, text) {
    statusDot.className = 'di-status-dot' + (mode ? ` ${mode}` : '');
    statusText.textContent = text;
  }

  function syncLocale() {
    const zh = lang === 'zh';
    langBtns.forEach((b) => b.classList.toggle('active', b.dataset.lang === lang));
    roundtableLabel.textContent = zh ? 'KOL 圆桌发言' : 'KOL Roundtable';
    summaryLabel.textContent = zh ? 'DI 综合结论' : 'DI Verdict';
    shuffleBtn.title = zh ? '换一批 KOL' : 'Shuffle KOLs';
    sendBtn.title = zh ? '开始推演' : 'Run deduction';
    closeBtn.title = zh ? '关闭' : 'Close';
    docsLink.textContent = zh ? '由 api.di.xyz 驱动 · 接口文档 ↗' : 'Powered by api.di.xyz · API Docs ↗';
  }

  function renderRoster(kols) {
    rosterMap = new Map();
    rosterEl.innerHTML = '';
    kols.forEach((k) => {
      rosterMap.set(k.handle, k);
      const chip = document.createElement('div');
      chip.className = 'di-roster-chip';
      chip.dataset.handle = k.handle;
      chip.innerHTML = `
        <img src="${escapeAttr(k.avatar_url || FALLBACK_AVATAR)}" alt="${escapeAttr(k.display_name || k.handle)}" />
        <div class="di-roster-meta">
          <span class="di-roster-name">${escapeHtml(k.display_name || k.handle)}</span>
          <span class="di-roster-handle">@${escapeHtml(k.handle)}</span>
        </div>
      `;
      rosterEl.appendChild(chip);
    });
  }

  function syncSpeakingRoster() {
    rosterEl.querySelectorAll('.di-roster-chip').forEach((el) => {
      el.classList.toggle('speaking', speakingHandles.has(el.dataset.handle));
    });
  }

  function highlightRoster(handle) {
    speakingHandles.clear();
    if (handle) speakingHandles.add(handle);
    syncSpeakingRoster();
  }

  async function ensureCatalog() {
    if (catalogLoaded) return;
    catalogLoaded = true;
    try {
      const items = await fetchKols(kolsEndpoint);
      if (items.length >= 3) allKols = items;
    } catch (_) {}
  }

  function shuffleKols() {
    shuffleBtn.classList.remove('spinning');
    void shuffleBtn.offsetWidth;
    shuffleBtn.classList.add('spinning');

    const relevant = allKols.filter((k) => k.track_id === 'macro' || k.track_id === 'trading');
    const pool = relevant.length >= 6 ? relevant : allKols.length >= 6 ? allKols : FALLBACK_KOLS;
    if (pool.length <= 3) return;
    const prev = new Set(selectedKols.map((k) => k.handle));
    const candidates = pool.filter((k) => !prev.has(k.handle));
    const arr = (candidates.length >= 3 ? candidates : pool).slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    selectedKols = arr.slice(0, 3);
    renderRoster(selectedKols);
  }

  function reset() {
    if (activeController) {
      activeController.abort();
      activeController = null;
    }
    hasLiveRun = false;
    completedTurns = 0;
    speakingHandles.clear();
    userEdited = false;
    bodyEl.hidden = true;
    bodyEl.scrollTop = 0;
    turnCounter.textContent = '0 / 6';
    feedEl.innerHTML = '';
    feedEl.scrollTop = 0;
    stancePill.hidden = true;
    stancePill.textContent = '';
    summaryPending.hidden = true;
    summaryContent.hidden = true;
    summaryContent.innerHTML = '';
    factsAsOf.textContent = '';
    latencyEl.textContent = '';
    sendBtn.disabled = false;
    shuffleBtn.disabled = false;
    highlightRoster('');
    input.value = getQuestion(lang) || '';
    setStatus('', lang === 'zh' ? '就绪' : 'Ready');
  }

  function setQuestion(nextQuestion) {
    if (userEdited) return;
    input.value = nextQuestion || '';
  }

  function toggle(forceOpen) {
    const willOpen = typeof forceOpen === 'boolean' ? forceOpen : popover.hidden;
    popover.hidden = !willOpen;
    triggerBtn.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) ensureCatalog();
  }

  function formatStance(stance, fallback) {
    if (fallback && !/^(bullish|neutral|bearish|conditional)$/i.test(fallback.trim())) return fallback;
    const key = String(stance || fallback || '').toLowerCase();
    const map =
      lang === 'zh'
        ? { bullish: '偏多', bearish: '偏空', neutral: '中性', conditional: '条件博弈' }
        : { bullish: 'Bullish', bearish: 'Bearish', neutral: 'Neutral', conditional: 'Conditional' };
    return map[key] || fallback || stance || '';
  }

  function formatHorizon(h) {
    const key = String(h || '').toLowerCase();
    const map =
      lang === 'zh'
        ? { short_term: '短期', mid_term: '中期', long_term: '长期' }
        : { short_term: 'Short-Term', mid_term: 'Mid-Term', long_term: 'Long-Term' };
    return map[key] || h || '';
  }

  function renderReport(report) {
    summaryPending.hidden = true;
    summaryContent.hidden = false;
    if (report.overall_stance) {
      stancePill.textContent = formatStance(report.overall_stance, '');
      stancePill.hidden = false;
    }

    const positionsHtml = (report.kol_positions || [])
      .map(
        (p) => `
      <div class="di-pos-row">
        <img src="${escapeAttr(p.avatar_url || FALLBACK_AVATAR)}" alt="" />
        <span class="di-pos-stance">${escapeHtml(formatStance(p.stance, p.stance_label))}</span>
        <span class="di-pos-thesis"><strong>${escapeHtml(p.display_name || p.handle || '')}</strong> · ${escapeHtml(p.summary || '')}</span>
      </div>`
      )
      .join('');

    const consensusList = (report.consensus || [])
      .slice(0, 3)
      .map((c) => `<li>${escapeHtml(typeof c === 'string' ? c : c.point || c.text || '')}</li>`)
      .join('');
    const sep = lang === 'en' ? ': ' : '：';
    const divergenceList = (report.divergences || [])
      .slice(0, 3)
      .map((d) => {
        const txt = typeof d === 'string' ? d : d.topic && d.sides ? `${d.topic}${sep}${d.sides}` : d.sides || d.topic || '';
        return `<li>${escapeHtml(txt)}</li>`;
      })
      .join('');

    const stagesHtml = (report.stage_impacts || [])
      .slice(0, 3)
      .map(
        (s) => `
      <div class="di-stage-chip">
        <div class="di-stage-label">${escapeHtml(formatHorizon(s.horizon || s.stage))}</div>
        <div class="di-stage-text">${escapeHtml(s.impact || s.summary || '')}</div>
      </div>`
      )
      .join('');

    const citesHtml = (report.citations || [])
      .slice(0, 4)
      .map(
        (c) =>
          `<a class="di-cite-chip" href="${escapeAttr(c.url || '#')}" target="_blank" rel="noopener noreferrer">${escapeHtml(c.title || c.source || 'Source')}</a>`
      )
      .join('');

    summaryContent.innerHTML = `
      <p class="di-conclusion">${escapeHtml(report.conclusion || '')}</p>
      ${positionsHtml ? `<div class="di-positions-grid">${positionsHtml}</div>` : ''}
      ${
        consensusList || divergenceList
          ? `<div class="di-bullets-grid">
               <div class="di-mini-card"><div class="di-mini-title">${lang === 'en' ? 'Consensus' : '核心共识'}</div><ul>${consensusList || '<li>—</li>'}</ul></div>
               <div class="di-mini-card"><div class="di-mini-title">${lang === 'en' ? 'Divergences' : '主要分歧'}</div><ul>${divergenceList || '<li>—</li>'}</ul></div>
             </div>`
          : ''
      }
      ${stagesHtml ? `<div class="di-stages-row">${stagesHtml}</div>` : ''}
      ${citesHtml ? `<div class="di-citations">${citesHtml}</div>` : ''}
    `;
  }

  function handleEvent(eventName, data, meta, t0) {
    switch (eventName) {
      case 'run.started':
        if (data.facts_as_of) {
          factsAsOf.textContent = `Facts · ${String(data.facts_as_of).replace('T', ' ').slice(0, 16)} UTC`;
        }
        setStatus('live', lang === 'en' ? 'Selecting KOL panel…' : '正在匹配 KOL 席位…');
        break;

      case 'panel.ready':
        if (Array.isArray(data.kols) && data.kols.length > 0) {
          selectedKols = data.kols;
          renderRoster(data.kols);
        }
        feedEl.querySelector('.di-empty-state')?.remove();
        setStatus('live', lang === 'en' ? 'Roundtable live…' : '圆桌推演中…');
        break;

      case 'turn.started': {
        const handle = data.handle || '';
        const round = data.round || 1;
        if (handle) speakingHandles.add(handle);
        syncSpeakingRoster();
        if (completedTurns === 0) {
          setStatus('live', lang === 'en' ? `Round ${round}/2 · Formulating…` : `第 ${round}/2 轮 · 推演中…`);
        }
        feedEl.querySelector('.di-empty-state')?.remove();
        const cardId = `di-turn-${round}-${handle}`;
        if (!feedEl.querySelector(`#${CSS.escape(cardId)}`)) {
          const kol = rosterMap.get(handle) || data;
          const card = document.createElement('article');
          card.id = cardId;
          card.className = 'di-turn-card thinking';
          card.innerHTML = `
            <div class="di-turn-head">
              <div class="di-turn-author">
                <img src="${escapeAttr(kol.avatar_url || FALLBACK_AVATAR)}" alt="" />
                <span class="di-turn-name">${escapeHtml(kol.display_name || handle)}</span>
                <span class="di-turn-handle">@${escapeHtml(handle)}</span>
              </div>
              <span class="di-round-badge">R${round}</span>
            </div>
            <div class="di-thinking-dots">
              <span class="di-pulse-ring"></span>
              <span>${lang === 'en' ? 'Formulating view…' : '正在推演观点…'}</span>
            </div>
          `;
          feedEl.appendChild(card);
        }
        break;
      }

      case 'turn.completed': {
        const handle = data.handle || '';
        const round = data.round || 1;
        completedTurns += 1;
        turnCounter.textContent = `${completedTurns} / 6`;
        if (handle) speakingHandles.delete(handle);
        syncSpeakingRoster();
        setStatus(
          'live',
          lang === 'en'
            ? `Roundtable · ${completedTurns}/6 ready`
            : `圆桌发言 · 已就绪 ${completedTurns}/6`
        );
        feedEl.querySelector('.di-empty-state')?.remove();
        const kol = rosterMap.get(handle) || data;
        const cardId = `di-turn-${round}-${handle}`;
        feedEl.querySelector(`#${CSS.escape(cardId)}`)?.remove();

        // Keep completed cards at the top in arrival order and pending thinking cards below;
        // never auto-scroll to the bottom so readers stay anchored on sentence 1.
        const card = document.createElement('article');
        card.id = cardId;
        card.className = 'di-turn-card';
        card.innerHTML = `
          <div class="di-turn-head">
            <div class="di-turn-author">
              <img src="${escapeAttr(data.avatar_url || kol.avatar_url || FALLBACK_AVATAR)}" alt="" />
              <span class="di-turn-name">${escapeHtml(data.display_name || kol.display_name || handle)}</span>
              <span class="di-turn-handle">@${escapeHtml(handle)}</span>
            </div>
            <span class="di-round-badge">R${round}</span>
          </div>
          <div class="di-turn-text">${escapeHtml(data.content || '')}</div>
        `;
        const firstThinking = feedEl.querySelector('.di-turn-card.thinking');
        if (firstThinking) {
          feedEl.insertBefore(card, firstThinking);
        } else {
          feedEl.appendChild(card);
        }
        if (completedTurns === 1) {
          feedEl.scrollTop = 0;
        }
        break;
      }

      case 'stage.started':
        speakingHandles.clear();
        syncSpeakingRoster();
        setStatus('live', lang === 'en' ? 'Synthesizing DI verdict…' : 'DI 正在生成综合结论…');
        break;

      case 'report.ready':
        renderReport(data.report || {});
        if (data.facts_as_of) {
          factsAsOf.textContent = `Facts · ${String(data.facts_as_of).replace('T', ' ').slice(0, 16)} UTC`;
        }
        break;

      case 'run.completed': {
        highlightRoster('');
        const sec = ((data.latency_ms ? data.latency_ms : performance.now() - t0) / 1000).toFixed(1);
        const tag = meta.sandbox ? (lang === 'en' ? ' · sandbox' : ' · 沙盒') : '';
        setStatus('done', (lang === 'en' ? `Verified · ${sec}s` : `已完成 · ${sec}s`) + tag);
        latencyEl.textContent = `${sec}s`;
        break;
      }

      case 'run.failed':
        highlightRoster('');
        setStatus('err', lang === 'en' ? 'Run failed' : '推演失败');
        summaryPending.hidden = true;
        summaryContent.hidden = false;
        summaryContent.innerHTML = `<div class="di-error-box">${escapeHtml(data.message || 'Verification failed')}</div>`;
        break;
    }
  }

  async function run(question) {
    if (activeController) activeController.abort();
    activeController = new AbortController();
    const t0 = performance.now();

    hasLiveRun = true;
    bodyEl.hidden = false;
    bodyEl.scrollTop = 0;
    completedTurns = 0;
    speakingHandles.clear();
    sendBtn.disabled = true;
    shuffleBtn.disabled = true;
    turnCounter.textContent = '0 / 6';
    feedEl.scrollTop = 0;
    feedEl.innerHTML = `
      <div class="di-empty-state">
        <span class="di-pulse-ring"></span>
        <span>${lang === 'en' ? 'Convening 3-KOL roundtable…' : '正在启动 3 位 KOL 圆桌推演…'}</span>
      </div>
    `;
    stancePill.hidden = true;
    summaryPending.hidden = false;
    summaryContent.hidden = true;
    summaryContent.innerHTML = '';
    latencyEl.textContent = '';
    setStatus('live', lang === 'en' ? 'Connecting…' : '连接中…');

    try {
      await streamAskDI({
        endpoint,
        question,
        kolHandles: selectedKols.map((k) => k.handle),
        lang,
        signal: activeController.signal,
        onEvent: (ev, data, meta) => handleEvent(ev, data, meta, t0),
      });
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setStatus('err', lang === 'en' ? 'Interrupted' : '请求中断');
      summaryPending.hidden = true;
      summaryContent.hidden = false;
      summaryContent.innerHTML = `<div class="di-error-box">${escapeHtml(err.message || 'Unable to reach DI service')}</div>`;
    } finally {
      sendBtn.disabled = false;
      shuffleBtn.disabled = false;
    }
  }

  triggerBtn.addEventListener('click', () => toggle());
  closeBtn.addEventListener('click', () => toggle(false));
  shuffleBtn.addEventListener('click', () => shuffleKols());
  input.addEventListener('input', () => { userEdited = true; });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (text) run(text);
  });
  langBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.lang;
      if (next === lang) return;
      const wasDefault = !userEdited || input.value.trim() === (getQuestion(lang) || '').trim();
      lang = next;
      syncLocale();
      if (wasDefault) {
        input.value = getQuestion(lang) || '';
        userEdited = false;
      }
      if (!hasLiveRun) setStatus('', lang === 'zh' ? '就绪' : 'Ready');
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !popover.hidden) toggle(false);
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) reset();
  });

  renderRoster(selectedKols);
  syncLocale();
  reset();

  return { open: () => toggle(true), close: () => toggle(false), reset, setQuestion };
}
