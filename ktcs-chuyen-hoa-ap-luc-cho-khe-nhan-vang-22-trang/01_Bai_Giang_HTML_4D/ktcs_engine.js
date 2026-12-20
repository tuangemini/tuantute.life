
    const SLIDES = Array.isArray(window.SLIDES) ? window.SLIDES : [];
    const ORIGINAL_SLIDES_SNAPSHOT = JSON.parse(JSON.stringify(SLIDES));
    const IS_HTTP = location.protocol.startsWith('http');
    const IS_LOCAL_API = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(location.origin);
    const YT_BRIDGE_URL = 'yt-bridge.html';

    let cur = 0;
    let mediaMode = 'video';
    let fontScale = 1.5; // Cỡ chữ mặc định 150%
    let karaokeFontRem = 1.95;
    let voiceGender = 'male';
    let voiceEmotion = 'inspiring';
    let dubSpeed = 1.0;
    let scriptExpanded = false;
    let sfxEnabled = true;
    let sfxCtx = null;
    let bgmOn = false, bgmCtx = null, bgmTimer = null;
    let layoutPresetIdx = 0;
    const LAYOUT_WIDTHS = ['43%', '50%', '37%'];
    let cardsOnLeft = false;
    try { cardsOnLeft = localStorage.getItem('ktcs_new_cards_left') === '1'; } catch (e) {}
    let cardTransitionMode = 'auto';
    try { cardTransitionMode = localStorage.getItem('ktcs_new_card_mode') || 'auto'; } catch (e) {}
    let fxMode = 'auto';
    try { fxMode = localStorage.getItem('ktcs_new_fx_mode') || 'auto'; } catch (e) {}
    let cardOrders = {};
    try { cardOrders = JSON.parse(localStorage.getItem('ktcs_new_card_orders') || '{}') || {}; } catch (e) { cardOrders = {}; }
    let draggedSlotPos = null;
    let spotlightOrigIdx = 0;
    let spotlightFlipped = false;
    let userOverrides = { slides: {}, addedSlides: [], journal: [], prefs: {} };
    let journalEntries = [];
    let liveDubSegments = [];
    let canvasFocusMode = false;

    const VOICE_EMOTIONS = {
      inspiring: { label: '🔥 Truyền Cảm Hào Hùng', pitch: '+4Hz', rateMult: 1.06, webPitch: 1.08 },
      zen:       { label: '🧘 Thiền Định Sâu Lắng',   pitch: '-5Hz', rateMult: 0.88, webPitch: 0.90 },
      bright:    { label: '☀️ Tươi Sáng Phóng Khoáng', pitch: '+6Hz', rateMult: 1.05, webPitch: 1.12 },
      teacher:   { label: '🎓 Diễn Giải Rõ Ràng',     pitch: '+0Hz', rateMult: 0.98, webPitch: 1.00 },
      warm:      { label: '💖 Ấm Áp Chân Tình',       pitch: '-3Hz', rateMult: 0.94, webPitch: 0.95 }
    };

    const CANVAS_COLS = [
      { id: 'than',  title: '🩺 1. Thân & Sức Bền' },
      { id: 'tam',   title: '🪷 2. Tâm Thiền & Gia Đình' },
      { id: 'doi',   title: '🎯 3. Công Việc Chiều Sâu' },
      { id: 'xai',   title: '🤖 4. Đội Thợ Google AI 80–10–10' }
    ];
    const DEFAULT_CANVAS_CARDS = [
      { id: 'c1', kind: 'text', col: 'than', text: 'Đi bộ 30 phút và hít thở sâu mỗi sáng đều đặn để nuôi đủ Thể chất – Tinh thần – Năng lượng sống.' },
      { id: 'c2', kind: 'text', col: 'tam',  text: 'Mang hành trang Từ Tâm qua giông bão và dành trọn buổi tối chất lượng yêu thương bên gia đình.' },
      { id: 'c3', kind: 'text', col: 'doi',  text: 'Mỗi ngày dành 60 phút Làm Việc Sâu (Deep Work), đúc kết 1 quy trình chuẩn thành skill tái sử dụng.' },
      { id: 'c4', kind: 'text', col: 'xai',  text: 'Vận hành Đội Thợ Google AI theo nhịp 80–10–10 để gánh việc lặp lại và nhân rộng giá trị tử tế.' }
    ];
    let canvasCards = [];
    let draggedCardId = null;
    let selectedCanvasCol = 'xai';
    let pickerImgKind = 'flow';
    let sketchColor = '#f5c451';
    let sketchPadInited = false;

    // Cập nhật chiều cao động cho HUD topbar & bottom dock để viewport không bao giờ bị che
    function syncViewportChromeHeights() {
      const topEl = document.getElementById('hudTopbar');
      const botEl = document.getElementById('bottomStudioDock');
      if (topEl) document.documentElement.style.setProperty('--topbar-h', topEl.offsetHeight + 'px');
      if (botEl) document.documentElement.style.setProperty('--bottomdock-h', botEl.offsetHeight + 'px');
    }
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(syncViewportChromeHeights);
      window.addEventListener('DOMContentLoaded', () => {
        const t = document.getElementById('hudTopbar');
        const b = document.getElementById('bottomStudioDock');
        if (t) ro.observe(t);
        if (b) ro.observe(b);
      });
    }
    window.addEventListener('resize', syncViewportChromeHeights);

    function showToast(msg) {
      const t = document.getElementById('toastBox');
      if (!t) return;
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(t._tm);
      t._tm = setTimeout(() => t.classList.remove('show'), 2700);
    }

    function escapeHtml(s) {
      return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    const LOCKED_PHRASES_JS = [
      'Tuấn Tử Tế', 'Nguyễn Anh Tuấn', 'Thích Nhất Hạnh', 'Từ Tâm',
      'Viktor E. Frankl', 'Viktor Frankl', 'Hồ Chí Minh', 'Tony Robbins',
      'Thomas Edison', 'Đi Tìm Lẽ Sống', 'ích Ây ai', 'ích ây ai',
      '38–58 tuổi', 'Thân – Tâm – Trí', 'trở thành', 'tạo nên', 'trở nên', 'tạo ra'
    ];

    function lockOrphanWords(htmlInput) {
      const s = String(htmlInput || '').trim();
      if (!s) return '';
      const tokens = s.split(/(<[^>]+>)/);
      for (let i = 0; i < tokens.length; i++) {
        if (tokens[i].startsWith('<')) continue;
        let t = tokens[i].replace(/\u00a0/g, '&nbsp;');
        LOCKED_PHRASES_JS.forEach(ph => {
          const esc = ph.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          t = t.replace(new RegExp(esc, 'g'), m => m.replace(/ /g, '&nbsp;'));
        });
        tokens[i] = t;
      }
      let plainCount = 0;
      for (let i = tokens.length - 1; i >= 0; i--) {
        if (tokens[i].startsWith('<') || !tokens[i].trim()) continue;
        const chunk = tokens[i];
        const lead = /^\s/.test(chunk) ? ' ' : '';
        const trail = /\s$/.test(chunk) ? ' ' : '';
        const parts = chunk.trim().split(' ').filter(Boolean);
        if (!parts.length) continue;
        const need = Math.max(0, 3 - plainCount);
        if (need > 0 && parts.length >= 2) {
          const take = Math.min(parts.length, need + (plainCount === 0 ? 1 : 0));
          const head = parts.slice(0, -take);
          const tail = parts.slice(-take).join('&nbsp;');
          tokens[i] = lead + (head.length ? head.join(' ') + ' ' + tail : tail) + trail;
        }
        plainCount += parts.length;
        if (plainCount >= 3) break;
      }
      return tokens.join('').trim().replace(/\s+(<(?:strong|em)>[^<]{1,28}<\/(?:strong|em)>[.!?…”"]*)$/i, '&nbsp;$1');
    }

    function normalizeTtsPronunciation(text) {
      return String(text || '')
        .replace(/==>/g, ' trở thành ')
        .replace(/\bKTCS[\s\-]*xAI\b/gi, 'Kiến Tạo Cuộc Sống ích Ây ai')
        .replace(/(^|[^A-Za-z0-9])xAI(?![A-Za-z0-9])/gi, '$1ích ây ai');
    }

    const AUTO_CARD_MODES = ['flip3d', 'zoom', 'curtain', 'shrink', 'halo', 'slide-x', 'slide-y'];
    function resolvedCardModeForSlide(idx) {
      if (cardTransitionMode && cardTransitionMode !== 'auto') return cardTransitionMode;
      return AUTO_CARD_MODES[idx % AUTO_CARD_MODES.length];
    }

    function setCardTransitionMode(mode, silent = false) {
      cardTransitionMode = mode || 'auto';
      try { localStorage.setItem('ktcs_new_card_mode', cardTransitionMode); } catch (e) {}
      const topSel = document.getElementById('cardModeSelect');
      const inSel = document.getElementById('inlineCardModeSelect');
      if (topSel) topSel.value = cardTransitionMode;
      if (inSel) inSel.value = cardTransitionMode;
      const eff = resolvedCardModeForSlide(cur);
      const grid = document.querySelector('#slideContainer .flip-deck-grid');
      if (grid) {
        grid.classList.remove('card-mode-flip3d', 'card-mode-slide-x', 'card-mode-slide-y', 'card-mode-zoom', 'card-mode-shrink', 'card-mode-curtain', 'card-mode-halo');
        grid.classList.add('card-mode-' + eff);
      }
      if (!silent) {
        const names = {
          'auto': '✨ Tự Động Hợp Nội Dung', 'flip3d': '🔄 Lật 3D Hoàng Kim', 'slide-x': '↔️ Trượt Ngang Slide',
          'slide-y': '↕️ Trượt Dọc Slide', 'zoom': '🔎 Phóng To Nổi Bật', 'shrink': '🫥 Thu Nhỏ – Bung Mở',
          'curtain': '🎭 Xoay & Mở Rèm', 'halo': '🌟 Nổi Bật Hào Quang'
        };
        showToast('✨ Hiệu ứng chuyển thẻ: ' + (names[cardTransitionMode] || eff));
      }
    }

    function setFxMode(mode, silent = false) {
      fxMode = mode || 'auto';
      try { localStorage.setItem('ktcs_new_fx_mode', fxMode); } catch (e) {}
      const topSel = document.getElementById('fxModeSelect');
      const inSel = document.getElementById('inlineFxModeSelect');
      if (topSel) topSel.value = fxMode;
      if (inSel) inSel.value = fxMode;
      if (!silent) {
        triggerSlideCelebration();
      }
    }

    function getSlideFxPreset(idx = cur) {
      if (fxMode && fxMode !== 'auto') return fxMode;
      return SLIDES[idx]?.fx_preset || 'confetti';
    }

    function getCardOrderForSlide(idx = cur) {
      const len = (SLIDES[idx]?.cards || []).length || 3;
      const saved = cardOrders[String(idx)];
      if (Array.isArray(saved) && saved.length === len) return saved;
      return Array.from({ length: len }, (_, i) => i);
    }

    function saveCardOrderForSlide(idx, order) {
      cardOrders[String(idx)] = order;
      try { localStorage.setItem('ktcs_new_card_orders', JSON.stringify(cardOrders)); } catch (e) {}
      userOverrides.cardOrders = cardOrders;
      persistUserOverrides();
    }

    function swapCardSlotsWithFlip(posA, posB) {
      const order = getCardOrderForSlide(cur).slice();
      if (posA === posB || posA < 0 || posB < 0 || posA >= order.length || posB >= order.length) return;
      const domCards = Array.from(document.querySelectorAll('#slideContainer .flip-card-4d'));
      const firstRects = domCards.map(el => el.getBoundingClientRect());
      const flippedStates = domCards.map(el => el.classList.contains('flipped'));

      const tmp = order[posA];
      order[posA] = order[posB];
      order[posB] = tmp;
      const flTmp = flippedStates[posA];
      flippedStates[posA] = flippedStates[posB];
      flippedStates[posB] = flTmp;

      saveCardOrderForSlide(cur, order);
      playProceduralSfx('swap');
      renderSlide({ keepFlipOrder: true, preserveFlipStates: flippedStates });

      // Smooth FLIP slide animation between swapped positions
      const newDomCards = Array.from(document.querySelectorAll('#slideContainer .flip-card-4d'));
      [posA, posB].forEach(p => {
        const other = p === posA ? posB : posA;
        const el = newDomCards[p];
        const prevRect = firstRects[other];
        if (!el || !prevRect) return;
        const curRect = el.getBoundingClientRect();
        const dx = prevRect.left - curRect.left;
        const dy = prevRect.top - curRect.top;
        el.classList.remove('card-enter');
        el.style.transition = 'none';
        el.style.transform = `translate(${dx}px, ${dy}px) scale(1.04)`;
        requestAnimationFrame(() => {
          el.style.transition = 'transform 0.42s cubic-bezier(0.22, 1, 0.36, 1)';
          el.style.transform = '';
        });
      });
      showToast(`🔀 Đã đổi vị trí Thẻ ${posA + 1} ↔ Thẻ ${posB + 1}!`);
    }

    function moveCardOrder(posIdx, delta) {
      const len = (SLIDES[cur]?.cards || []).length || 3;
      const targetPos = (posIdx + delta + len) % len;
      swapCardSlotsWithFlip(posIdx, targetPos);
    }

    function cycleCardOrder() {
      const order = getCardOrderForSlide(cur).slice();
      if (order.length < 2) return;
      const domCards = Array.from(document.querySelectorAll('#slideContainer .flip-card-4d'));
      const flippedStates = domCards.map(el => el.classList.contains('flipped'));
      const last = order.pop();
      order.unshift(last);
      const lastF = flippedStates.pop();
      flippedStates.unshift(lastF);
      saveCardOrderForSlide(cur, order);
      playProceduralSfx('swap');
      renderSlide({ keepFlipOrder: true, preserveFlipStates: flippedStates });
      showToast('🔀 Đã xoay đổi vị trí 3 thẻ chuyển hóa!');
    }

    function onCardDragStart(ev, posIdx) {
      if (ev.target && ev.target.closest('button')) { ev.preventDefault(); return; }
      draggedSlotPos = posIdx;
      try { ev.dataTransfer.setData('text/plain', String(posIdx)); } catch (e) {}
    }
    function onCardDrop(ev, targetPos) {
      ev.preventDefault();
      ev.currentTarget?.classList.remove('card-drag-over');
      const src = draggedSlotPos !== null ? draggedSlotPos : parseInt(ev.dataTransfer?.getData('text/plain') || '-1', 10);
      draggedSlotPos = null;
      if (!isNaN(src) && src >= 0 && src !== targetPos) swapCardSlotsWithFlip(src, targetPos);
    }

    function toggleSwapColumns(forceState = null, silent = false) {
      cardsOnLeft = typeof forceState === 'boolean' ? forceState : !cardsOnLeft;
      try { localStorage.setItem('ktcs_new_cards_left', cardsOnLeft ? '1' : '0'); } catch (e) {}
      const grid = document.querySelector('.slide-body-grid');
      if (grid) grid.classList.toggle('swapped-cols', cardsOnLeft);
      const btn = document.getElementById('btnSwapColumns');
      if (btn) {
        btn.classList.toggle('active', cardsOnLeft);
        btn.textContent = cardsOnLeft ? '⇄ Thẻ Bên Trái: BẬT' : '⇄ Đảo Thẻ Trái/Phải';
      }
      if (!silent) showToast(cardsOnLeft ? '⇄ Đã chuyển cụm Thẻ & Nội Dung sang TRÁI!' : '⇄ Đã chuyển cụm Thẻ & Nội Dung về PHẢI!');
    }

    function applySlideOverrideObj(idx, ov) {
      const s = SLIDES[idx];
      if (!s || !ov || typeof ov !== 'object') return;
      ['customVideoUrl', 'customImageUrl', 'customFlowImageUrl', 'youtube_url', 'external_url',
       'external_embed_url', 'external_label', 'tag', 'raw_title', 'title', 'quote', 'caption',
       'script', 'dubScript'].forEach(k => { if (ov[k]) s[k] = ov[k]; });
      if (Array.isArray(ov.bullets) && ov.bullets.length) s.bullets = ov.bullets;
      if (Array.isArray(ov.cards) && ov.cards.length) s.cards = ov.cards;
    }

    async function loadPersistentOverrides() {
      try {
        const localRaw = localStorage.getItem('ktcs_new_v20_overrides');
        if (localRaw) {
          const parsed = JSON.parse(localRaw);
          if (parsed && typeof parsed === 'object') userOverrides = parsed;
        }
      } catch (e) {}
      if (IS_LOCAL_API) {
        try {
          const res = await fetch('/api/load-user-overrides');
          if (res.ok) {
            const srv = await res.json();
            if (srv && srv.slides) userOverrides.slides = { ...(userOverrides.slides || {}), ...srv.slides };
            if (Array.isArray(srv.addedSlides) && srv.addedSlides.length) userOverrides.addedSlides = srv.addedSlides;
            if (Array.isArray(srv.journal) && srv.journal.length) userOverrides.journal = srv.journal;
          }
        } catch (e) {}
      }
      if (userOverrides.cardOrders && typeof userOverrides.cardOrders === 'object') {
        cardOrders = { ...cardOrders, ...userOverrides.cardOrders };
      }
      const slMap = userOverrides.slides || {};
      Object.keys(slMap).forEach(k => {
        const idx = parseInt(k, 10);
        if (!isNaN(idx)) applySlideOverrideObj(idx, slMap[k]);
      });
      if (Array.isArray(userOverrides.addedSlides) && userOverrides.addedSlides.length) {
        userOverrides.addedSlides.forEach(ns => {
          if (ns && ns.raw_title && !SLIDES.some(x => x.id && ns.id && x.id === ns.id)) {
            const insertAt = Math.max(0, SLIDES.length - 1);
            SLIDES.splice(insertAt, 0, ns);
          }
        });
        SLIDES.forEach((s, i) => { s.slide_number = i + 1; });
      }
      journalEntries = Array.isArray(userOverrides.journal) ? userOverrides.journal : [];
    }

    async function persistUserOverrides() {
      try { localStorage.setItem('ktcs_new_v20_overrides', JSON.stringify(userOverrides)); } catch (e) {}
      if (IS_LOCAL_API) {
        try {
          await fetch('/api/save-user-overrides', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(userOverrides)
          });
        } catch (e) {}
      }
    }

    // =========================================================================
    // AUDIO LOCK TRUNG TÂM + KARAOKE THUYẾT MINH TIẾNG VIỆT
    // =========================================================================
    function formatSec(sec) {
      const s = Math.max(0, Math.floor(sec || 0));
      return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    }

    function updateKaraokeWords(text, ratio) {
      const host = document.getElementById('karaokeLineHost');
      if (!host) return;
      const words = String(text || '').trim().split(/\s+/).filter(Boolean);
      if (!words.length) { host.textContent = ''; return; }
      const activeIdx = Math.min(words.length - 1, Math.max(0, Math.floor(ratio * words.length)));
      // Giữ cửa sổ trượt gọn ~20 chữ quanh từ đang đọc để không bao giờ che khuất slide/Canvas
      const winStart = Math.max(0, activeIdx - 6);
      const winEnd = Math.min(words.length, winStart + 20);
      const past = words.slice(winStart, activeIdx).join(' ');
      const active = words[activeIdx] || '';
      const rest = words.slice(activeIdx + 1, winEnd).join(' ');
      host.innerHTML =
        (winStart > 0 ? '<span class="karaoke-past">… </span>' : '') +
        (past ? `<span class="karaoke-past">${escapeHtml(past)} </span>` : '') +
        `<span class="karaoke-active">${escapeHtml(active)}</span>` +
        (rest ? `<span class="karaoke-rest"> ${escapeHtml(rest)}</span>` : '') +
        (winEnd < words.length ? '<span class="karaoke-past"> …</span>' : '');
    }

    function toggleKaraokeBar(force) {
      const bar = document.getElementById('liveCinemaDubBar');
      if (!bar) return;
      if (typeof force === 'boolean') bar.classList.toggle('open', force);
      else bar.classList.toggle('open');
    }

    let autoReadOnSlideChange = false;
    autoReadOnSlideChange = false; try { localStorage.setItem('ktcs_new_autoread', '0'); } catch (e) {}

    function toggleAutoReadOnSlideChange() {
      autoReadOnSlideChange = !autoReadOnSlideChange;
      try { localStorage.setItem('ktcs_new_autoread', autoReadOnSlideChange ? '1' : '0'); } catch (e) {}
      const btn = document.getElementById('btnAutoReadSlide');
      if (btn) {
        btn.classList.toggle('active', autoReadOnSlideChange);
        btn.textContent = autoReadOnSlideChange ? '🔁 Tự Đọc: BẬT' : '🔁 Tự Đọc: TẮT';
      }
      showToast(autoReadOnSlideChange ? '🔁 Đã BẬT: Chuyển trang sẽ tự đọc trang mới' : '🔁 Đã TẮT: Chuyển trang cập nhật phụ đề ngay, bấm Play để đọc');
    }

    window.KTCSAudioLock = {
      mode: 'idle',
      token: 0,
      videoMutedByUser: false,
      internalChange: false,
      narrationAudio: new Audio(),
      speaking: false,
      readingAll: false,
      liveDubbing: false,
      karaokeTimer: null,
      lastAudioMetaKey: '',
      ttsBlobCache: {},
      lastSlidePos: {},

      _saveCurProgress(ratio, timeSec) {
        if (typeof ratio === 'number' && !isNaN(ratio) && ratio >= 0 && ratio < 0.99) {
          this.lastSlidePos[cur] = { ratio, timeSec: timeSec || 0 };
        }
      },

      updateUI() {
        const hasPausedPos = (this.lastSlidePos[cur]?.ratio || 0) > 0.015;
        const spkBtn = document.getElementById('btnSpeakSlide');
        if (spkBtn) {
          spkBtn.classList.toggle('active', this.speaking && !this.liveDubbing);
          spkBtn.textContent = (this.speaking && !this.liveDubbing)
            ? '⏸ Tạm Dừng'
            : (hasPausedPos ? '▶ Tiếp Tục Thuyết Minh' : '▶ Thuyết Minh');
        }
        const inlinePlayBtn = document.getElementById('btnInlineSpeakToggle');
        if (inlinePlayBtn) {
          inlinePlayBtn.textContent = (this.speaking && !this.liveDubbing)
            ? '⏸ Tạm Dừng'
            : (hasPausedPos ? '▶ Tiếp Tục Thuyết Minh' : '▶ Nghe Thuyết Minh');
        }
        const allBtn = document.getElementById('btnSpeakAll');
        if (allBtn) {
          allBtn.classList.toggle('active', this.readingAll);
          allBtn.textContent = this.readingAll ? '⏹ Dừng Đọc Hết' : `▶️ Đọc Hết ${SLIDES.length} Trang`;
        }
        const dubBtn = document.getElementById('btnOpenDubStudio');
        if (dubBtn) {
          dubBtn.classList.toggle('active', this.liveDubbing);
          dubBtn.textContent = this.liveDubbing ? '⏹ Dừng Lồng Tiếng' : '🇻🇳 Lồng Tiếng';
        }
        const muteBtn = document.getElementById('btnToggleVideoSound');
        if (muteBtn) {
          muteBtn.classList.toggle('muted', this.videoMutedByUser);
          muteBtn.textContent = this.videoMutedByUser ? '🔇 Tiếng Video: TẮT' : '🔊 Tiếng Video: BẬT';
        }
        const badge = document.getElementById('slideAudioStatusBadge');
        if (badge) {
          if (this.liveDubbing) badge.textContent = '🇻🇳 KTCSAudioLock: Đang Lồng Tiếng Việt';
          else if (this.speaking) badge.textContent = this.readingAll ? `🎙️ KTCSAudioLock: Đọc Hết ${SLIDES.length} Trang` : '🎙️ KTCSAudioLock: Đang Thuyết Minh';
          else if (hasPausedPos) badge.textContent = '⏸ KTCSAudioLock: Bấm Tiếp Tục Thuyết Minh để đọc tiếp';
          else if (this.videoMutedByUser) badge.textContent = '🔇 KTCSAudioLock: Tiếng Video TẮT';
          else if (this.mode === 'video') badge.textContent = '🎬 KTCSAudioLock: Đang Nghe Tiếng Video';
          else badge.textContent = '🔒 KTCSAudioLock: Sẵn sàng';
        }
        const wave = document.getElementById('inlineSoundwave');
        if (wave) wave.classList.toggle('active', this.speaking || this.liveDubbing);
      },

      silenceAllIframes(pauseToo = true) {
        document.querySelectorAll('iframe').forEach(f => {
          try {
            if (!f.contentWindow) return;
            f.contentWindow.postMessage({ type: pauseToo ? 'muteAndPause' : 'mute' }, '*');
            f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'mute', args: [] }), '*');
            if (pauseToo) f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }), '*');
          } catch (e) {}
        });
      },

      muteAndPauseAllVideos(excludeEl = null, keepPlaying = false) {
        this.internalChange = true;
        try {
          document.querySelectorAll('video').forEach(v => {
            if (excludeEl && v === excludeEl) return;
            try {
              if (!keepPlaying) v.pause();
              v.muted = true; v.volume = 0;
            } catch (e) {}
          });
        } finally {
          setTimeout(() => { this.internalChange = false; }, 90);
        }
      },

      pauseNarrationKeepPos() {
        const d = this.narrationAudio.duration || 0;
        const c = this.narrationAudio.currentTime || 0;
        if (d > 0 && c > 0 && c < d - 0.3) this._saveCurProgress(c / d, c);
        this.token++;
        this.speaking = false;
        this.liveDubbing = false;
        this.readingAll = false;
        clearInterval(this.karaokeTimer);
        try { this.narrationAudio.pause(); } catch (e) {}
        try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
        if (this.mode === 'narration' || this.mode === 'dub') this.mode = 'idle';
        this.updateUI();
      },

      stopNarration(updateState = true, keepReadAll = false, resetPos = false) {
        if (!resetPos) {
          const d = this.narrationAudio.duration || 0;
          const c = this.narrationAudio.currentTime || 0;
          if (d > 0 && c > 0 && c < d - 0.3) this._saveCurProgress(c / d, c);
        } else {
          delete this.lastSlidePos[cur];
        }
        this.token++;
        this.speaking = false;
        this.liveDubbing = false;
        if (!keepReadAll) this.readingAll = false;
        clearInterval(this.karaokeTimer);
        try {
          this.narrationAudio.pause();
          if (resetPos) this.narrationAudio.currentTime = 0;
          this.narrationAudio.onended = null;
          this.narrationAudio.ontimeupdate = null;
        } catch (e) {}
        try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
        if (resetPos) {
          const fill = document.getElementById('inlineAudioFill');
          if (fill) fill.style.width = '0%';
          const tm = document.getElementById('inlineAudioTime');
          if (tm) tm.textContent = '00:00 / 00:00';
        }
        if (updateState && (this.mode === 'narration' || this.mode === 'dub')) this.mode = 'idle';
        this.updateUI();
      },

      manualStopAll() {
        this.stopNarration(false, false, true);
        this.muteAndPauseAllVideos(null, false);
        this.silenceAllIframes(true);
        this.mode = 'idle';
        toggleKaraokeBar(false);
        this.updateUI();
        showToast('⏹ Đã dừng hẳn thuyết minh và đặt lại về đầu trang.');
      },

      _attachAudioHandlers(cleanText, myToken, onComplete, resumeRatio) {
        this.narrationAudio.ontimeupdate = () => {
          if (this.token !== myToken) return;
          const curT = this.narrationAudio.currentTime || 0;
          const durT = this.narrationAudio.duration || 1;
          const ratio = Math.min(1, curT / durT);
          this._saveCurProgress(ratio, curT);
          updateKaraokeWords(cleanText, ratio);
          const fill = document.getElementById('inlineAudioFill');
          if (fill) fill.style.width = Math.round(ratio * 100) + '%';
          const tm = document.getElementById('inlineAudioTime');
          if (tm) tm.textContent = formatSec(curT) + ' / ' + formatSec(durT);
        };
        this.narrationAudio.onended = () => {
          if (this.token === myToken) {
            this.lastAudioMetaKey = '';
            delete this.lastSlidePos[cur];
            updateKaraokeWords(cleanText, 1);
            onComplete();
          }
        };
        if (resumeRatio > 0.01 && resumeRatio < 0.98) {
          const applySeek = () => {
            if (this.narrationAudio.duration) {
              try { this.narrationAudio.currentTime = resumeRatio * this.narrationAudio.duration; } catch (e) {}
            }
          };
          if (this.narrationAudio.readyState >= 1 && this.narrationAudio.duration) applySeek();
          else this.narrationAudio.addEventListener('loadedmetadata', applySeek, { once: true });
        }
      },

      async _speakTextWithBestEngine(text, myToken, onComplete, resumeRatio = 0) {
        const cleanText = String(text || '').replace(/\s+/g, ' ').trim();
        const spokenText = normalizeTtsPronunciation(cleanText);
        if (!spokenText || this.token !== myToken) { onComplete(); return; }
        const preset = VOICE_EMOTIONS[voiceEmotion] || VOICE_EMOTIONS.inspiring;
        const effectiveRate = Math.max(0.65, Math.min(1.8, dubSpeed * preset.rateMult));

        updateKaraokeWords(cleanText, resumeRatio);
        toggleKaraokeBar(true);

        const s = SLIDES[cur];
        const origS = ORIGINAL_SLIDES_SNAPSHOT[cur];
        const isOriginalSlideText = !!(s && origS && !this.liveDubbing && cleanText === (origS.script || '').replace(/\s+/g, ' ').trim());
        const gKey = (window.ktcsVoiceGender === 'nu' || voiceGender === 'female') ? 'nu' : 'nam';
        const pad2 = n => String(n).padStart(2, '0');
        const prebuiltSrc = isOriginalSlideText ? `../05_Thuyet_Minh_Audio/slide_${pad2(s.slide_number || (cur + 1))}_${gKey}.mp3?v=${Date.now()}` : '';
        const metaKey = `${cur}|${gKey}|${voiceEmotion}|${dubSpeed}`;

        if (prebuiltSrc) {
          try {
            this.lastAudioMetaKey = metaKey;
            this.narrationAudio.pause();
            if (window.speechSynthesis) window.speechSynthesis.cancel();
            this.narrationAudio.src = prebuiltSrc;
            this.narrationAudio.load();
            this.narrationAudio.playbackRate = effectiveRate;
            this._attachAudioHandlers(cleanText, myToken, onComplete, resumeRatio);
            await this.narrationAudio.play();
            const nextS = SLIDES[cur + 1];
            const nextSrc = nextS ? (voiceGender === 'female' ? nextS.audio_female : nextS.audio_male) : '';
            if (nextSrc) { try { const pre = new Audio(); pre.preload = 'auto'; pre.src = nextSrc; } catch (e) {} }
            return;
          } catch (e) {}
        }

        if (IS_LOCAL_API) {
          try {
            const voiceKey = (window.ktcsVoiceGender === 'nu' || voiceGender === 'female') ? 'hoaimy' : 'namminh';
            const cacheKey = `${voiceKey}|${spokenText}`;
            let objUrl = this.ttsBlobCache[cacheKey];
            if (!objUrl) {
              const ctrl = new AbortController();
              const timer = setTimeout(() => ctrl.abort(), 18000);
              const res = await fetch('/api/edge-tts', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: spokenText, voice: voiceKey, rate: 1.0, pitch: '+0Hz' }),
                signal: ctrl.signal
              });
              clearTimeout(timer);
              if (this.token !== myToken) return;
              if (res.ok) {
                const blob = await res.blob();
                if (blob && blob.size > 500) {
                  objUrl = URL.createObjectURL(blob);
                  this.ttsBlobCache[cacheKey] = objUrl;
                }
              }
            }
            if (objUrl && this.token === myToken) {
              this.lastAudioMetaKey = metaKey;
              this.narrationAudio.pause();
              if (window.speechSynthesis) window.speechSynthesis.cancel();
              this.narrationAudio.src = objUrl;
              this.narrationAudio.load();
              this.narrationAudio.playbackRate = effectiveRate;
              this._attachAudioHandlers(cleanText, myToken, onComplete, resumeRatio);
              await this.narrationAudio.play();
              return;
            }
          } catch (e) {}
        }

        if ('speechSynthesis' in window && this.token === myToken) {
          const voices = window.speechSynthesis.getVoices().filter(v => (v.lang || '').toLowerCase().includes('vi'));
          // TUYỆT ĐỐI KHÔNG dùng giọng tiếng Anh mặc định của Windows đọc tiếng Việt!
          if (!voices.length) {
            showToast('⚠️ Đang kết nối giọng tiếng Việt Nam — vui lòng bấm lại sau 1 giây.');
            onComplete();
            return;
          }
          const origWords = cleanText.split(/\s+/).filter(Boolean);
          const startWordIdx = Math.min(Math.max(0, origWords.length - 1), Math.floor(resumeRatio * origWords.length));
          const sliceText = normalizeTtsPronunciation(origWords.slice(startWordIdx).join(' ') || cleanText);
          const u = new SpeechSynthesisUtterance(sliceText);
          u.lang = 'vi-VN'; u.rate = effectiveRate; u.pitch = preset.webPitch || 1.0;
          u.voice = (window.ktcsVoiceGender === 'nu' || voiceGender === 'female')
            ? (voices.find(v => /hoaimy|female|nu/i.test(v.name)) || voices[0])
            : (voices.find(v => /namminh|male|nam/i.test(v.name)) || voices[0]);
          const estTotalSec = Math.max(4, (origWords.length / 2.6) / effectiveRate);
          const estRemSec = Math.max(2, estTotalSec * (1 - resumeRatio));
          const t0 = Date.now();
          this.karaokeTimer = setInterval(() => {
            if (this.token !== myToken) { clearInterval(this.karaokeTimer); return; }
            const el = (Date.now() - t0) / 1000;
            const ratio = Math.min(0.98, resumeRatio + (el / estRemSec) * (1 - resumeRatio));
            this._saveCurProgress(ratio, ratio * estTotalSec);
            updateKaraokeWords(cleanText, ratio);
            const fill = document.getElementById('inlineAudioFill');
            if (fill) fill.style.width = Math.min(100, Math.round(ratio * 100)) + '%';
            const tm = document.getElementById('inlineAudioTime');
            if (tm) tm.textContent = formatSec(ratio * estTotalSec) + ' / ' + formatSec(estTotalSec);
          }, 180);
          u.onend = () => {
            clearInterval(this.karaokeTimer);
            if (this.token === myToken) {
              delete this.lastSlidePos[cur];
              updateKaraokeWords(cleanText, 1);
              onComplete();
            }
          };
          window.speechSynthesis.speak(u);
          return;
        }
        onComplete();
      },

      async startNarration(slideIdx = cur, continueAll = false, forceFromStart = false) {
        const s = SLIDES[slideIdx];
        if (!s) return;
        const resumeRatio = forceFromStart ? 0 : (this.lastSlidePos[slideIdx]?.ratio || 0);
        this.stopNarration(false, continueAll, forceFromStart);
        const myToken = ++this.token;
        this.mode = 'narration';
        this.speaking = true;
        this.readingAll = !!continueAll;
        this.muteAndPauseAllVideos(null, true);
        this.silenceAllIframes(true);
        this.updateUI();

        const rawScript = (s.dubScript || s.script || '').replace(/\s+/g, ' ').trim();
        const handleDone = () => {
          if (this.token !== myToken) return;
          delete this.lastSlidePos[slideIdx];
          if (this.readingAll && cur < SLIDES.length - 1) {
            cur++;
            renderSlide();
            this.startNarration(cur, true, true);
          } else {
            this.speaking = false;
            this.readingAll = false;
            this.mode = 'idle';
            this.updateUI();
          }
        };
        await this._speakTextWithBestEngine(rawScript, myToken, handleDone, resumeRatio);
      },

      async startLiveDubContinuation(segmentsOrText) {
        this.stopNarration(false);
        const myToken = ++this.token;
        this.mode = 'dub';
        this.liveDubbing = true;
        this.speaking = true;
        this.muteAndPauseAllVideos(null, true);
        this.silenceAllIframes(false);
        this.updateUI();
        const queue = Array.isArray(segmentsOrText) && segmentsOrText.length
          ? segmentsOrText.map(seg => seg.text || seg)
          : [String(segmentsOrText || SLIDES[cur].dubScript || SLIDES[cur].script || '')];
        for (let i = 0; i < queue.length; i++) {
          if (this.token !== myToken) return;
          await new Promise(resolve => this._speakTextWithBestEngine(queue[i], myToken, resolve));
        }
        if (this.token === myToken) {
          this.liveDubbing = false; this.speaking = false; this.mode = 'idle'; this.updateUI();
        }
      },

      setVideoMuted(muted, activeVideo = null) {
        this.videoMutedByUser = !!muted;
        const vid = activeVideo || document.getElementById('activeFlowVideo');
        this.internalChange = true;
        try {
          if (muted) {
            document.querySelectorAll('video').forEach(v => { v.muted = true; v.volume = 0; });
            this.silenceAllIframes(false);
            if (this.mode === 'video') this.mode = 'idle';
          } else {
            this.stopNarration(false);
            this.muteAndPauseAllVideos(vid, false);
            this.silenceAllIframes(true);
            if (vid) { vid.muted = false; vid.volume = 1.0; }
            this.mode = 'video';
          }
        } finally {
          setTimeout(() => { this.internalChange = false; }, 90);
        }
        this.updateUI();
      },

      activateVideoOnly(targetVideo = null) {
        const vid = targetVideo || document.getElementById('activeFlowVideo');
        this.stopNarration(false);
        this.videoMutedByUser = false;
        this.muteAndPauseAllVideos(vid, false);
        this.silenceAllIframes(true);
        this.internalChange = true;
        try {
          if (vid) { vid.muted = false; vid.volume = 1.0; vid.play().catch(() => {}); }
          this.mode = 'video';
        } finally {
          setTimeout(() => { this.internalChange = false; }, 90);
        }
        this.updateUI();
      },

      activateYouTubeOnly() {
        this.stopNarration(false);
        this.videoMutedByUser = false;
        this.muteAndPauseAllVideos(null, false);
        this.mode = 'video';
        document.querySelectorAll('iframe').forEach(f => {
          try {
            if (!f.contentWindow) return;
            f.contentWindow.postMessage({ type: 'unmute', volume: 90 }, '*');
            f.contentWindow.postMessage({ type: 'play' }, '*');
          } catch (e) {}
        });
        this.updateUI();
      },

      stopAll() {
        this.stopNarration(false);
        this.muteAndPauseAllVideos(null, false);
        this.silenceAllIframes(true);
        this.mode = 'idle';
        this.updateUI();
      },

      resumeOrStartCurrent() {
        if (this.speaking && !this.liveDubbing) {
          this.pauseNarrationKeepPos();
          return;
        }
        const metaKey = `${cur}|${voiceGender}|${voiceEmotion}|${dubSpeed}`;
        const aud = this.narrationAudio;
        if (aud && aud.paused && aud.src && this.lastAudioMetaKey === metaKey && aud.currentTime > 0 && (!aud.duration || aud.currentTime < aud.duration - 0.3)) {
          this.muteAndPauseAllVideos(null, false);
          this.silenceAllIframes(true);
          this.mode = 'narration';
          this.speaking = true;
          this.readingAll = false;
          this.liveDubbing = false;
          toggleKaraokeBar(true);
          this.updateUI();
          aud.play().catch(() => this.startNarration(cur, false, false));
          return;
        }
        if ('speechSynthesis' in window && window.speechSynthesis.paused && this.lastAudioMetaKey === metaKey) {
          this.muteAndPauseAllVideos(null, false);
          this.silenceAllIframes(true);
          this.mode = 'narration'; this.speaking = true; this.readingAll = false; this.updateUI();
          try { window.speechSynthesis.resume(); return; } catch (e) {}
        }
        this.startNarration(cur, false, false);
      }
    };

    function seekNarrationTrack(ev) {
      const track = ev.currentTarget;
      const rect = track.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(0.97, (ev.clientX - rect.left) / (rect.width || 1)));
      const aud = window.KTCSAudioLock.narrationAudio;
      if (aud && aud.duration && window.KTCSAudioLock.lastAudioMetaKey === `${cur}|${voiceGender}|${voiceEmotion}|${dubSpeed}`) {
        aud.currentTime = ratio * aud.duration;
        window.KTCSAudioLock._saveCurProgress(ratio, aud.currentTime);
        if (!window.KTCSAudioLock.speaking) window.KTCSAudioLock.resumeOrStartCurrent();
      } else {
        window.KTCSAudioLock.lastSlidePos[cur] = { ratio, timeSec: 0 };
        if (window.KTCSAudioLock.speaking) window.KTCSAudioLock.startNarration(cur, false, false);
      }
    }

    function speakSlide(idx = cur) { window.KTCSAudioLock.startNarration(idx, false); }
    function speakAll() { window.KTCSAudioLock.startNarration(cur, true); }
    function toggleNarrationCurrent() { window.KTCSAudioLock.resumeOrStartCurrent(); }
    function toggleSpeakAll() {
      if (window.KTCSAudioLock.readingAll) window.KTCSAudioLock.pauseNarrationKeepPos();
      else window.KTCSAudioLock.startNarration(cur, true);
    }
    function toggleVideoAudioLock() {
      window.KTCSAudioLock.setVideoMuted(!window.KTCSAudioLock.videoMutedByUser);
      if (window.KTCSAudioLock.videoMutedByUser) {
        window.KTCSAudioLock.stopNarration(false);
        showToast('🔇 KTCSAudioLock: Đã tắt âm thanh video');
      } else {
        showToast('🔊 KTCSAudioLock: Đã cho phép tiếng video');
      }
    }
    window.ktcsVoiceGender = 'nam';
    function syncVoiceGenderBadges() {
      const isNu = window.ktcsVoiceGender === 'nu';
      document.getElementById('btnMale')?.classList.toggle('active', !isNu);
      document.getElementById('btnFemale')?.classList.toggle('active', isNu);
      const label = isNu ? '👩 Giọng Nữ' : '👨 Giọng Nam';
      document.querySelectorAll('.ktcs-voice-badge').forEach(el => {
        el.textContent = label;
        el.style.borderColor = isNu ? '#f472b6' : '#38bdf8';
        el.style.color = isNu ? '#fbcfe8' : '#bae6fd';
      });
    }
    function setVoiceGender(g) {
      const isNu = (g === 'female' || g === 'nu');
      window.ktcsVoiceGender = isNu ? 'nu' : 'nam';
      voiceGender = isNu ? 'female' : 'male';
      try {
        if (window.KTCSAudioLock && window.KTCSAudioLock.narrationAudio) {
          window.KTCSAudioLock.narrationAudio.pause();
        }
        if (window.speechSynthesis) window.speechSynthesis.cancel();
      } catch (e) {}
      syncVoiceGenderBadges();
      const s = SLIDES[cur];
      if (s && window.KTCSAudioLock) {
        // CHỈ tự phát tiếp nếu đang ở trạng thái thuyết minh (speaking === true)
        // Tuyệt đối KHÔNG tự nói khi người dùng chưa bấm nút Nghe Thuyết Minh!
        if (window.KTCSAudioLock.speaking) {
          window.KTCSAudioLock.startNarration(cur, window.KTCSAudioLock.readingAll, false);
        }
      }
    }
    function setVoiceEmotion(emo) {
      voiceEmotion = emo;
      showToast('🎭 Giọng đọc: ' + (VOICE_EMOTIONS[emo]?.label || emo));
      if (window.KTCSAudioLock.speaking) window.KTCSAudioLock.startNarration(cur, window.KTCSAudioLock.readingAll);
    }
    function ktcsSetDubSpeed(spd, btn) {
      dubSpeed = spd;
      document.querySelectorAll('.dub-spd-pill').forEach(p => p.classList.remove('active'));
      if (btn) btn.classList.add('active');
      if (window.KTCSAudioLock.narrationAudio) window.KTCSAudioLock.narrationAudio.playbackRate = spd;
      showToast('⏱️ Tốc độ thuyết minh: ' + spd + 'x');
      if (window.KTCSAudioLock.speaking) window.KTCSAudioLock.startNarration(cur, window.KTCSAudioLock.readingAll);
    }
    function changeKaraokeFont(delta) {
      karaokeFontRem = Math.max(1.0, Math.min(2.8, +(karaokeFontRem + delta).toFixed(2)));
      document.getElementById('liveCinemaDubBar')?.style.setProperty('--karaoke-fs', karaokeFontRem + 'rem');
    }
    function changeFontScale(delta) {
      fontScale = Math.max(1.0, Math.min(2.6, +(fontScale + delta).toFixed(2)));
      document.documentElement.style.setProperty('--font-scale', String(fontScale));
      const b = document.getElementById('fontBadge');
      if (b) b.textContent = Math.round(fontScale * 100) + '%';
    }
    function changeStyle(styleKey) {
      document.body.className = 'style-' + styleKey;
      try { localStorage.setItem('ktcs_new_style', styleKey); } catch (e) {}
      const names = {
        cinema: '🎬 Điện Ảnh Chân Thực', sketch: '🎨 Bản Vẽ Tươi Đẹp',
        focus: '📖 Chế Độ Đọc Tập Trung', halong: '🌿 Thiền Ngọc'
      };
      showToast('✨ Phong cách: ' + (names[styleKey] || styleKey));
    }

    // MEDIA HELPERS
    function extractYtId(url) {
      const m = String(url || '').match(/(?:youtube\.com\/(?:watch\?.*?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
      return m ? m[1] : '';
    }
    function parseFlexibleMediaUrl(url) {
      const u = String(url || '').trim();
      if (!u) return null;
      const yt = extractYtId(u);
      if (yt) return { type: 'youtube', ytId: yt, canonical: `https://www.youtube.com/watch?v=${yt}` };
      if (/drive\.google\.com\/file\/d\/([^/?]+)/.test(u)) {
        const id = u.match(/drive\.google\.com\/file\/d\/([^/?]+)/)[1];
        return { type: 'external', embed: `https://drive.google.com/file/d/${id}/preview`, canonical: u, label: 'Google Drive Video' };
      }
      if (/vimeo\.com\/(\d+)/.test(u)) {
        const id = u.match(/vimeo\.com\/(\d+)/)[1];
        return { type: 'external', embed: `https://player.vimeo.com/video/${id}`, canonical: u, label: 'Vimeo Player' };
      }
      if (/flow\.google\.com|labs\.google/.test(u)) return { type: 'external', embed: u, canonical: u, label: 'Google Flow Studio' };
      if (/\.(mp4|webm|mov|m4v|ogg)(\?|$)/i.test(u) || u.startsWith('/04_Video_') || u.startsWith('blob:')) return { type: 'direct_video', canonical: u };
      if (/\.(png|jpg|jpeg|webp|gif)(\?|$)/i.test(u)) return { type: 'direct_image', canonical: u };
      return { type: 'external', embed: u, canonical: u, label: 'Trình Phát Video Ngoài' };
    }

    function openMediaReplaceModal() {
      const s = SLIDES[cur];
      const lbl = document.getElementById('replaceSlideLabel');
      if (lbl) lbl.textContent = `📌 Đang chỉnh media cho Trang ${String(cur + 1).padStart(2, '0')}: ${s.raw_title}`;
      const inp = document.getElementById('replaceUrlInput');
      if (inp) inp.value = s.external_url || s.youtube_url || '';
      openModal('mediaReplaceModal');
    }

    async function applyMediaUrlOverride() {
      const rawUrl = (document.getElementById('replaceUrlInput')?.value || '').trim();
      const parsed = parseFlexibleMediaUrl(rawUrl);
      if (!parsed) { showToast('⚠️ Hãy dán một đường dẫn YouTube, Google Flow, Drive hoặc MP4 hợp lệ!'); return; }
      userOverrides.slides[String(cur)] = userOverrides.slides[String(cur)] || {};
      const ov = userOverrides.slides[String(cur)];
      if (parsed.type === 'youtube') { SLIDES[cur].youtube_url = parsed.canonical; ov.youtube_url = parsed.canonical; mediaMode = 'youtube'; }
      else if (parsed.type === 'direct_video') { SLIDES[cur].customVideoUrl = parsed.canonical; ov.customVideoUrl = parsed.canonical; mediaMode = 'video'; }
      else if (parsed.type === 'direct_image') { SLIDES[cur].customFlowImageUrl = parsed.canonical; ov.customFlowImageUrl = parsed.canonical; mediaMode = 'flow_image'; }
      else {
        SLIDES[cur].external_url = parsed.canonical; SLIDES[cur].external_embed_url = parsed.embed; SLIDES[cur].external_label = parsed.label;
        ov.external_url = parsed.canonical; ov.external_embed_url = parsed.embed; ov.external_label = parsed.label; mediaMode = 'external';
      }
      await persistUserOverrides();
      closeModal('mediaReplaceModal');
      renderSlide();
      showToast('✅ Đã cập nhật Media cho Trang ' + (cur + 1));
    }

    async function _uploadOneFileToServerOrBlob(file, targetIdx) {
      if (IS_LOCAL_API) {
        try {
          const url = `/api/upload-custom-media?slide=${targetIdx + 1}&filename=${encodeURIComponent(file.name)}`;
          const res = await fetch(url, { method: 'POST', body: file });
          if (res.ok) { const j = await res.json(); return { url: j.abs_url, kind: j.kind, persisted: true }; }
        } catch (e) {}
      }
      const isVid = /\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name);
      return { url: URL.createObjectURL(file), kind: isVid ? 'video' : 'image', persisted: false };
    }

    async function uploadSinglePcMedia(file) {
      if (!file) return;
      const up = await _uploadOneFileToServerOrBlob(file, cur);
      userOverrides.slides[String(cur)] = userOverrides.slides[String(cur)] || {};
      if (up.kind === 'video') {
        SLIDES[cur].customVideoUrl = up.url;
        if (up.persisted) userOverrides.slides[String(cur)].customVideoUrl = up.url;
        mediaMode = 'video';
      } else {
        SLIDES[cur].customFlowImageUrl = up.url;
        if (up.persisted) userOverrides.slides[String(cur)].customFlowImageUrl = up.url;
        mediaMode = 'flow_image';
      }
      await persistUserOverrides();
      closeModal('mediaReplaceModal');
      renderSlide();
      showToast('💻 Đã thay Media thành công cho Trang ' + (cur + 1));
    }

    async function restoreDefaultSlideMedia() {
      delete SLIDES[cur].customVideoUrl; delete SLIDES[cur].customImageUrl; delete SLIDES[cur].customFlowImageUrl;
      delete SLIDES[cur].external_url; delete SLIDES[cur].external_embed_url;
      if (userOverrides.slides) delete userOverrides.slides[String(cur)];
      await persistUserOverrides();
      mediaMode = 'video';
      closeModal('mediaReplaceModal');
      renderSlide();
      showToast('♻️ Đã khôi phục Media gốc Trang ' + (cur + 1));
    }

    function exportStandaloneHtml() {
      const blob = new Blob(['<!DOCTYPE html>\n' + document.documentElement.outerHTML], { type: 'text/html;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'KTCSxAI-Quyen-Nang-Thai-Do-Song-Va-xAI-4D.html';
      a.click();
    }

    // LỒNG TIẾNG YOUTUBE
    function openDubStudioModal() {
      const s = SLIDES[cur];
      const info = document.getElementById('dubSlideInfo');
      if (info) info.textContent = `Trang ${String(cur + 1).padStart(2, '0')} • ${s.raw_title} • Giọng ${voiceGender === 'female' ? 'Hoài My (Nữ)' : 'Nam Minh (Nam)'} • ${dubSpeed}x`;
      const ed = document.getElementById('dubScriptEditor');
      if (ed) ed.value = s.dubScript || s.script || '';
      openModal('dubStudioModal');
    }
    async function saveCustomDubScript() {
      const val = (document.getElementById('dubScriptEditor')?.value || '').trim();
      if (!val) return;
      SLIDES[cur].dubScript = val;
      userOverrides.slides[String(cur)] = userOverrides.slides[String(cur)] || {};
      userOverrides.slides[String(cur)].dubScript = val;
      await persistUserOverrides();
      renderSlide();
      showToast('💾 Đã lưu lời đọc mới cho Trang ' + (cur + 1));
    }
    async function fetchYtTranscriptForCurrentSlide() {
      const s = SLIDES[cur];
      const targetUrl = (s.external_url || s.youtube_url || '').trim();
      const prev = document.getElementById('ytSegmentsPreview');
      if (!targetUrl || !IS_LOCAL_API) {
        if (prev) prev.innerHTML = '💡 Mở bài giảng qua http://127.0.0.1:7892 để lấy phụ đề YouTube tự động.';
        return;
      }
      if (prev) prev.innerHTML = '⏳ Đang tải phụ đề tiếng Việt cho link...';
      try {
        const res = await fetch('/api/live-link-dub-script', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: targetUrl, slideTitle: s.raw_title, slideScript: s.dubScript || s.script })
        });
        const j = await res.json();
        const segs = j.segments || [];
        liveDubSegments = segs;
        if (!segs.length) { if (prev) prev.innerHTML = '⚠️ Video chưa có phụ đề công khai.'; return; }
        const ed = document.getElementById('dubScriptEditor');
        if (ed) ed.value = segs.map(x => x.text).join('\n\n');
        if (prev) prev.innerHTML = segs.map((x, i) => `<div style="padding:4px 0;border-bottom:1px dashed rgba(148,163,184,0.2);"><strong>[${i + 1}]</strong> ${escapeHtml(x.text)}</div>`).join('');
      } catch (e) { if (prev) prev.innerHTML = '⚠️ Không tải được phụ đề lúc này.'; }
    }
    async function startLiveYoutubeDubbing() {
      closeModal('dubStudioModal');
      const s = SLIDES[cur];
      const vidId = extractYtId(s.youtube_url);
      if (vidId && mediaMode !== 'youtube') { mediaMode = 'youtube'; renderSlide(); }
      const ytHost = document.getElementById('ytStageHost');
      if (vidId && ytHost && IS_HTTP) {
        ytHost.innerHTML = `<iframe id="ytActiveFrame" src="${YT_BRIDGE_URL}?v=${vidId}&autoplay=1&vol=0" style="width:100%;height:100%;border:0;" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
      }
      await dubAttachedLinkLive();
    }
    function downloadDubMp3() {
      const text = (document.getElementById('dubScriptEditor')?.value || SLIDES[cur].dubScript || SLIDES[cur].script || '').trim();
      if (!text || !IS_LOCAL_API) return;
      const preset = VOICE_EMOTIONS[voiceEmotion] || VOICE_EMOTIONS.inspiring;
      const vKey = voiceGender === 'female' ? 'hoaimy' : 'namminh';
      window.open(`/api/edge-tts?text=${encodeURIComponent(text.slice(0, 1400))}&voice=${vKey}&rate=${dubSpeed}&pitch=${encodeURIComponent(preset.pitch)}&download=1&filename=KTCSxAI_Trang${String(cur + 1).padStart(2, '0')}.mp3`, '_blank');
    }

    // TRANG CUỐI: BÀN CỜ CANVAS
    async function loadCanvasState() {
      try {
        const local = localStorage.getItem('ktcs_new_canvas_cards');
        if (local) canvasCards = JSON.parse(local);
      } catch (e) {}
      if ((!canvasCards || !canvasCards.length) && IS_LOCAL_API) {
        try {
          const r = await fetch('/api/load-canvas');
          const d = await r.json();
          if (d && Array.isArray(d.cards) && d.cards.length) canvasCards = d.cards;
        } catch (e) {}
      }
      if (!canvasCards || !canvasCards.length) canvasCards = JSON.parse(JSON.stringify(DEFAULT_CANVAS_CARDS));
    }
    async function saveCanvasState() {
      try { localStorage.setItem('ktcs_new_canvas_cards', JSON.stringify(canvasCards)); } catch (e) {}
      if (IS_LOCAL_API) {
        try {
          await fetch('/api/save-canvas', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cards: canvasCards, updatedAt: new Date().toISOString() })
          });
        } catch (e) {}
      }
    }
    function openVisualCanvasStudio() {
      canvasFocusMode = true;
      if (cur !== SLIDES.length - 1) goToSlide(SLIDES.length - 1);
      else renderSlide();
      showToast('🧩 Đã mở Bàn cờ Canvas 4 Trụ Cột ở trang cuối!');
    }
    function onCanvasColClick(ev, colId) {
      if (ev && ev.target.closest('.canvas-task-card, button, input, select')) return;
      selectedCanvasCol = colId;
      const sel = document.getElementById('newCanvasCardCol');
      if (sel) sel.value = colId;
      document.querySelectorAll('.canvas-col').forEach(el => el.classList.toggle('col-selected', el.dataset.colId === colId));
    }
    function addCanvasCard(colOverride = null) {
      const inp = document.getElementById('newCanvasCardText');
      const sel = document.getElementById('newCanvasCardCol');
      const txt = (inp?.value || '').trim();
      if (!txt) { showToast('💡 Hãy nhập nội dung rồi bấm Tạo Khối Chữ'); inp?.focus(); return; }
      const targetCol = colOverride || sel?.value || selectedCanvasCol || 'xai';
      canvasCards.push({ id: 'c_' + Date.now(), kind: 'text', col: targetCol, text: txt });
      inp.value = '';
      saveCanvasState(); renderCanvasBoard();
      showToast('✅ Đã thêm khối mới vào Bàn cờ Canvas!');
    }
    function openCanvasImgPicker(colId = null) {
      const target = colId || document.getElementById('newCanvasCardCol')?.value || selectedCanvasCol || 'xai';
      const sel = document.getElementById('imgPickerTargetCol');
      if (sel) sel.innerHTML = CANVAS_COLS.map(c => `<option value="${c.id}" ${c.id === target ? 'selected' : ''}>${c.title}</option>`).join('');
      renderImgPickerGrid(pickerImgKind);
      openModal('canvasImgPickerModal');
    }
    function renderImgPickerGrid(kind = 'flow') {
      pickerImgKind = kind;
      const grid = document.getElementById('canvasImgPickerGrid');
      if (!grid) return;
      grid.innerHTML = SLIDES.map((s, idx) => {
        const src = kind === 'flow' ? (s.image_flow_webp || s.image_flow || s.image) : (s.image_webp || s.image);
        return `<div class="picker-thumb-item" onclick="pickSlideImgForCanvas(${idx}, '${kind}')"><img src="${src}" loading="lazy" alt="" /><span>Trang ${String(idx + 1).padStart(2, '0')}: ${escapeHtml(s.raw_title.slice(0, 44))}</span></div>`;
      }).join('');
    }
    function pickSlideImgForCanvas(slideIdx, kind) {
      const s = SLIDES[slideIdx];
      if (!s) return;
      const col = document.getElementById('imgPickerTargetCol')?.value || selectedCanvasCol || 'xai';
      const note = (document.getElementById('imgPickerNoteInput')?.value || '').trim();
      const src = kind === 'flow' ? (s.image_flow_webp || s.image_flow || s.image) : (s.image_webp || s.image);
      canvasCards.push({ id: 'img_' + Date.now(), kind: 'image', col, text: note || s.raw_title, imgSrc: src, slideRef: slideIdx + 1 });
      if (document.getElementById('imgPickerNoteInput')) document.getElementById('imgPickerNoteInput').value = '';
      saveCanvasState(); closeModal('canvasImgPickerModal'); renderCanvasBoard();
    }
    async function uploadPcImgForCanvas(file) {
      if (!file) return;
      const col = document.getElementById('imgPickerTargetCol')?.value || selectedCanvasCol || 'xai';
      const note = (document.getElementById('imgPickerNoteInput')?.value || '').trim() || file.name;
      const up = await _uploadOneFileToServerOrBlob(file, SLIDES.length - 1);
      canvasCards.push({ id: 'pc_' + Date.now(), kind: 'image', col, text: note, imgSrc: up.url });
      saveCanvasState(); closeModal('canvasImgPickerModal'); renderCanvasBoard();
    }
    function openCanvasSketchPad(colId = null) {
      const target = colId || document.getElementById('newCanvasCardCol')?.value || selectedCanvasCol || 'xai';
      const sel = document.getElementById('sketchTargetCol');
      if (sel) sel.innerHTML = CANVAS_COLS.map(c => `<option value="${c.id}" ${c.id === target ? 'selected' : ''}>${c.title}</option>`).join('');
      openModal('canvasSketchModal');
      setTimeout(initSketchPad, 60);
    }
    function setSketchColor(col) { sketchColor = col; }
    function initSketchPad() {
      const pad = document.getElementById('canvasSketchPad');
      if (!pad || sketchPadInited) return;
      sketchPadInited = true;
      const ctx = pad.getContext('2d');
      let skDrawing = false;
      const getPos = e => {
        const r = pad.getBoundingClientRect();
        return { x: (e.clientX - r.left) * (pad.width / r.width), y: (e.clientY - r.top) * (pad.height / r.height) };
      };
      pad.addEventListener('pointerdown', e => { skDrawing = true; const pt = getPos(e); ctx.beginPath(); ctx.moveTo(pt.x, pt.y); });
      pad.addEventListener('pointermove', e => {
        if (!skDrawing) return;
        const pt = getPos(e); ctx.strokeStyle = sketchColor; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.lineTo(pt.x, pt.y); ctx.stroke();
      });
      window.addEventListener('pointerup', () => { skDrawing = false; });
      clearSketchPad();
    }
    function clearSketchPad() {
      const pad = document.getElementById('canvasSketchPad');
      if (!pad) return;
      const ctx = pad.getContext('2d');
      ctx.fillStyle = '#071229'; ctx.fillRect(0, 0, pad.width, pad.height);
      ctx.strokeStyle = 'rgba(148,163,184,0.16)'; ctx.lineWidth = 1;
      for (let x = 30; x < pad.width; x += 30) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, pad.height); ctx.stroke(); }
      for (let y = 30; y < pad.height; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pad.width, y); ctx.stroke(); }
    }
    function commitSketchToCanvas() {
      const pad = document.getElementById('canvasSketchPad');
      if (!pad) return;
      const col = document.getElementById('sketchTargetCol')?.value || selectedCanvasCol || 'xai';
      const cap = (document.getElementById('sketchCaptionInput')?.value || '').trim() || 'Sơ đồ phác thảo tay cá nhân';
      canvasCards.push({ id: 'sk_' + Date.now(), kind: 'sketch', col, text: cap, sketchDataUrl: pad.toDataURL('image/png') });
      if (document.getElementById('sketchCaptionInput')) document.getElementById('sketchCaptionInput').value = '';
      saveCanvasState(); closeModal('canvasSketchModal'); renderCanvasBoard();
    }
    function editCanvasCard(id) {
      const c = canvasCards.find(x => x.id === id);
      if (!c) return;
      const next = prompt('Chỉnh sửa ghi chú khối việc:', c.text);
      if (next && next.trim()) { c.text = next.trim(); saveCanvasState(); renderCanvasBoard(); }
    }
    function deleteCanvasCard(id) { canvasCards = canvasCards.filter(x => x.id !== id); saveCanvasState(); renderCanvasBoard(); }
    function moveCanvasCardCol(id, targetCol) {
      const c = canvasCards.find(x => x.id === id);
      if (!c) return;
      c.col = targetCol; saveCanvasState(); renderCanvasBoard();
    }
    function resetCanvasDemo() {
      canvasCards = JSON.parse(JSON.stringify(DEFAULT_CANVAS_CARDS));
      saveCanvasState(); renderCanvasBoard();
      showToast('🔄 Đã khôi phục bộ thẻ Bàn cờ Canvas mẫu');
    }
    function renderCanvasBoard() {
      const host = document.getElementById('canvasColumnsHost');
      if (!host) return;
      const counts = { text: 0, image: 0, sketch: 0 };
      canvasCards.forEach(c => { counts[c.kind || 'text'] = (counts[c.kind || 'text'] || 0) + 1; });
      const statsEl = document.getElementById('canvasStatsCounter');
      if (statsEl) statsEl.textContent = `📊 Khối đang có: ${counts.text || 0} Chữ • ${counts.image || 0} Ảnh • ${counts.sketch || 0} Vẽ Tay`;
      host.innerHTML = CANVAS_COLS.map((col, colIdx) => {
        const items = canvasCards.filter(c => c.col === col.id);
        const cardsHtml = items.map(c => {
          const prevCol = CANVAS_COLS[(colIdx - 1 + CANVAS_COLS.length) % CANVAS_COLS.length].id;
          const nextCol = CANVAS_COLS[(colIdx + 1) % CANVAS_COLS.length].id;
          const k = c.kind || 'text';
          const badge = k === 'sketch' ? '🎨 Bản Vẽ Tay' : (k === 'image' ? '🖼️ Ảnh Minh Họa' : '📝 Khối Chữ');
          const mediaHtml = (k === 'sketch' && c.sketchDataUrl)
            ? `<img class="canvas-card-media" src="${c.sketchDataUrl}" alt="" />`
            : ((k === 'image' && c.imgSrc) ? `<img class="canvas-card-media" src="${c.imgSrc}" alt="" />` : '');
          return `
            <div class="canvas-task-card" draggable="true" data-card-id="${c.id}" ondragstart="onCanvasDragStart(event, '${c.id}')">
              <div class="canvas-card-badge"><span>${badge}</span><span>⋮⋮ Kéo</span></div>
              ${mediaHtml}
              <div class="canvas-card-text">${lockOrphanWords(escapeHtml(c.text))}</div>
              <div class="canvas-card-actions">
                <div style="display:flex;gap:3px;">
                  <button class="mini-icon-btn" onclick="moveCanvasCardCol('${c.id}', '${prevCol}')">◀</button>
                  <button class="mini-icon-btn" onclick="moveCanvasCardCol('${c.id}', '${nextCol}')">▶</button>
                </div>
                <div style="display:flex;gap:3px;">
                  <button class="mini-icon-btn" onclick="editCanvasCard('${c.id}')">✏️</button>
                  <button class="mini-icon-btn" onclick="deleteCanvasCard('${c.id}')">🗑️</button>
                </div>
              </div>
            </div>`;
        }).join('');
        return `
          <div class="canvas-col ${selectedCanvasCol === col.id ? 'col-selected' : ''}" data-col-id="${col.id}"
               onclick="onCanvasColClick(event, '${col.id}')"
               ondragover="event.preventDefault();this.classList.add('drag-over')"
               ondragleave="this.classList.remove('drag-over')"
               ondrop="onCanvasDrop(event, '${col.id}')">
            <div class="canvas-col-title"><span>${col.title}</span><span>(${items.length})</span></div>
            ${cardsHtml}
            <div class="canvas-col-add-zone" onclick="event.stopPropagation();onCanvasColClick(event, '${col.id}')">＋ Chạm chọn cột này</div>
          </div>`;
      }).join('');
    }
    function onCanvasDragStart(ev, cardId) { draggedCardId = cardId; try { ev.dataTransfer.setData('text/plain', cardId); } catch (e) {} }
    function onCanvasDrop(ev, colId) {
      ev.preventDefault(); ev.currentTarget.classList.remove('drag-over');
      const cid = draggedCardId || (ev.dataTransfer && ev.dataTransfer.getData('text/plain'));
      if (cid) { moveCanvasCardCol(cid, colId); showToast('🧩 Đã chuyển khối sang cột mới!'); }
      draggedCardId = null;
    }
    function buildAntigravityCommand() {
      const grouped = CANVAS_COLS.map(col => {
        const items = canvasCards.filter(c => c.col === col.id);
        const lines = items.map((it, i) => `   ${i + 1}. ${it.text}`).join('\n');
        return `### ${col.title}\n${lines || '   (Chưa có khối việc)'}`;
      }).join('\n\n');
      return `# KẾ HOẠCH HÀNH ĐỘNG KTCSxAI — THÂN • TÂM • CHUYỂN HÓA & xAI\n` +
        `- Người hướng dẫn: Tuấn Tử Tế (chương trình Kiến Tạo Cuộc Sống ích Ây ai cho học viên 38–58 tuổi)\n\n` + grouped;
    }
    async function sendCanvasToAntigravity() {
      const cmd = buildAntigravityCommand();
      const sketches = canvasCards.filter(c => c.kind === 'sketch' && c.sketchDataUrl).map(c => ({ id: c.id, col: c.col, caption: c.text, dataUrl: c.sketchDataUrl }));
      if (navigator.clipboard) { try { await navigator.clipboard.writeText(cmd); } catch (e) {} }
      const preview = document.getElementById('agPromptPreview');
      if (preview) preview.value = cmd;
      const notice = document.getElementById('agLaunchNotice');
      if (notice) notice.textContent = '✅ Đã sao chép kế hoạch Bàn cờ Canvas vào Clipboard!';
      if (IS_LOCAL_API) {
        try {
          const resp = await fetch('/api/open-antigravity', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: cmd, sketches })
          });
          const data = await resp.json();
          if (data.final_prompt && preview) preview.value = data.final_prompt;
        } catch (e) {}
      }
      openModal('agModal');
    }
    function copyAgPromptAgain() {
      const txt = document.getElementById('agPromptPreview')?.value || '';
      if (txt) copyTextToClipboard(txt, '📋 Đã sao chép lại lệnh giao việc!');
    }
    function downloadAgMarkdown() {
      const txt = document.getElementById('agPromptPreview')?.value || buildAntigravityCommand();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([txt], { type: 'text/markdown;charset=utf-8' }));
      a.download = 'KTCSxAI_Ban_Co_Canvas_Ke_Hoach.md';
      a.click();
    }

    // HỆ THỐNG ÂM THANH & PHÁO HOA / PHÁO KIM TUYẾT / PHÁO NỔ / CÁNH SEN / MƯA SAO 60FPS
    function getSfxCtx() {
      sfxCtx = sfxCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (sfxCtx.state === 'suspended') sfxCtx.resume().catch(() => {});
      return sfxCtx;
    }
    function playNoiseBurst(ctx, startAt, dur, freq, q, vol) {
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass'; flt.frequency.value = freq; flt.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, startAt);
      g.gain.exponentialRampToValueAtTime(0.0008, startAt + dur);
      src.connect(flt); flt.connect(g); g.connect(ctx.destination);
      src.start(startAt);
    }
    function playProceduralSfx(kind = 'open') {
      if (!sfxEnabled) return;
      try {
        const ctx = getSfxCtx();
        const now = ctx.currentTime;
        const tone = (f0, f1, dt, dur, type = 'triangle', vol = 0.055) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = type;
          o.frequency.setValueAtTime(f0, now + dt);
          if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), now + dt + dur);
          g.gain.setValueAtTime(0.001, now + dt);
          g.gain.linearRampToValueAtTime(vol, now + dt + 0.018);
          g.gain.exponentialRampToValueAtTime(0.0005, now + dt + dur);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + dt); o.stop(now + dt + dur + 0.03);
        };
        if (kind === 'swap') {
          tone(340, 560, 0, 0.11, 'sine', 0.05);
          tone(580, 420, 0.07, 0.12, 'triangle', 0.05);
        } else if (kind === 'highlight') {
          [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, f, i * 0.038, 0.45, 'triangle', 0.055));
        } else if (kind === 'fireworks') {
          tone(280, 920, 0.0, 0.22, 'sine', 0.04);
          playNoiseBurst(ctx, now + 0.22, 0.36, 950, 0.9, 0.16);
          playNoiseBurst(ctx, now + 0.36, 0.28, 1750, 1.2, 0.10);
          [523.25, 783.99, 1046.5].forEach((f, i) => tone(f, f, 0.24 + i * 0.05, 0.38, 'triangle', 0.045));
        } else if (kind === 'firecrackers') {
          [0, 0.07, 0.13, 0.20, 0.26, 0.35].forEach((dt, idx) => {
            playNoiseBurst(ctx, now + dt, idx === 5 ? 0.24 : 0.09, idx === 5 ? 650 : 2200, 1.4, idx === 5 ? 0.22 : 0.14);
          });
          tone(110, 45, 0.35, 0.18, 'sine', 0.11);
        } else if (kind === 'confetti') {
          playNoiseBurst(ctx, now, 0.16, 1500, 0.8, 0.12);
          [587.33, 739.99, 880, 1174.66].forEach((f, i) => tone(f, f, i * 0.042, 0.34, 'sine', 0.055));
        } else if (kind === 'lotus') {
          [216, 432, 648, 864].forEach((f, i) => tone(f, f * 0.998, i * 0.04, 0.72, 'sine', 0.042));
        } else if (kind === 'stars') {
          [659.25, 783.99, 987.77, 1318.5, 1567.98].forEach((f, i) => tone(f, f, i * 0.048, 0.36, 'sine', 0.048));
        } else {
          tone(440, 660, 0, 0.12, 'sine', 0.045);
          tone(660, 880, 0.05, 0.24, 'triangle', 0.04);
        }
      } catch (e) {}
    }

    function playFlipSfx(preset = 'harp', celebratory = false) {
      if (celebratory) {
        const fxP = getSlideFxPreset(cur);
        playProceduralSfx(fxP);
      } else {
        const mapP = { harp: 'open', chime: 'lotus', crystal: 'stars', sfxFireworks: 'fireworks', sfxConfetti: 'confetti', sfxFirecrackers: 'firecrackers', sfxLotus: 'lotus', sfxStars: 'stars', sfxHighlight: 'highlight' };
        playProceduralSfx(mapP[preset] || 'open');
      }
    }

    const fxParts = [];
    let fxAnimRunning = false;
    function ensureFxLoop() {
      if (fxAnimRunning) return;
      const cv = document.getElementById('fxOverlayCanvas');
      if (!cv) return;
      const resizeFx = () => { cv.width = window.innerWidth; cv.height = window.innerHeight; };
      if (!cv._boundResize) { resizeFx(); window.addEventListener('resize', resizeFx); cv._boundResize = true; }
      fxAnimRunning = true;
      const ctx = cv.getContext('2d');
      function frame() {
        ctx.clearRect(0, 0, cv.width, cv.height);
        for (let i = fxParts.length - 1; i >= 0; i--) {
          const p = fxParts[i];
          p.life--;
          if (p.life <= 0) { fxParts.splice(i, 1); continue; }
          p.vx *= (p.drag || 0.975);
          p.vy = p.vy * (p.drag || 0.975) + (p.g || 0.16);
          p.x += p.vx;
          p.y += p.vy;
          p.rot = (p.rot || 0) + (p.vr || 0);
          const alpha = Math.max(0, Math.min(1, p.life / (p.maxLife * 0.45)));
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.col;
          if (p.shape === 'ribbon') {
            const w = p.size * 1.4, h = p.size * 0.62 * Math.cos(p.life * 0.25);
            ctx.fillRect(-w / 2, -h / 2, w, Math.max(2, Math.abs(h)));
          } else if (p.shape === 'petal') {
            ctx.beginPath();
            ctx.ellipse(0, 0, p.size * 0.95, p.size * 0.45, 0, 0, Math.PI * 2);
            ctx.fill();
          } else if (p.shape === 'star') {
            ctx.shadowColor = p.col; ctx.shadowBlur = 10;
            ctx.beginPath();
            for (let k = 0; k < 5; k++) {
              const a = (k * 4 * Math.PI) / 5 - Math.PI / 2;
              ctx.lineTo(Math.cos(a) * p.size, Math.sin(a) * p.size);
            }
            ctx.closePath(); ctx.fill();
          } else {
            ctx.shadowColor = p.col; ctx.shadowBlur = 12;
            ctx.beginPath(); ctx.arc(0, 0, p.size, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        }
        if (fxParts.length > 0) requestAnimationFrame(frame);
        else { fxAnimRunning = false; ctx.clearRect(0, 0, cv.width, cv.height); }
      }
      requestAnimationFrame(frame);
    }

    function launchCanvasCelebration(fxType = 'confetti', cx = window.innerWidth * 0.5, cy = window.innerHeight * 0.45) {
      const fx = fxType || 'confetti';
      const addP = (opts) => fxParts.push({ x: cx, y: cy, drag: 0.97, g: 0.15, rot: 0, vr: 0, ...opts });
      if (fx === 'fireworks') {
        const cols = ['#fde047', '#38bdf8', '#f43f5e', '#34d399', '#c084fc', '#fb923c'];
        const centers = [[cx, cy], [cx - 170, cy - 75], [cx + 170, cy - 65]];
        centers.forEach(([bx, by], ci) => {
          const c = cols[(ci * 2) % cols.length];
          for (let i = 0; i < 34; i++) {
            const ang = (Math.PI * 2 * i) / 34 + (Math.random() - 0.5) * 0.15;
            const spd = 2.8 + Math.random() * 6.5;
            addP({ x: bx, y: by, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 1.2, size: 2.8 + Math.random() * 2.5, col: i % 3 === 0 ? '#ffffff' : cols[(i + ci) % cols.length], life: 52 + Math.random() * 24, maxLife: 76, g: 0.11, drag: 0.96, shape: 'dot' });
          }
        });
      } else if (fx === 'firecrackers') {
        const cols = ['#ef4444', '#fde047', '#fb923c', '#dc2626', '#fef08a'];
        for (let b = 0; b < 3; b++) {
          const ox = cx + (b - 1) * 95;
          const oy = cy + (b % 2 === 0 ? -25 : 25);
          for (let i = 0; i < 28; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 3.5 + Math.random() * 8.0;
            addP({ x: ox, y: oy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, size: 3.5 + Math.random() * 4, col: cols[i % cols.length], life: 36 + Math.random() * 20, maxLife: 56, g: 0.24, drag: 0.94, shape: i % 2 === 0 ? 'ribbon' : 'dot', vr: (Math.random() - 0.5) * 0.4 });
          }
        }
      } else if (fx === 'confetti') {
        const cols = ['#f5c451', '#ef4444', '#34d399', '#38bdf8', '#f472b6', '#ffffff'];
        for (let i = 0; i < 65; i++) {
          const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
          const spd = 4 + Math.random() * 8;
          addP({ x: cx + (Math.random() - 0.5) * 80, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, size: 6 + Math.random() * 5, col: cols[i % cols.length], life: 68 + Math.random() * 32, maxLife: 100, g: 0.17, drag: 0.982, shape: 'ribbon', vr: (Math.random() - 0.5) * 0.3 });
        }
      } else if (fx === 'lotus') {
        const cols = ['#f9a8d4', '#fbcfe8', '#fde68a', '#6ee7b7', '#ffffff'];
        for (let i = 0; i < 36; i++) {
          addP({ x: cx + (Math.random() - 0.5) * 320, y: cy + 50, vx: (Math.random() - 0.5) * 2.2, vy: -1.6 - Math.random() * 3.0, size: 6 + Math.random() * 5, col: cols[i % cols.length], life: 68 + Math.random() * 26, maxLife: 94, g: -0.02, drag: 0.99, shape: 'petal', vr: (Math.random() - 0.5) * 0.12 });
        }
      } else {
        const cols = ['#fde047', '#fef08a', '#38bdf8', '#ffffff'];
        for (let i = 0; i < 40; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 2.5 + Math.random() * 6.5;
          addP({ x: cx, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 0.8, size: 5 + Math.random() * 5, col: cols[i % cols.length], life: 56 + Math.random() * 26, maxLife: 82, g: 0.08, drag: 0.97, shape: 'star', vr: (Math.random() - 0.5) * 0.25 });
        }
      }
      ensureFxLoop();
    }

    function triggerSlideCelebration(targetEl = null) {
      const fx = getSlideFxPreset(cur);
      let cx = window.innerWidth * 0.55, cy = window.innerHeight * 0.45;
      if (targetEl && targetEl.getBoundingClientRect) {
        const r = targetEl.getBoundingClientRect();
        cx = r.left + r.width / 2;
        cy = r.top + r.height / 2;
      }
      launchCanvasCelebration(fx, cx, cy);
      playProceduralSfx(fx);
      if (targetEl) burstCardConfetti(targetEl, SLIDES[cur]?.confetti_emojis || ['✨', '🎆', '🪷']);
      const labels = { fireworks: '🎆 Pháo Hoa Rực Sáng', confetti: '🎊 Pháo Kim Tuyết Lấp Lánh', firecrackers: '🧨 Pháo Nổ Khí Phách', lotus: '🪷 Cánh Sen & Chuông Thiền', stars: '✨ Mưa Sao Ánh Sáng' };
      showToast('🎉 Hiệu ứng: ' + (labels[fx] || fx));
    }

    function openCardSpotlight(origIdx) {
      const s = SLIDES[cur];
      if (!s || !s.cards || !s.cards[origIdx]) return;
      spotlightOrigIdx = origIdx;
      spotlightFlipped = false;
      renderSpotlightStage();
      openModal('cardSpotlightModal');
      playProceduralSfx('highlight');
      launchCanvasCelebration(getSlideFxPreset(cur), window.innerWidth / 2, window.innerHeight / 2);
    }
    function renderSpotlightStage() {
      const s = SLIDES[cur];
      const c = s?.cards?.[spotlightOrigIdx];
      const m = s?.cards_meta?.[spotlightOrigIdx] || {};
      if (!c) return;
      document.getElementById('spotBadge').textContent = (m.role_badge || `Thẻ ${spotlightOrigIdx + 1}`);
      document.getElementById('spotEra').textContent = s.historical_era || '';
      const host = document.getElementById('spotFaceHost');
      const btn = document.getElementById('btnSpotFlip');
      const hint = document.getElementById('spotHintTxt');
      if (spotlightFlipped) {
        host.className = 'spotlight-face-box back';
        host.innerHTML = `${m.after_emoji || '🌟'} &nbsp; ${c.after}`;
        if (btn) btn.textContent = '◀ Xem Mặt Trước (Thử Thách)';
        if (hint) hint.textContent = '✨ Đang mở mặt Chuyển Hóa KTCSxAI';
      } else {
        host.className = 'spotlight-face-box front';
        host.innerHTML = `${m.before_emoji || '🌑'} &nbsp; ${c.before}`;
        if (btn) btn.textContent = '🔄 Lật Mặt Chuyển Hóa';
        if (hint) hint.textContent = '📌 Bấm Lật Mặt để kích hoạt chuyển hóa';
      }
    }
    function toggleSpotlightSide() {
      spotlightFlipped = !spotlightFlipped;
      renderSpotlightStage();
      const fx = getSlideFxPreset(cur);
      playProceduralSfx(spotlightFlipped ? fx : 'open');
      if (spotlightFlipped) launchCanvasCelebration(fx, window.innerWidth / 2, window.innerHeight * 0.45);
    }
    function stepSpotlightCard(delta) {
      const len = (SLIDES[cur]?.cards || []).length || 3;
      spotlightOrigIdx = (spotlightOrigIdx + delta + len) % len;
      spotlightFlipped = false;
      playProceduralSfx('swap');
      renderSpotlightStage();
    }
    function speakSpotlightCard() {
      const c = SLIDES[cur]?.cards?.[spotlightOrigIdx];
      if (!c) return;
      const txt = stripHtmlForPlain(spotlightFlipped ? c.after : c.before);
      const token = ++window.KTCSAudioLock.token;
      window.KTCSAudioLock._speakTextWithBestEngine(txt, token, () => {});
    }

    function burstCardConfetti(cardEl, emojis) {
      const rect = cardEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      const list = Array.isArray(emojis) && emojis.length ? emojis : ['✨', '🪷', '🌸', '🌟', '💛'];
      for (let i = 0; i < 10; i++) {
        const p = document.createElement('span');
        p.className = 'ktcs-confetti-piece';
        p.textContent = list[i % list.length];
        p.style.left = (cx + (Math.random() - 0.5) * 40) + 'px';
        p.style.top = (cy + (Math.random() - 0.5) * 24) + 'px';
        p.style.setProperty('--dx', Math.round((Math.random() - 0.5) * 260) + 'px');
        p.style.setProperty('--dy', Math.round(-70 - Math.random() * 140) + 'px');
        p.style.setProperty('--rot', Math.round((Math.random() - 0.5) * 320) + 'deg');
        document.body.appendChild(p);
        setTimeout(() => p.remove(), 1300);
      }
    }
    function toggleFlipSfx(btn) {
      sfxEnabled = !sfxEnabled;
      if (btn) btn.textContent = sfxEnabled ? '🔊 Âm Hiệu Ứng: BẬT' : '🔇 Âm Hiệu Ứng: TẮT';
      if (sfxEnabled) playProceduralSfx('open');
    }
    function attach4DCardHandlers(slideConfetti) {
      document.querySelectorAll('#slideContainer .flip-card-4d').forEach(card => {
        const sfxPreset = card.dataset.sfx || 'harp';
        const doFlip = () => {
          const isNowFlipped = card.classList.toggle('flipped');
          const r = card.getBoundingClientRect();
          const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          const cardFx = card.dataset.fx || getSlideFxPreset(cur);
          if (isNowFlipped) {
            playProceduralSfx(cardFx);
            launchCanvasCelebration(cardFx, cx, cy);
            burstCardConfetti(card, slideConfetti);
          } else {
            playFlipSfx(sfxPreset, false);
          }
        };
        card.addEventListener('pointermove', e => {
          const r = card.getBoundingClientRect();
          const px = Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1)));
          const py = Math.max(0, Math.min(1, (e.clientY - r.top) / (r.height || 1)));
          card.classList.add('tilting');
          card.style.setProperty('--rx', ((0.5 - py) * 10).toFixed(2) + 'deg');
          card.style.setProperty('--ry', ((px - 0.5) * 12).toFixed(2) + 'deg');
          card.style.setProperty('--tz', '10px');
          card.style.setProperty('--sx', Math.round(px * 100) + '%');
          card.style.setProperty('--sy', Math.round(py * 100) + '%');
        });
        card.addEventListener('pointerleave', () => {
          card.classList.remove('tilting');
          card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); card.style.setProperty('--tz', '0px');
        });
        card.addEventListener('click', e => {
          if (e.target.closest('button, select, input, .card-pos-actions')) return;
          doFlip();
        });
        card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doFlip(); } });
      });
    }
    function flipAllCards4D() {
      const cards = document.querySelectorAll('#slideContainer .flip-card-4d');
      const emojis = SLIDES[cur]?.confetti_emojis || ['✨', '🌟', '🪷'];
      const fx = getSlideFxPreset(cur);
      cards.forEach((c, idx) => setTimeout(() => {
        const fl = c.classList.toggle('flipped');
        if (fl && idx === 0) {
          playProceduralSfx(fx);
          launchCanvasCelebration(fx, window.innerWidth * 0.65, window.innerHeight * 0.55);
        }
        if (fl) burstCardConfetti(c, emojis);
      }, idx * 120));
    }

    // MEDIA RENDERER
    function renderMediaBox(s) {
      if (mediaMode === 'video') {
        const posterUrl = s.customFlowImageUrl || s.image_flow_webp || s.image_webp;
        return `<video id="activeFlowVideo" class="flow-mp4-player" src="${s.customVideoUrl || s.video}" poster="${posterUrl}" controls playsinline muted preload="auto"></video>`;
      }
      if (mediaMode === 'youtube') {
        const vidId = extractYtId(s.youtube_url);
        if (!vidId) return `<div style="padding:24px;color:#fff;text-align:center;">Chưa có link YouTube — bấm Đổi Media để dán link mới</div>`;
        const thumb = `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`;
        const durMin = Math.floor((s.youtube_duration_sec || 0) / 60);
        const durSec = String((s.youtube_duration_sec || 0) % 60).padStart(2, '0');
        return `
          <div id="ytStageHost" class="yt-preview-card" onclick="playYouTubeEmbed('${vidId}')">
            <img src="${thumb}" alt="${escapeHtml(s.youtube_title || s.raw_title)}" />
            <div class="yt-play-overlay">
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <span style="background:#dc2626;color:#fff;font-size:0.74rem;font-weight:800;padding:3px 9px;border-radius:999px;">▶ YOUTUBE TIẾNG VIỆT • ${durMin}:${durSec}</span>
                <span style="background:rgba(0,0,0,0.75);color:#fde047;font-size:0.74rem;font-weight:700;padding:3px 9px;border-radius:999px;">${(s.youtube_views || 0).toLocaleString('vi-VN')} lượt xem</span>
              </div>
              <button class="yt-center-btn" type="button">▶</button>
              <div>
                <div style="color:#fff;font-weight:800;font-size:0.9rem;margin-bottom:5px;">${escapeHtml(s.youtube_title || s.raw_title)}</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;" onclick="event.stopPropagation()">
                  <button class="btn-top btn-speak" onclick="playYouTubeEmbed('${vidId}')">▶ Phát Video Ngay</button>
                  <button class="btn-top btn-dub" onclick="startLiveYoutubeDubbing()">🇻🇳 Lồng Tiếng Việt</button>
                  <button class="btn-top btn-flow" onclick="copyCurrentYtLink()">📋 Copy Link</button>
                </div>
              </div>
            </div>
          </div>`;
      }
      if (mediaMode === 'external') {
        const ext = s.external_embed_url || s.external_url || '';
        if (!ext) {
          return `<div style="padding:26px;text-align:center;color:#e2e8f0;"><p style="font-weight:800;margin-bottom:10px;">🔗 Chưa gắn Link ngoài</p><button class="btn-top btn-dub" onclick="openMediaReplaceModal()">🔄 Dán Link Mới Ngay</button></div>`;
        }
        return `<div style="position:relative;width:100%;height:100%;background:#020612;"><iframe src="${ext}" style="width:100%;height:100%;border:0;" allowfullscreen></iframe></div>`;
      }
      const imgSrc = mediaMode === 'flow_image' ? (s.customFlowImageUrl || s.image_flow_webp || s.image_flow) : (s.customImageUrl || s.image_webp || s.image);
      return `<div class="pdf-4d-stage"><img class="pdf-living-img" src="${imgSrc}" alt="${escapeHtml(s.raw_title)}" /><div class="cinema-light-sweep"></div></div>`;
    }

    function playYouTubeEmbed(vidId) {
      if (typeof window.ktcsStopMediaCycle === 'function') window.ktcsStopMediaCycle('youtube-play');
      window.KTCSAudioLock.activateYouTubeOnly();
      const host = document.getElementById('ytStageHost');
      if (!host) return;
      const s = SLIDES[cur] || {};
      const st = Number(s.ytStart || 0);
      const en = Number(s.ytEnd || 0);
      const qsTime = (st > 0 ? `&start=${st}` : '') + (en > st ? `&end=${en}` : '');
      const curSpd = (typeof window.ktcsVideoSpeed === 'number' && window.ktcsVideoSpeed >= 0.25) ? window.ktcsVideoSpeed : 0.25;
      const src = IS_HTTP
        ? `${YT_BRIDGE_URL}?v=${vidId}&autoplay=1&vol=90&rate=${curSpd}${qsTime}`
        : `https://www.youtube-nocookie.com/embed/${vidId}?autoplay=1&rel=0&enablejsapi=1${qsTime}`;
      host.onclick = null;
      host.innerHTML = `<iframe id="ytActiveFrame" src="${src}" style="width:100%;height:100%;border:0;" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
    }
    function copyCurrentYtLink() {
      const s = SLIDES[cur];
      const url = s?.external_url || s?.youtube_url || '';
      if (url) copyTextToClipboard(url, '📋 Đã sao chép link video!');
    }
    const KTCS_LAYER_KEYS = ['video', 'flow_image', 'image', 'youtube'];
    function renderMediaLayerOnly(layerOrMode) {
      const resolved = (typeof layerOrMode === 'number')
        ? (KTCS_LAYER_KEYS[layerOrMode] || 'video')
        : (layerOrMode || 'video');
      mediaMode = resolved;
      const s = SLIDES[cur];
      if (!s) return;

      // 1. CHỈ cập nhật duy nhất khung hiển thị media (#leftVisualBox) — SẠCH 100%, KHÔNG thanh nổi che đỉnh hình!
      const leftBox = document.getElementById('leftVisualBox');
      if (leftBox) {
        leftBox.innerHTML = `
          <button type="button" id="btnMediaArrowPrev" class="media-edge-nav media-edge-prev" onclick="event.stopPropagation();prevSlide()" ${cur === 0 ? 'disabled' : ''}>‹</button>
          <button type="button" id="btnMediaArrowNext" class="media-edge-nav media-edge-next" onclick="event.stopPropagation();nextSlide()" ${cur === SLIDES.length - 1 ? 'disabled' : ''}>›</button>
          ${renderMediaBox(s)}
        `;
        const vid = document.getElementById('activeFlowVideo');
        if (vid) {
          const spd = (typeof window.ktcsVideoSpeed === 'number') ? window.ktcsVideoSpeed : 0.25;
          vid.muted = true;
          vid.defaultMuted = true;
          vid.volume = 0;
          vid.defaultPlaybackRate = spd;
          vid.playbackRate = spd;
          vid.addEventListener('play', () => {
            if (window.KTCSAudioLock.internalChange) return;
            if (window.KTCSAudioLock.videoMutedByUser || vid.muted || vid.volume === 0) { vid.muted = true; vid.volume = 0; }
            else { window.KTCSAudioLock.stopNarration(false); window.KTCSAudioLock.mode = 'video'; }
            window.KTCSAudioLock.updateUI();
          });
        }
      }

      // 2. CHỈ cập nhật trạng thái sáng/tối của 4 nút chỉ báo lớp
      if (typeof window.ktcsSyncCycleUI === 'function') window.ktcsSyncCycleUI();
    }
    window.renderMediaLayerOnly = renderMediaLayerOnly;

    function setMediaMode(mode, opts) {
      const isManual = !(opts && opts.auto === true);
      if (isManual && typeof window.ktcsStopMediaCycle === 'function') {
        window.ktcsStopMediaCycle('manual-select');
      }
      renderMediaLayerOnly(mode);
      // Nếu đang đọc thuyết minh: tuyệt đối giữ nguyên giọng đang đọc, chỉ đảm bảo video nền tắt tiếng
      if (window.KTCSAudioLock && (window.KTCSAudioLock.speaking || window.KTCSAudioLock.liveDubbing)) {
        const v = document.getElementById('activeFlowVideo');
        if (v) { v.muted = true; v.volume = 0; }
        window.KTCSAudioLock.silenceAllIframes(!window.KTCSAudioLock.liveDubbing);
      }
    }
    async function dubAttachedLinkLive() {
      const s = SLIDES[cur];
      const url = (s?.external_url || s?.youtube_url || '').trim();
      if (IS_HTTP) {
        try {
          const res = await fetch('/api/live-link-dub-script', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url, slideTitle: s.raw_title, slideScript: s.dubScript || s.script })
          });
          if (res.ok) {
            const j = await res.json();
            if (Array.isArray(j.segments) && j.segments.length) {
              await window.KTCSAudioLock.startLiveDubContinuation(j.segments);
              return;
            }
          }
        } catch (e) {}
      }
      await window.KTCSAudioLock.startLiveDubContinuation(s.dubScript || s.script);
    }
    function setVideoPlaybackSpeed(spd, btn) {
      document.querySelectorAll('.vid-spd-btn').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');
      const v = document.getElementById('activeFlowVideo');
      if (v) {
        v.playbackRate = spd;
        if (!window.KTCSAudioLock.videoMutedByUser) window.KTCSAudioLock.activateVideoOnly(v);
        else { v.muted = true; v.volume = 0; v.play().catch(() => {}); }
      }
      document.querySelectorAll('iframe').forEach(f => { try { f.contentWindow.postMessage({ type: 'setPlaybackRate', rate: spd }, '*'); } catch (e) {} });
    }
    function toggleScriptExpand() { scriptExpanded = !scriptExpanded; document.getElementById('inlineScriptPanel')?.classList.toggle('open', scriptExpanded); }
    function toggleCanvasFullscreenMode() { canvasFocusMode = !canvasFocusMode; renderSlide(); }

    // RENDER SLIDE
    function renderSlide(opts = {}) {
      const s = SLIDES[cur];
      const box = document.getElementById('slideContainer');
      const isLast = cur === SLIDES.length - 1;
      const effCardMode = resolvedCardModeForSlide(cur);
      const slideFx = getSlideFxPreset(cur);
      const bulletsHtml = (s.bullets || []).map((b, bi) => `<div class="bullet-item" data-line-idx="${bi}" onclick="toggleLineCompleted(this)" title="Bấm đánh dấu xong & sao chép dòng">${lockOrphanWords(b)}</div>`).join('');
      const metaList = Array.isArray(s.cards_meta) ? s.cards_meta : [];
      const order = getCardOrderForSlide(cur);
      const preserveStates = Array.isArray(opts.preserveFlipStates) ? opts.preserveFlipStates : null;

      const cardsHtml = order.map((origIdx, posIdx) => {
        const c = (s.cards || [])[origIdx];
        if (!c) return '';
        const m = metaList[origIdx] || {};
        const bEmoji = m.before_emoji || '🌑';
        const aEmoji = m.after_emoji || '🌟';
        const badge = m.role_badge || ('Thẻ ' + (origIdx + 1));
        const flipCls = m.flip_style || ['flip-gold-h', 'flip-jade-v', 'flip-prism-d'][origIdx % 3];
        const sfxPreset = m.sfx_preset || ['harp', 'chime', 'crystal'][origIdx % 3];
        const cardFx = m.fx_effect || slideFx;
        const thumbUrl = s.customFlowImageUrl || s.image_flow_webp || s.image_webp || '';
        const isFlippedCls = (preserveStates && preserveStates[posIdx]) ? ' flipped' : '';
        const enterCls = opts.keepFlipOrder ? '' : ' card-enter';
        const enterDelay = opts.keepFlipOrder ? '' : `style="animation-delay:${posIdx * 90}ms"`;
        return `
          <div class="flip-card-4d ${flipCls}${isFlippedCls}${enterCls}" ${enterDelay}
               draggable="true" data-orig-idx="${origIdx}" data-pos-idx="${posIdx}"
               data-sfx="${sfxPreset}" data-fx="${cardFx}" tabindex="0"
               ondragstart="onCardDragStart(event, ${posIdx})"
               ondragover="event.preventDefault();this.classList.add('card-drag-over')"
               ondragleave="this.classList.remove('card-drag-over')"
               ondrop="onCardDrop(event, ${posIdx})">
            <div class="flip-card-4d-inner">
              <div class="flip-face flip-front">
                <div class="flip-top-row">
                  <span class="flip-pill">${posIdx + 1}. ${escapeHtml(badge)}</span>
                  <div class="card-pos-actions" onclick="event.stopPropagation()">
                    <button type="button" class="card-act-btn" onclick="moveCardOrder(${posIdx}, -1)" title="Đổi vị trí sang trái">◀</button>
                    <button type="button" class="card-act-btn" onclick="moveCardOrder(${posIdx}, 1)" title="Đổi vị trí sang phải">▶</button>
                    <button type="button" class="card-act-btn" onclick="openCardSpotlight(${origIdx})" title="Phóng to nổi bật thẻ">🔎</button>
                    <span class="flip-emoji-badge">${bEmoji}</span>
                  </div>
                </div>
                <div class="flip-card-text">${lockOrphanWords(c.before)}</div>
                <div class="flip-card-hint">
                  <span>✨ Chạm chuyển / Kéo đổi chỗ</span>
                  ${thumbUrl ? `<img class="flip-micro-thumb" src="${thumbUrl}" alt="" />` : ''}
                </div>
              </div>
              <div class="flip-face flip-back">
                <div class="flip-top-row">
                  <span class="flip-pill">${posIdx + 1}. 🌟 Chuyển Hóa</span>
                  <div class="card-pos-actions" onclick="event.stopPropagation()">
                    <button type="button" class="card-act-btn" onclick="moveCardOrder(${posIdx}, -1)" title="Đổi vị trí sang trái">◀</button>
                    <button type="button" class="card-act-btn" onclick="moveCardOrder(${posIdx}, 1)" title="Đổi vị trí sang phải">▶</button>
                    <button type="button" class="card-act-btn" onclick="openCardSpotlight(${origIdx})" title="Phóng to nổi bật thẻ">🔎</button>
                    <span class="flip-emoji-badge">${aEmoji}</span>
                  </div>
                </div>
                <div class="flip-card-text">${lockOrphanWords(c.after)}</div>
                <div class="flip-card-hint">
                  <span>✅ ${escapeHtml(badge)}</span>
                  ${thumbUrl ? `<img class="flip-micro-thumb" src="${thumbUrl}" alt="" />` : ''}
                </div>
              </div>
            </div>
          </div>`;
      }).join('');

      const canvasHtml = isLast ? `
        <div id="canvasWorkspace" class="canvas-workspace active" data-expanded="${canvasFocusMode ? '1' : '0'}" style="margin-top:6px;">
          <div class="canvas-guide-strip">
            <span>🧩 BÀN CỜ CANVAS 4 TRỤ CỘT: 1️⃣ Tạo khối chữ / ảnh / vẽ tay → 2️⃣ Kéo thả giữa 4 cột → 3️⃣ Xuất kế hoạch</span>
            <span id="canvasStatsCounter" style="color:var(--accent-cyan);"></span>
          </div>
          <div class="canvas-toolbar">
            <input type="text" id="newCanvasCardText" class="canvas-input" onkeydown="if(event.key==='Enter') addCanvasCard()" placeholder="Viết mục hành động thực tế (Enter để tạo khối ngay)..." />
            <select id="newCanvasCardCol" class="hud-select" style="max-width:205px;">
              ${CANVAS_COLS.map(c => `<option value="${c.id}" ${c.id === selectedCanvasCol ? 'selected' : ''}>${c.title}</option>`).join('')}
            </select>
            <button class="btn-top btn-speak" onclick="addCanvasCard()">✍️ Tạo Khối Chữ</button>
            <button class="btn-top btn-dub" onclick="openCanvasImgPicker()">🖼️ Ảnh Minh Họa</button>
            <button class="btn-top btn-draw" onclick="openCanvasSketchPad()">🎨 Vẽ Thành Khối</button>
            <button class="btn-top btn-flow" onclick="resetCanvasDemo()">🔄 Mẫu</button>
            <button class="btn-top btn-council" id="btnExpandCanvas" onclick="toggleCanvasFullscreenMode()">${canvasFocusMode ? '◧ Xem Kèm Thẻ' : '⛶ Toàn Khung Canvas'}</button>
          </div>
          <div id="canvasColumnsHost" class="canvas-columns-grid"></div>
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding-top:2px;">
            <span style="font-size:0.86rem;font-weight:700;color:var(--accent-cyan);">💡 Bấm ➕ Thêm Trang trên thanh trên cùng bất cứ lúc nào — Bàn cờ Canvas luôn tự giữ ở trang cuối!</span>
            <button class="btn-antigravity-hero" onclick="sendCanvasToAntigravity()">🚀 TỔNG HỢP BÀN CỜ CANVAS &amp; GIAO VIỆC</button>
          </div>
        </div>` : '';

      const curLinkShown = s.external_url || s.youtube_url || '';
      const buildLeftBoxInner = sl => `
        <button type="button" id="btnMediaArrowPrev" class="media-edge-nav media-edge-prev" onclick="event.stopPropagation();prevSlide()" ${cur === 0 ? 'disabled' : ''}>‹</button>
        <button type="button" id="btnMediaArrowNext" class="media-edge-nav media-edge-next" onclick="event.stopPropagation();nextSlide()" ${cur === SLIDES.length - 1 ? 'disabled' : ''}>›</button>
        ${renderMediaBox(sl)}
      `;

      const fsVisualEl = document.fullscreenElement && document.fullscreenElement.id === 'leftVisualBox' ? document.fullscreenElement : null;
      if (fsVisualEl) {
        fsVisualEl.innerHTML = buildLeftBoxInner(s);
      } else {
        box.innerHTML = `
          <div class="slide-header">
            <div>
              <div class="slide-tag">${lockOrphanWords(s.tag)}</div>
              ${s.historical_era ? `<div class="slide-era-pill">🏛️ Mốc Lịch Sử: ${lockOrphanWords(escapeHtml(s.historical_era))}</div>` : ''}
              <h1 class="slide-title">${lockOrphanWords(s.title)}</h1>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <button type="button" class="nav-btn" id="btnSlideCopyText" onclick="copyCurrentSlideText()">📋 Copy Trang</button>
              <button type="button" class="nav-btn" id="btnSlideEditText" onclick="openTextEditorModal('current')">✏️ Sửa Chữ</button>
              <div id="slideAudioStatusBadge" class="audio-pill-badge">🔒 KTCSAudioLock: Sẵn sàng</div>
            </div>
          </div>

          <div class="slide-body-grid ${cardsOnLeft ? 'swapped-cols' : ''}">
            <div class="left-visual-col" id="leftVisualCol" style="${isLast && canvasFocusMode ? 'display:none;' : ''}">
              <div class="left-visual-box" id="leftVisualBox">${buildLeftBoxInner(s)}</div>
              <div class="video-toolbar-dock ktcs-single-dock" id="ktcsSingleVideoDock">
                <div class="dock-group-left">
                  <div class="vid-speed-slider-wrap" title="Kéo chỉnh tốc độ Video & YouTube (0.25x – 1.5x)">
                    <input type="range" id="vidSpeedRange" min="0.25" max="1.5" step="0.05" value="${(window.ktcsVideoSpeed || 0.25).toFixed(2)}" oninput="ktcsSetVideoSpeed(this.value)" onchange="ktcsSetVideoSpeed(this.value)" />
                    <span id="vidSpeedVal">${(window.ktcsVideoSpeed || 0.25).toFixed(2)}x</span>
                  </div>
                  <button type="button" class="nav-btn" id="btnCycleToggle" onclick="ktcsToggleMediaCycle()" title="Chạy / Dừng luân phiên 4 lớp Media">⏹</button>
                </div>
                <div class="dock-group-center" id="cycleLayerDots">
                  <button type="button" class="nav-btn cycle-dot-btn" data-layer="video" onclick="setMediaMode('video')">🎬 Video</button>
                  <button type="button" class="nav-btn cycle-dot-btn" data-layer="flow_image" onclick="setMediaMode('flow_image')">🖼️ Điện ảnh</button>
                  <button type="button" class="nav-btn cycle-dot-btn" data-layer="image" onclick="setMediaMode('image')">🎨 Vẽ tay</button>
                  <button type="button" class="nav-btn cycle-dot-btn" data-layer="youtube" onclick="setMediaMode('youtube')">▶️ YouTube</button>
                  <button type="button" class="nav-btn dock-icon-btn" data-layer="external" onclick="setMediaMode('external')" title="Mở Link Ngoài">🔗</button>
                  <button type="button" class="nav-btn dock-icon-btn" onclick="openMediaReplaceModal()" title="Đổi Media nguồn">🔄</button>
                </div>
                <div class="dock-group-right">
                  <button type="button" class="nav-btn dock-nav-btn" onclick="prevSlide()" ${cur === 0 ? 'disabled' : ''} title="Trang trước">◀</button>
                  <span id="dockPageNum" class="dock-page-badge">${String(cur + 1).padStart(2, '0')}/${SLIDES.length}</span>
                  <button type="button" class="nav-btn dock-nav-btn" onclick="nextSlide()" ${cur === SLIDES.length - 1 ? 'disabled' : ''} title="Trang sau">▶</button>
                  <button type="button" class="nav-btn dock-icon-btn" onclick="toggleVisualFullscreen()" title="Phóng lớn khung Media 16:9">⛶</button>
                </div>
              </div>
              <div id="underVideoCardsSlot" class="under-video-cards-slot"></div>
            </div>

            <div class="stage-splitter" id="stageSplitter" style="${isLast && canvasFocusMode ? 'display:none;' : ''}" title="Kéo trái/phải để đổi tỷ lệ khung"></div>

            <div class="right-content-box" id="rightContentBox">
              <div id="rightStandardPanel" style="${isLast && canvasFocusMode ? 'display:none;' : 'display:flex;flex-direction:column;gap:10px;' + (isLast ? '' : 'flex:1;')}">
                ${isLast ? `<button class="btn-antigravity-hero" style="padding:8px 14px;" onclick="openVisualCanvasStudio()">🧩 MỞ TOÀN KHUNG BÀN CỜ CANVAS 4 TRỤ CỘT</button>` : ''}
                <div class="quote-banner">💬 ${lockOrphanWords(s.quote)}</div>
                <div class="bullet-list">${bulletsHtml}</div>

                <div class="script-audio-box">
                  <div class="audio-bar-top">
                    <div style="display:flex;align-items:center;gap:6px;">
                      <div class="soundwave-bar" id="inlineSoundwave"><i></i><i></i><i></i><i></i><i></i></div>
                      <button id="btnInlineSpeakToggle" class="mini-icon-btn" style="background:var(--accent-secondary);color:#fff;border:none;padding:4px 10px;" onclick="toggleNarrationCurrent()">▶ Nghe Thuyết Minh</button><span class="ktcs-voice-badge" id="voiceGenderBadgeInline" style="font-size:12px;font-weight:800;padding:3px 9px;border-radius:999px;border:1px solid #38bdf8;background:rgba(15,23,42,0.85);color:#bae6fd;cursor:pointer;" onclick="setVoiceGender(window.ktcsVoiceGender===\'nu\'?\'nam\':\'nu\')" title="Bấm đổi nhanh Giọng Nam / Giọng Nữ">👨 Giọng Nam</span>
                      <button class="mini-icon-btn" onclick="window.KTCSAudioLock.manualStopAll()" title="Dừng hẳn & đặt lại về đầu">⏹</button>
                      <button class="mini-icon-btn" onclick="dubAttachedLinkLive()">🇻🇳 Thuyết Minh Link</button>
                    </div>
                    <div class="audio-progress-track" onclick="seekNarrationTrack(event)" title="Bấm vào thanh để tua thuyết minh">
                      <div class="audio-progress-fill" id="inlineAudioFill"></div>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;">
                      <span id="inlineAudioTime" style="font-size:0.78rem;font-weight:700;">00:00 / 00:00</span>
                      <button class="mini-icon-btn" onclick="toggleScriptExpand()">📜 Lời Đọc ▾</button>
                    </div>
                  </div>
                  <div id="inlineScriptPanel" class="script-expand-text ${scriptExpanded ? 'open' : ''}">
                    ${escapeHtml(s.dubScript || s.script)}
                  </div>
                </div>

                <div class="flip-section-head">
                  <span>✨ 3 THẺ CHUYỂN HÓA</span>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
                    <select id="inlineCardModeSelect" class="hud-select" style="padding:3px 7px;font-size:0.74rem;" onchange="setCardTransitionMode(this.value)">
                      <option value="auto" ${cardTransitionMode === 'auto' ? 'selected' : ''}>✨ Tự Động Hợp Nội Dung</option>
                      <option value="flip3d" ${cardTransitionMode === 'flip3d' ? 'selected' : ''}>🔄 Lật 3D Hoàng Kim</option>
                      <option value="slide-x" ${cardTransitionMode === 'slide-x' ? 'selected' : ''}>↔️ Trượt Ngang Slide</option>
                      <option value="slide-y" ${cardTransitionMode === 'slide-y' ? 'selected' : ''}>↕️ Trượt Dọc Slide</option>
                      <option value="zoom" ${cardTransitionMode === 'zoom' ? 'selected' : ''}>🔎 Phóng To Nổi Bật</option>
                      <option value="shrink" ${cardTransitionMode === 'shrink' ? 'selected' : ''}>🫥 Thu Nhỏ – Bung Mở</option>
                      <option value="curtain" ${cardTransitionMode === 'curtain' ? 'selected' : ''}>🎭 Xoay &amp; Mở Rèm</option>
                      <option value="halo" ${cardTransitionMode === 'halo' ? 'selected' : ''}>🌟 Nổi Bật Hào Quang</option>
                    </select>
                    <select id="inlineFxModeSelect" class="hud-select" style="padding:3px 7px;font-size:0.74rem;" onchange="setFxMode(this.value)">
                      <option value="auto" ${fxMode === 'auto' ? 'selected' : ''}>🎇 Pháo: Tự Động</option>
                      <option value="fireworks" ${fxMode === 'fireworks' ? 'selected' : ''}>🎆 Pháo Hoa</option>
                      <option value="confetti" ${fxMode === 'confetti' ? 'selected' : ''}>🎊 Kim Tuyết</option>
                      <option value="firecrackers" ${fxMode === 'firecrackers' ? 'selected' : ''}>🧨 Pháo Nổ</option>
                      <option value="lotus" ${fxMode === 'lotus' ? 'selected' : ''}>🪷 Cánh Sen</option>
                      <option value="stars" ${fxMode === 'stars' ? 'selected' : ''}>✨ Mưa Sao</option>
                    </select>
                    <button class="nav-btn" id="btnCycleCardOrder" onclick="cycleCardOrder()" title="Xoay đổi vị trí 3 thẻ">🔀 Đổi Vị Trí Thẻ</button>
                    <button class="nav-btn" onclick="toggleSwapColumns()">⇄ Đảo Trái/Phải</button>
                    <button class="nav-btn" onclick="triggerSlideCelebration()">🎉 Pháo Hiệu Ứng</button>
                    <button class="nav-btn" onclick="toggleFlipSfx(this)">${sfxEnabled ? '🔊 Âm Thẻ: BẬT' : '🔇 Âm Thẻ: TẮT'}</button>
                    
                  </div>
                </div>
                <div class="flip-deck-grid card-mode-${effCardMode}">${cardsHtml}</div>
              </div>
              ${canvasHtml}
            </div>
          </div>`;
      }

      // Khôi phục vị trí tiến độ bar nếu vừa đổi media hoặc đảo cột khi đang tạm dừng/đọc
      const savedRatio = window.KTCSAudioLock.lastSlidePos[cur]?.ratio || 0;
      const fillEl = document.getElementById('inlineAudioFill');
      if (fillEl && savedRatio > 0) fillEl.style.width = Math.round(savedRatio * 100) + '%';

      const vid = document.getElementById('activeFlowVideo');
      if (vid) {
        vid.addEventListener('play', () => {
          if (window.KTCSAudioLock.internalChange) return;
          if (window.KTCSAudioLock.videoMutedByUser || vid.muted || vid.volume === 0) { vid.muted = true; vid.volume = 0; }
          else { window.KTCSAudioLock.stopNarration(false); window.KTCSAudioLock.mode = 'video'; }
          window.KTCSAudioLock.updateUI();
        });
        vid.addEventListener('volumechange', () => {
          if (window.KTCSAudioLock.internalChange) return;
          if (vid.muted || vid.volume === 0) {
            window.KTCSAudioLock.videoMutedByUser = true;
            if (window.KTCSAudioLock.mode === 'video') window.KTCSAudioLock.mode = 'idle';
          } else {
            window.KTCSAudioLock.videoMutedByUser = false;
            window.KTCSAudioLock.stopNarration(false);
            window.KTCSAudioLock.mode = 'video';
          }
          window.KTCSAudioLock.updateUI();
        });
      }

      setupSplitterDrag();
      attach4DCardHandlers(s.confetti_emojis);
      if (isLast) renderCanvasBoard();
      if (drawOpen && drawTool === 'magnifier') setTimeout(refreshMagnifierMirror, 40);

      const sel = document.getElementById('slideSelect');
      if (sel) sel.value = String(cur);
      document.querySelectorAll('.dot-item').forEach((d, idx) => d.classList.toggle('active', idx === cur));
      document.querySelectorAll('.thumb-slide-card').forEach((d, idx) => d.classList.toggle('active', idx === cur));
      const fullSub = s.dubScript || s.script || '';
      const tp = document.getElementById('teleprompterBox');
      if (tp) tp.textContent = '🎙️ ' + fullSub;
      if (!window.KTCSAudioLock.speaking && !window.KTCSAudioLock.liveDubbing) {
        updateKaraokeWords(fullSub, window.KTCSAudioLock.lastSlidePos[cur]?.ratio || 0);
      }
      const refEl = document.getElementById('councilSlideRef');
      if (refEl) refEl.textContent = `Trang ${String(cur + 1).padStart(2, '0')} / ${SLIDES.length} • ${s.raw_title}`;
      window.KTCSAudioLock.updateUI();
    }

    function goToSlide(idx) {
      window.KTCSAudioLock.stopNarration(true, false, true);
      window.KTCSAudioLock.muteAndPauseAllVideos(null, false);
      window.KTCSAudioLock.silenceAllIframes(true);
      clearDrawBoard(true);
      cur = Math.max(0, Math.min(SLIDES.length - 1, idx));
      renderSlide();
      if (autoReadOnSlideChange) {
        setTimeout(() => window.KTCSAudioLock.startNarration(cur, false, true), 40);
      }
    }
    function nextSlide() { if (cur < SLIDES.length - 1) goToSlide(cur + 1); }
    function prevSlide() { if (cur > 0) goToSlide(cur - 1); }
    function toggleFullscreen() { if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); else document.exitFullscreen().catch(() => {}); }
    function toggleVisualFullscreen() { const el = document.getElementById('leftVisualBox'); if (!el) return; if (!document.fullscreenElement) el.requestFullscreen().catch(() => {}); else document.exitFullscreen().catch(() => {}); }

    document.addEventListener('fullscreenchange', () => {
      const fsEl = document.fullscreenElement || document.body;
      ['drawCanvas', 'drawToolbar', 'laserDot', 'ktcsMagnifierLens', 'toastBox'].forEach(id => {
        const el = document.getElementById(id);
        if (el && el.parentElement !== fsEl) fsEl.appendChild(el);
      });
      if (typeof resizeDrawCanvas === 'function') resizeDrawCanvas();
      if (!document.fullscreenElement && typeof renderSlide === 'function') renderSlide();
    });

    function setupSplitterDrag() {
      const sp = document.getElementById('stageSplitter');
      if (!sp) return;
      try {
        const savedW = localStorage.getItem('ktcs_splitter_pct');
        if (savedW) document.documentElement.style.setProperty('--left-col-w', savedW);
      } catch (e) {}
      sp.onpointerdown = e => {
        e.preventDefault();
        const grid = document.querySelector('.slide-body-grid');
        if (!grid) return;
        try { sp.setPointerCapture(e.pointerId); } catch (err) {}
        document.body.style.userSelect = 'none';
        const isSwapped = grid.classList.contains('swapped-cols');
        const move = ev => {
          const rect = grid.getBoundingClientRect();
          const rawRatio = isSwapped
            ? ((rect.right - ev.clientX) / rect.width) * 100
            : ((ev.clientX - rect.left) / rect.width) * 100;
          const pct = Math.max(22, Math.min(78, rawRatio)).toFixed(1) + '%';
          document.documentElement.style.setProperty('--left-col-w', pct);
          try { localStorage.setItem('ktcs_splitter_pct', pct); } catch (err) {}
        };
        const up = ev => {
          document.body.style.userSelect = '';
          try { sp.releasePointerCapture(ev.pointerId); } catch (err) {}
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          window.removeEventListener('pointercancel', up);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
      };
    }
    function cycleLayoutPreset() {
      layoutPresetIdx = (layoutPresetIdx + 1) % LAYOUT_WIDTHS.length;
      const w = LAYOUT_WIDTHS[layoutPresetIdx];
      document.documentElement.style.setProperty('--left-col-w', w);
      showToast('◫ Tỷ lệ khung: ' + w);
    }
    function toggleThumbDrawer(force) {
      const dr = document.getElementById('thumbDrawer');
      if (!dr) return;
      if (typeof force === 'boolean') dr.classList.toggle('open', force);
      else dr.classList.toggle('open');
    }
    function openModal(id) { document.getElementById(id)?.classList.add('open'); }
    function closeModal(id) { document.getElementById(id)?.classList.remove('open'); }

    function toggleCouncilPip(force) {
      const pip = document.getElementById('councilPip');
      if (!pip) return;
      const show = typeof force === 'boolean' ? force : !pip.classList.contains('open');
      pip.classList.toggle('open', show);
      const ref = document.getElementById('councilSlideRef');
      if (ref) ref.textContent = `Trang ${String(cur + 1).padStart(2, '0')} / ${SLIDES.length} • ${SLIDES[cur].raw_title}`;
    }
    function quickAskCouncil(q) { const inp = document.getElementById('councilInput'); if (inp) inp.value = q; askCouncil(); }
    async function askCouncil() {
      const s = SLIDES[cur];
      const q = (document.getElementById('councilInput')?.value || '').trim() || 'Làm sao ứng dụng bài học này vào đời sống & công việc ngay hôm nay?';
      const out = document.getElementById('councilOutput');
      if (out) out.innerHTML = '⏳ Đang phân tích theo bối cảnh trang...';
      if (IS_LOCAL_API) {
        try {
          const res = await fetch('/api/ai-council', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ question: q, slideTitle: s.raw_title, slideScript: s.script })
          });
          if (res.ok) { const j = await res.json(); if (j.reply && out) { out.innerHTML = escapeHtml(j.reply).replace(/\n/g, '<br/>'); return; } }
        } catch (e) {}
      }
      if (out) {
        out.innerHTML = `<p style="margin-bottom:6px;color:#ffe9ad;"><strong>📌 Tuấn Tử Tế gợi ý (Trang ${cur + 1}):</strong> "${escapeHtml(q)}"</p><p>${escapeHtml(s.script)}</p>`;
      }
    }
    function searchCouncilWeb() { const q = (document.getElementById('councilInput')?.value || '').trim() || SLIDES[cur].raw_title; window.open('https://www.google.com/search?q=' + encodeURIComponent(q), '_blank'); }

    function openJournalModal() { renderJournalList(); openModal('journalModal'); }
    function renderJournalList() {
      const host = document.getElementById('journalListHost');
      if (!host) return;
      if (!journalEntries.length) { host.innerHTML = '<div style="opacity:0.75;padding:14px;text-align:center;">Chưa có dòng nhật ký nào — hãy ghi lại bước tiến Thân – Tâm – xAI đầu tiên của bạn hôm nay!</div>'; return; }
      host.innerHTML = journalEntries.slice().reverse().map(j => `
        <div style="background:var(--bg-bullet);border:1px solid var(--border-main);border-radius:12px;padding:10px 12px;">
          <div style="font-size:0.8rem;color:var(--accent-cyan);font-weight:800;margin-bottom:4px;">📅 ${escapeHtml(j.date)} • Trang ${String(j.slide || 1).padStart(2, '0')}</div>
          <div style="font-size:0.92rem;margin-bottom:3px;"><strong>🌿 Thân &amp; Từ Tâm:</strong> ${escapeHtml(j.body)}</div>
          <div style="font-size:0.92rem;"><strong>🤖 Ứng dụng xAI:</strong> ${escapeHtml(j.ai)}</div>
        </div>`).join('');
    }
    async function addJournalEntry() {
      const b = (document.getElementById('jBodyInput')?.value || '').trim();
      const a = (document.getElementById('jAiInput')?.value || '').trim();
      if (!b && !a) { showToast('💡 Hãy nhập ít nhất một ghi nhận hôm nay'); return; }
      journalEntries.push({ date: new Date().toLocaleString('vi-VN'), slide: cur + 1, body: b || '(Hoàn thành nhịp chăm Thân)', ai: a || '(Ứng dụng xAI nhẹ nhàng)' });
      userOverrides.journal = journalEntries;
      await persistUserOverrides();
      document.getElementById('jBodyInput').value = ''; document.getElementById('jAiInput').value = '';
      renderJournalList(); showToast('📓 Đã lưu dấu ấn vào Nhật Ký!');
    }
    function exportJournalMarkdown() {
      const md = '# NHẬT KÝ KTCSxAI — TUẤN TỬ TẾ\n\n' + journalEntries.map((j, i) => `## Ngày ${i + 1} (${j.date})\n- Thân & Từ Tâm: ${j.body}\n- Ứng dụng xAI: ${j.ai}\n`).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' })); a.download = 'KTCSxAI_Nhat_Ky.md'; a.click();
    }

    function toggleZenBgm() {
      bgmOn = !bgmOn;
      document.getElementById('btnBgm')?.classList.toggle('active', bgmOn);
      if (bgmOn) {
        try {
          bgmCtx = bgmCtx || new (window.AudioContext || window.webkitAudioContext)();
          const playNote = () => {
            if (!bgmOn) return;
            const t = bgmCtx.currentTime;
            [216, 324, 432].forEach(freq => {
              const o = bgmCtx.createOscillator(), g = bgmCtx.createGain();
              o.type = 'sine'; o.frequency.value = freq;
              g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.015, t + 1.2); g.gain.linearRampToValueAtTime(0, t + 4.4);
              o.connect(g); g.connect(bgmCtx.destination); o.start(t); o.stop(t + 4.5);
            });
          };
          playNote(); bgmTimer = setInterval(playNote, 4600);
          showToast('🎵 Đã bật nhạc nền thiền 432Hz');
        } catch (e) {}
      } else { clearInterval(bgmTimer); showToast('🔇 Đã tắt nhạc nền'); }
    }

    // KÍNH LÚP KÉO GIÃN CHU VI & BẢNG VẼ 4D
    let drawOpen = false, drawPassthrough = false, drawTool = 'pen', drawFx = 'normal';
    let drawing = false, startX = 0, startY = 0, snap = null, rainbowHue = 0;
    let drawHistory = [], redoHistory = [];
    let magZoom = 3.0, magDiameter = 240, lastMagX = Math.round(window.innerWidth / 2), lastMagY = Math.round(window.innerHeight / 2);

    function setMagnifierDiameter(val) {
      const n = Math.max(110, Math.min(420, parseInt(val, 10) || 240));
      magDiameter = n;
      document.documentElement.style.setProperty('--mag-size', n + 'px');
      const mCanvas = document.getElementById('magMediaCanvas');
      if (mCanvas) { mCanvas.width = n; mCanvas.height = n; }
      const sl = document.getElementById('magSizeSlider');
      if (sl && String(sl.value) !== String(n)) sl.value = String(n);
      const lbl = document.getElementById('magSizeLabel');
      if (lbl) lbl.textContent = n + 'px';
      if (drawOpen && drawTool === 'magnifier') updateMagnifierAt(lastMagX, lastMagY);
    }
    function openMagnifierQuick() {
      if (!drawOpen) toggleDrawBoard();
      setDrawTool('magnifier', document.getElementById('btnToolMagnifier'));
    }
    function refreshMagnifierMirror() {
      const mirror = document.getElementById('magDomMirror');
      const src = document.getElementById('slideContainer');
      if (!mirror || !src) return;
      const clone = src.cloneNode(true);
      clone.removeAttribute('id'); clone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
      clone.querySelectorAll('video, iframe').forEach(el => el.removeAttribute('src'));
      mirror.innerHTML = ''; mirror.appendChild(clone);
      const origRight = document.getElementById('rightContentBox');
      const cloneRight = clone.querySelector('.right-content-box');
      if (origRight && cloneRight) cloneRight.scrollTop = origRight.scrollTop;
    }
    function updateMagnifierAt(cx, cy) {
      const lens = document.getElementById('ktcsMagnifierLens');
      const mirror = document.getElementById('magDomMirror');
      const mCanvas = document.getElementById('magMediaCanvas');
      const src = document.getElementById('slideContainer');
      const zoomPill = document.getElementById('magZoomPill');
      if (!lens || !mirror || !src) return;
      lastMagX = cx; lastMagY = cy;
      const D = magDiameter, R = D / 2;
      document.documentElement.style.setProperty('--mag-size', D + 'px');
      lens.style.display = 'block';
      lens.style.left = Math.max(0, Math.min(window.innerWidth - D, cx - R)) + 'px';
      lens.style.top = Math.max(0, Math.min(window.innerHeight - D, cy - R)) + 'px';
      const sr = src.getBoundingClientRect();
      mirror.style.width = sr.width + 'px'; mirror.style.height = sr.height + 'px';
      mirror.style.transform = `scale(${magZoom})`;
      mirror.style.left = (R - (cx - sr.left) * magZoom) + 'px';
      mirror.style.top = (R - (cy - sr.top) * magZoom) + 'px';
      if (mCanvas) {
        if (mCanvas.width !== D) mCanvas.width = D;
        if (mCanvas.height !== D) mCanvas.height = D;
        const mCtx = mCanvas.getContext('2d');
        mCtx.clearRect(0, 0, D, D);
        const vid = document.getElementById('activeFlowVideo');
        if (vid && vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
          const vr = vid.getBoundingClientRect();
          if (cx >= vr.left && cx <= vr.right && cy >= vr.top && cy <= vr.bottom) {
            const sc = Math.max(vr.width / vid.videoWidth, vr.height / vid.videoHeight);
            const dw = vid.videoWidth * sc, dh = vid.videoHeight * sc;
            const ox = (vr.width - dw) / 2, oy = (vr.height - dh) / 2;
            const sx = (cx - vr.left - ox) / sc, sy = (cy - vr.top - oy) / sc;
            const cw = (D / magZoom) / sc, ch = (D / magZoom) / sc;
            try { mCtx.drawImage(vid, sx - cw / 2, sy - ch / 2, cw, ch, 0, 0, D, D); } catch (e) {}
          }
        }
        const dc = document.getElementById('drawCanvas');
        if (dc && dc.width > 0 && dc.height > 0) {
          const hv = R / magZoom;
          try { mCtx.drawImage(dc, cx - hv, cy - hv, hv * 2, hv * 2, 0, 0, D, D); } catch (e) {}
        }
      }
      if (zoomPill) zoomPill.textContent = `🔍 ${magZoom.toFixed(1)}x (${D}px) • Cuộn chuột / Kéo chu vi`;
    }
    function resizeDrawCanvas() {
      const c = document.getElementById('drawCanvas');
      if (!c) return;
      let saved = null;
      try { saved = c.getContext('2d').getImageData(0, 0, c.width, c.height); } catch (e) {}
      c.width = window.innerWidth; c.height = window.innerHeight;
      if (saved) try { c.getContext('2d').putImageData(saved, 0, 0); } catch (e) {}
    }
    function pushDrawSnapshot() {
      const c = document.getElementById('drawCanvas');
      if (!c || !c.width || !c.height) return;
      try { drawHistory.push(c.getContext('2d').getImageData(0, 0, c.width, c.height)); if (drawHistory.length > 25) drawHistory.shift(); redoHistory = []; } catch (e) {}
    }
    function drawUndo() {
      const c = document.getElementById('drawCanvas');
      if (!c || !drawHistory.length) return;
      const ctx = c.getContext('2d');
      try { redoHistory.push(ctx.getImageData(0, 0, c.width, c.height)); } catch (e) {}
      ctx.putImageData(drawHistory.pop(), 0, 0);
    }
    function drawRedo() {
      const c = document.getElementById('drawCanvas');
      if (!c || !redoHistory.length) return;
      const ctx = c.getContext('2d');
      try { drawHistory.push(ctx.getImageData(0, 0, c.width, c.height)); } catch (e) {}
      ctx.putImageData(redoHistory.pop(), 0, 0);
    }
    function toggleDrawBoard() {
      drawOpen = !drawOpen; drawPassthrough = false;
      document.getElementById('btnToggleDraw')?.classList.toggle('active', drawOpen);
      document.getElementById('drawCanvas')?.classList.toggle('active', drawOpen && !drawPassthrough);
      document.getElementById('drawToolbar')?.classList.toggle('open', drawOpen);
      const magWrap = document.getElementById('magSliderWrap');
      if (magWrap) magWrap.style.display = (drawOpen && drawTool === 'magnifier') ? 'inline-flex' : 'none';
      if (!drawOpen) {
        document.getElementById('laserDot').style.display = 'none';
        document.getElementById('ktcsMagnifierLens').style.display = 'none';
        const mm = document.getElementById('magDomMirror'); if (mm) mm.innerHTML = '';
      } else if (drawTool === 'magnifier') { refreshMagnifierMirror(); updateMagnifierAt(lastMagX, lastMagY); }
    }
    function toggleDrawCollapse() { document.getElementById('drawToolbar')?.classList.toggle('collapsed'); }
    function toggleDrawPassthrough() {
      drawPassthrough = !drawPassthrough;
      document.getElementById('btnDrawPassthrough')?.classList.toggle('active', drawPassthrough);
      document.getElementById('drawCanvas')?.classList.toggle('active', drawOpen && !drawPassthrough);
    }
    function setDrawTool(t, btn) {
      drawTool = t; drawPassthrough = false;
      document.getElementById('btnDrawPassthrough')?.classList.remove('active');
      document.getElementById('drawCanvas')?.classList.toggle('active', drawOpen);
      document.querySelectorAll('#drawToolbar .draw-tools-body .pill-btn').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');
      const magWrap = document.getElementById('magSliderWrap');
      if (magWrap) magWrap.style.display = (t === 'magnifier') ? 'inline-flex' : 'none';
      if (t !== 'laser') document.getElementById('laserDot').style.display = 'none';
      if (t === 'magnifier') { refreshMagnifierMirror(); if (drawOpen) updateMagnifierAt(lastMagX, lastMagY); showToast('🔍 Kính Lúp đã bật! Kéo thanh chu vi 110–420px hoặc cuộn chuột.'); }
      else { document.getElementById('ktcsMagnifierLens').style.display = 'none'; const mm = document.getElementById('magDomMirror'); if (mm) mm.innerHTML = ''; }
    }
    function clearDrawBoard(silent = false) {
      const c = document.getElementById('drawCanvas');
      if (!c) return;
      c.getContext('2d').clearRect(0, 0, c.width, c.height);
      drawHistory = []; redoHistory = [];
      if (!silent) showToast('🗑️ Đã xóa sạch nét vẽ');
    }
    function saveDrawPng() {
      const c = document.getElementById('drawCanvas'); if (!c) return;
      const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = `KTCSxAI_BangVe_Trang${String(cur + 1).padStart(2, '0')}.png`; a.click();
    }
    function makeDraggableEl(el, handle) {
      if (!el || !handle) return;
      handle.onpointerdown = e => {
        if (e.target.closest('button, select, input')) return;
        e.preventDefault();
        const r = el.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
        el.style.transform = 'none'; el.style.right = 'auto'; el.style.bottom = 'auto';
        const mv = ev => {
          el.style.left = Math.max(4, Math.min(window.innerWidth - 120, ev.clientX - ox)) + 'px';
          el.style.top = Math.max(4, Math.min(window.innerHeight - 60, ev.clientY - oy)) + 'px';
        };
        const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      };
    }
    function initDrawBoard() {
      const c = document.getElementById('drawCanvas'); if (!c) return;
      resizeDrawCanvas(); window.addEventListener('resize', resizeDrawCanvas);
      makeDraggableEl(document.getElementById('drawToolbar'), document.getElementById('drawToolbarHandle'));
      makeDraggableEl(document.getElementById('councilPip'), document.getElementById('councilPipHead'));
      const ctx = c.getContext('2d');
      const drawStarShape = (cx, cy, spikes, outerR, innerR) => {
        let rot = (Math.PI / 2) * 3, step = Math.PI / spikes;
        ctx.beginPath(); ctx.moveTo(cx, cy - outerR);
        for (let i = 0; i < spikes; i++) {
          ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR); rot += step;
          ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR); rot += step;
        }
        ctx.closePath(); ctx.stroke();
      };
      const drawArrowHead = (x1, y1, x2, y2, headLen = 16) => {
        const ang = Math.atan2(y2 - y1, x2 - x1);
        ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.lineTo(x2 - headLen * Math.cos(ang - Math.PI / 6), y2 - headLen * Math.sin(ang - Math.PI / 6));
        ctx.moveTo(x2, y2); ctx.lineTo(x2 - headLen * Math.cos(ang + Math.PI / 6), y2 - headLen * Math.sin(ang + Math.PI / 6));
      };
      c.addEventListener('pointerdown', e => {
        if (!drawOpen || drawPassthrough) return;
        if (drawTool === 'laser' || drawTool === 'magnifier') { drawing = true; return; }
        pushDrawSnapshot(); drawing = true; startX = e.clientX; startY = e.clientY;
        snap = ctx.getImageData(0, 0, c.width, c.height); ctx.beginPath(); ctx.moveTo(startX, startY);
      });
      c.addEventListener('pointermove', e => {
        if (!drawOpen || drawPassthrough) return;
        const laser = document.getElementById('laserDot');
        if (drawTool === 'laser') { laser.style.display = 'block'; laser.style.left = e.clientX + 'px'; laser.style.top = e.clientY + 'px'; return; }
        if (drawTool === 'magnifier') { updateMagnifierAt(e.clientX, e.clientY); return; }
        if (!drawing) return;
        const baseCol = document.getElementById('drawColorPick')?.value || '#f5c451';
        const baseW = parseInt(document.getElementById('drawWidthRange')?.value || '5', 10);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([]); ctx.shadowBlur = 0; ctx.globalAlpha = 1.0;
        if (drawTool === 'eraser') { ctx.globalCompositeOperation = 'destination-out'; ctx.lineWidth = Math.max(18, baseW * 3); ctx.lineTo(e.clientX, e.clientY); ctx.stroke(); return; }
        ctx.globalCompositeOperation = 'source-over';
        let strokeCol = baseCol;
        if (drawFx === 'rainbow') { rainbowHue = (rainbowHue + 9) % 360; strokeCol = `hsl(${rainbowHue}, 95%, 60%)`; }
        else if (drawFx === 'fire') { strokeCol = Math.random() > 0.4 ? '#fb923c' : '#fde047'; ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 14; }
        else if (drawFx === 'neon') { ctx.shadowColor = baseCol; ctx.shadowBlur = 18; }
        else if (drawFx === 'dash') { ctx.setLineDash([12, 8]); }
        ctx.strokeStyle = strokeCol; ctx.lineWidth = drawTool === 'highlighter' ? Math.max(16, baseW * 2.5) : baseW;
        if (drawTool === 'highlighter') ctx.globalAlpha = 0.34;
        if (drawTool === 'pen' || drawTool === 'highlighter') {
          ctx.lineTo(e.clientX, e.clientY); ctx.stroke();
          if (drawFx === 'stars' && Math.random() > 0.6) { ctx.fillStyle = '#fef08a'; ctx.font = 'bold 14px sans-serif'; ctx.fillText('✦', e.clientX + (Math.random() - 0.5) * 20, e.clientY + (Math.random() - 0.5) * 20); }
        } else {
          if (snap) ctx.putImageData(snap, 0, 0); ctx.beginPath();
          if (drawTool === 'line') { ctx.moveTo(startX, startY); ctx.lineTo(e.clientX, e.clientY); ctx.stroke(); }
          else if (drawTool === 'arrow') { drawArrowHead(startX, startY, e.clientX, e.clientY); ctx.stroke(); }
          else if (drawTool === 'circle') { ctx.ellipse((startX + e.clientX)/2, (startY + e.clientY)/2, Math.abs(e.clientX - startX)/2, Math.abs(e.clientY - startY)/2, 0, 0, Math.PI * 2); ctx.stroke(); }
          else if (drawTool === 'rect') { ctx.strokeRect(startX, startY, e.clientX - startX, e.clientY - startY); }
          else if (drawTool === 'star') { const rad = Math.hypot(e.clientX - startX, e.clientY - startY); drawStarShape(startX, startY, 5, rad, rad * 0.45); }
        }
      });
      c.addEventListener('wheel', e => {
        if (!drawOpen || drawTool !== 'magnifier') return;
        e.preventDefault();
        magZoom = Math.max(1.8, Math.min(4.5, +(magZoom + (e.deltaY < 0 ? 0.25 : -0.25)).toFixed(2)));
        updateMagnifierAt(e.clientX, e.clientY);
      }, { passive: false });
      window.addEventListener('pointerup', () => { drawing = false; snap = null; if (c) c.getContext('2d').globalAlpha = 1.0; });
    }

    function initParticles() {
      const c = document.getElementById('particleCanvas'); if (!c) return;
      const ctx = c.getContext('2d');
      const resize = () => { c.width = window.innerWidth; c.height = window.innerHeight; };
      resize(); window.addEventListener('resize', resize);
      const pts = Array.from({ length: 24 }, () => ({ x: Math.random() * c.width, y: Math.random() * c.height, r: 1 + Math.random() * 2, vx: (Math.random() - 0.5) * 0.25, vy: -0.16 - Math.random() * 0.25 }));
      function loop() {
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.fillStyle = 'rgba(245, 196, 81, 0.28)';
        pts.forEach(p => { p.x += p.vx; p.y += p.vy; if (p.y < 0) { p.y = c.height; p.x = Math.random() * c.width; } ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); });
        requestAnimationFrame(loop);
      }
      loop();
    }

    function refreshDeckNavigationUI() {
      const N = SLIDES.length;
      const badge = document.getElementById('ktcsDeckCountBadge');
      if (badge) badge.textContent = `🏛️ KTCSxAI • TUẤN TỬ TẾ • ${N} TRANG`;
      const thumbBtn = document.getElementById('btnThumbCount');
      if (thumbBtn) thumbBtn.textContent = `🗂️ ${N} Trang`;
      const drawerTitle = document.getElementById('thumbDrawerTitle');
      if (drawerTitle) drawerTitle.textContent = `🗂️ MỤC LỤC ${N} TRANG MỚI`;
      const allBtn = document.getElementById('btnSpeakAll');
      if (allBtn && !window.KTCSAudioLock.readingAll) allBtn.textContent = `▶️ Đọc Hết ${N} Trang`;

      const sel = document.getElementById('slideSelect');
      const dots = document.getElementById('dotsBar');
      const drawerGrid = document.getElementById('thumbDrawerGrid');
      if (sel) {
        sel.innerHTML = SLIDES.map((s, i) => `<option value="${i}">Trang ${String(i + 1).padStart(2, '0')}: ${escapeHtml((s.raw_title || '').slice(0, 34))}</option>`).join('');
        sel.value = String(cur);
      }
      if (dots) dots.innerHTML = SLIDES.map((_, i) => `<span class="dot-item ${i === cur ? 'active' : ''}" onclick="goToSlide(${i})" title="Trang ${i + 1}"></span>`).join('');
      if (drawerGrid) {
        drawerGrid.innerHTML = SLIDES.map((s, i) => `
          <div class="thumb-slide-card ${i === cur ? 'active' : ''}" onclick="goToSlide(${i});toggleThumbDrawer(false);">
            <img src="${s.customFlowImageUrl || s.image_flow_webp || s.image_webp || ''}" alt="" />
            <div>
              <div style="font-size:0.74rem;font-weight:900;color:var(--accent-cyan);">Trang ${String(i + 1).padStart(2, '0')}</div>
              <div style="font-size:0.8rem;font-weight:700;color:var(--text-main);line-height:1.3;">${escapeHtml((s.raw_title || '').slice(0, 52))}</div>
            </div>
          </div>`).join('');
      }
    }

    // COPY & EDIT TEXT + THÊM TRANG MỚI
    function stripHtmlForPlain(html) {
      const tmp = document.createElement('div'); tmp.innerHTML = String(html || '');
      return (tmp.textContent || tmp.innerText || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    }
    function formatBulletHtmlFromLine(line) {
      const clean = String(line || '').trim();
      if (!clean) return '';
      if (clean.includes('<strong>')) return lockOrphanWords(clean);
      const idx = clean.indexOf(':');
      if (idx > 0 && idx <= 42) return lockOrphanWords(`<strong>${escapeHtml(clean.slice(0, idx + 1))}</strong> ${escapeHtml(clean.slice(idx + 1).trim())}`);
      return lockOrphanWords(escapeHtml(clean));
    }
    async function copyTextToClipboard(text, okMsg) {
      const str = String(text || '');
      try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(str); showToast(okMsg || '📋 Đã copy!'); return true; } } catch (e) {}
      try {
        const ta = document.createElement('textarea'); ta.value = str; ta.style.position = 'fixed'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
        showToast(okMsg || '📋 Đã copy!'); return true;
      } catch (e) { return false; }
    }
    function formatSlideAsPlainText(idx) {
      const s = SLIDES[idx]; if (!s) return '';
      const num = String(idx + 1).padStart(2, '0');
      const bullets = (s.bullets || []).map(b => '- ' + stripHtmlForPlain(b)).join('\n');
      const cards = (s.cards || []).map((c, i) => `  Thẻ ${i + 1}: ${stripHtmlForPlain(c.before)} trở thành ${stripHtmlForPlain(c.after)}`).join('\n');
      return [`=== TRANG ${num} ===`, `Nhãn: ${stripHtmlForPlain(s.tag)}`, `Tiêu đề: ${stripHtmlForPlain(s.raw_title || s.title)}`, `Trích dẫn: ${stripHtmlForPlain(s.quote)}`, `Chú thích: ${stripHtmlForPlain(s.caption)}`, `Ý chính:\n${bullets}`, `Thẻ chuyển hóa:\n${cards}`, `Lời thuyết minh: ${stripHtmlForPlain(s.dubScript || s.script)}`].join('\n');
    }
    function formatAllSlidesAsPlainText() { return SLIDES.map((_, i) => formatSlideAsPlainText(i)).join('\n\n'); }
    function copyCurrentSlideText() { return copyTextToClipboard(formatSlideAsPlainText(cur), `📋 Đã copy Trang ${String(cur + 1).padStart(2, '0')}!`); }
    function copyAllSlidesText() { return copyTextToClipboard(formatAllSlidesAsPlainText(), `📚 Đã copy toàn bộ ${SLIDES.length} trang!`); }
    function downloadAllSlidesText() {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([formatAllSlidesAsPlainText()], { type: 'text/plain;charset=utf-8' }));
      a.download = `KTCSxAI_Noi_Dung_${SLIDES.length}_Trang.txt`; a.click();
    }
    function populateCurrentSlideEditor() {
      const s = SLIDES[cur]; if (!s) return;
      document.getElementById('edCurTag').value = stripHtmlForPlain(s.tag);
      document.getElementById('edCurTitle').value = stripHtmlForPlain(s.raw_title || s.title);
      document.getElementById('edCurQuote').value = stripHtmlForPlain(s.quote);
      document.getElementById('edCurCaption').value = stripHtmlForPlain(s.caption);
      document.getElementById('edCurBullets').value = (s.bullets || []).map(b => stripHtmlForPlain(b)).join('\n');
      for (let i = 0; i < 3; i++) {
        const c = (s.cards || [])[i] || { before: '', after: '' };
        document.getElementById(`edCurCard${i}Before`).value = stripHtmlForPlain(c.before);
        document.getElementById(`edCurCard${i}After`).value = stripHtmlForPlain(c.after);
      }
      document.getElementById('edCurScript').value = stripHtmlForPlain(s.dubScript || s.script);
    }
    function populateAllSlidesEditor() {
      const plainEl = document.getElementById('allSlidesPlainText');
      if (plainEl) plainEl.value = formatAllSlidesAsPlainText();
      const host = document.getElementById('allSlidesCardsEditorHost');
      if (!host) return;
      host.innerHTML = SLIDES.map((s, i) => `
        <div class="all-slides-edit-card" data-edit-slide-idx="${i}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong style="color:#fde047;font-size:0.88rem;">Trang ${String(i + 1).padStart(2, '0')}</strong>
            <div style="display:flex;gap:6px;">
              <button type="button" class="nav-btn" onclick="copyTextToClipboard(formatSlideAsPlainText(${i}), '📋 Đã copy Trang ${String(i + 1).padStart(2, '0')}')">📋 Copy</button>
              <button type="button" class="nav-btn" onclick="goToSlide(${i});closeModal('textEditorModal')">👁️ Mở Trang</button>
            </div>
          </div>
          <input type="text" class="canvas-input all-ed-title" value="${escapeHtml(stripHtmlForPlain(s.raw_title || s.title))}" />
          <input type="text" class="canvas-input all-ed-quote" value="${escapeHtml(stripHtmlForPlain(s.quote))}" />
          <textarea rows="2" class="canvas-input all-ed-bullets">${escapeHtml((s.bullets || []).map(b => stripHtmlForPlain(b)).join('\n'))}</textarea>
          <textarea rows="2" class="canvas-input all-ed-script">${escapeHtml(stripHtmlForPlain(s.dubScript || s.script))}</textarea>
        </div>`).join('');
    }
    function switchTextEditorTab(tabName) {
      const isCur = tabName !== 'all';
      document.getElementById('tabBtnEditCurrent')?.classList.toggle('active', isCur);
      document.getElementById('tabBtnEditAll')?.classList.toggle('active', !isCur);
      document.getElementById('tabPanelEditCurrent').style.display = isCur ? 'flex' : 'none';
      document.getElementById('tabPanelEditAll').style.display = isCur ? 'none' : 'flex';
      if (isCur) populateCurrentSlideEditor(); else populateAllSlidesEditor();
    }
    function openTextEditorModal(tabName = 'current') { switchTextEditorTab(tabName); openModal('textEditorModal'); }
    function _persistTextIntoSlide(idx, patch) {
      const s = SLIDES[idx]; if (!s) return;
      Object.assign(s, patch);
      userOverrides.slides = userOverrides.slides || {};
      userOverrides.slides[idx] = { ...(userOverrides.slides[idx] || {}), ...patch };
    }
    async function saveCurrentSlideTextEdits() {
      const tag = document.getElementById('edCurTag')?.value.trim() || SLIDES[cur].tag;
      const rawTitle = document.getElementById('edCurTitle')?.value.trim() || SLIDES[cur].raw_title;
      const quote = document.getElementById('edCurQuote')?.value.trim() || SLIDES[cur].quote;
      const caption = document.getElementById('edCurCaption')?.value.trim() || SLIDES[cur].caption;
      const bullets = (document.getElementById('edCurBullets')?.value || '').split(/\n+/).map(formatBulletHtmlFromLine).filter(Boolean);
      const cards = [0, 1, 2].map(i => ({
        before: lockOrphanWords(document.getElementById(`edCurCard${i}Before`)?.value.trim() || (SLIDES[cur].cards?.[i]?.before || '')),
        after: lockOrphanWords(document.getElementById(`edCurCard${i}After`)?.value.trim() || (SLIDES[cur].cards?.[i]?.after || ''))
      }));
      const scriptVal = document.getElementById('edCurScript')?.value.trim() || SLIDES[cur].script;
      _persistTextIntoSlide(cur, { tag: lockOrphanWords(tag), raw_title: rawTitle, title: lockOrphanWords(rawTitle), quote: lockOrphanWords(quote), caption: lockOrphanWords(caption), bullets: bullets.length ? bullets : SLIDES[cur].bullets, cards, script: scriptVal, dubScript: scriptVal });
      await persistUserOverrides(); refreshDeckNavigationUI(); renderSlide(); closeModal('textEditorModal');
      showToast(`💾 Đã lưu chỉnh sửa Trang ${String(cur + 1).padStart(2, '0')}!`);
    }
    async function resetCurrentSlideTextToDefault() {
      const orig = ORIGINAL_SLIDES_SNAPSHOT[cur]; if (!orig) return;
      const cp = JSON.parse(JSON.stringify(orig));
      ['tag', 'raw_title', 'title', 'quote', 'caption', 'bullets', 'cards', 'script', 'dubScript'].forEach(k => {
        SLIDES[cur][k] = cp[k];
        if (userOverrides.slides?.[cur]) delete userOverrides.slides[cur][k];
      });
      await persistUserOverrides(); populateCurrentSlideEditor(); refreshDeckNavigationUI(); renderSlide();
    }
    async function saveAllSlidesCardsEdits() {
      document.querySelectorAll('#allSlidesCardsEditorHost .all-slides-edit-card').forEach(card => {
        const i = parseInt(card.getAttribute('data-edit-slide-idx') || '-1', 10);
        if (isNaN(i) || !SLIDES[i]) return;
        const rawTitle = card.querySelector('.all-ed-title')?.value.trim() || SLIDES[i].raw_title;
        const quote = card.querySelector('.all-ed-quote')?.value.trim() || SLIDES[i].quote;
        const bullets = (card.querySelector('.all-ed-bullets')?.value || '').split(/\n+/).map(formatBulletHtmlFromLine).filter(Boolean);
        const scriptVal = card.querySelector('.all-ed-script')?.value.trim() || SLIDES[i].script;
        _persistTextIntoSlide(i, { raw_title: rawTitle, title: lockOrphanWords(rawTitle), quote: lockOrphanWords(quote), bullets: bullets.length ? bullets : SLIDES[i].bullets, script: scriptVal, dubScript: scriptVal });
      });
      await persistUserOverrides(); refreshDeckNavigationUI(); renderSlide();
      showToast(`💾 Đã lưu chỉnh sửa toàn bộ ${SLIDES.length} trang!`);
    }
    async function applyAllSlidesPlainTextEdits() {
      const raw = document.getElementById('allSlidesPlainText')?.value || '';
      const blocks = raw.split(/(?=^===\s*TRANG\s+\d+\s*===)/m).map(b => b.trim()).filter(Boolean);
      blocks.forEach(blk => {
        const m = blk.match(/^===\s*TRANG\s+(\d+)\s*===/i); if (!m) return;
        const idx = parseInt(m[1], 10) - 1; if (isNaN(idx) || !SLIDES[idx]) return;
        const getF = l => { const mm = blk.match(new RegExp(`^${l}:\\s*(.+)$`, 'mi')); return mm ? mm[1].trim() : ''; };
        const patch = {};
        if (getF('Nhãn')) patch.tag = lockOrphanWords(getF('Nhãn'));
        if (getF('Tiêu đề')) { patch.raw_title = getF('Tiêu đề'); patch.title = lockOrphanWords(patch.raw_title); }
        if (getF('Trích dẫn')) patch.quote = lockOrphanWords(getF('Trích dẫn'));
        const mS = blk.match(/Lời thuyết minh:\s*([\s\S]*)$/i);
        if (mS && mS[1].trim()) { patch.script = mS[1].trim(); patch.dubScript = patch.script; }
        if (Object.keys(patch).length) _persistTextIntoSlide(idx, patch);
      });
      await persistUserOverrides(); populateAllSlidesEditor(); refreshDeckNavigationUI(); renderSlide();
    }

    function openAddSlideModal() {
      toggleThumbDrawer(false);
      openModal('addSlideModal');
      setTimeout(() => document.getElementById('newSlideTitle')?.focus(), 50);
    }
    async function commitAddNewSlide() {
      const titleVal = (document.getElementById('newSlideTitle')?.value || '').trim();
      if (!titleVal) { showToast('⚠️ Vui lòng nhập Tiêu đề trang mới!'); return; }
      const quoteVal = (document.getElementById('newSlideQuote')?.value || '').trim() || 'Mỗi bước đi tỉnh thức hôm nay tạo nên trật tự mới bền vững cho cuộc đời.';
      const bulletsRaw = (document.getElementById('newSlideBullets')?.value || '').trim();
      const bulletsList = bulletsRaw ? bulletsRaw.split(/\n+/).map(x => x.trim()).filter(Boolean) : ['Thực hành bài học từ Thân khỏe, giữ Từ Tâm và ứng dụng xAI nhẹ nhàng mỗi ngày.'];
      const scriptVal = (document.getElementById('newSlideScript')?.value || '').trim() || `${titleVal}. ${quoteVal} ${bulletsList.join('. ')}`;
      const ytVal = (document.getElementById('newSlideYtUrl')?.value || '').trim();
      const posMode = document.getElementById('newSlidePosSelect')?.value || 'before_canvas';
      const insertIdx = posMode === 'after_current' ? Math.min(Math.max(0, SLIDES.length - 1), cur + 1) : Math.max(0, SLIDES.length - 1);
      const fallbackArt = SLIDES[Math.max(0, insertIdx - 1)]?.image_webp || SLIDES[0]?.image_webp || '';
      const fallbackFlow = SLIDES[Math.max(0, insertIdx - 1)]?.image_flow_webp || SLIDES[0]?.image_flow_webp || '';
      const newSlide = {
        id: 'user_slide_' + Date.now(), slide_number: insertIdx + 1,
        tag: lockOrphanWords('TRANG MỚI BỔ SUNG • KTCSxAI • TUẤN TỬ TẾ'),
        raw_title: titleVal, title: lockOrphanWords(titleVal), quote: lockOrphanWords(quoteVal),
        bullets: bulletsList.map(b => lockOrphanWords(`<strong>Điểm sáng:</strong> ${escapeHtml(b)}`)),
        caption: lockOrphanWords(titleVal), script: scriptVal, dubScript: scriptVal,
        image: fallbackArt, image_webp: fallbackArt, image_flow: fallbackFlow, image_flow_webp: fallbackFlow,
        video: SLIDES[Math.max(0, insertIdx - 1)]?.video || SLIDES[0]?.video || '',
        youtube_url: ytVal || (SLIDES[0]?.youtube_url || 'https://www.youtube.com/watch?v=2kB_Fi2oDXk'),
        youtube_duration_sec: 180,
        cards: [
          { before: lockOrphanWords('Còn băn khoăn chưa ghi lại ý tưởng mới vào bài giảng'), after: lockOrphanWords('Bổ sung ngay trang thực hành sống động vào giáo trình KTCSxAI') },
          { before: lockOrphanWords('Chưa liên hệ trực tiếp vào bối cảnh công việc riêng'), after: lockOrphanWords('Mở rộng trải nghiệm riêng giúp hành trình thêm phong phú') },
          { before: lockOrphanWords('Thiếu điểm neo hành động cho học viên tuổi 38–58'), after: lockOrphanWords('Thiết lập Trật tự mới nhẹ nhàng cùng Tuấn Tử Tế và xAI') }
        ],
        cards_meta: [
          { before_emoji: '🌑', after_emoji: '🌟', role_badge: '✨ Trang Mới', flip_style: 'flip-gold-h', sfx_preset: 'harp' },
          { before_emoji: '🌧️', after_emoji: '☀️', role_badge: '🌱 Trải Nghiệm', flip_style: 'flip-jade-v', sfx_preset: 'chime' },
          { before_emoji: '🧱', after_emoji: '🚀', role_badge: '🧭 Trật Tự Mới', flip_style: 'flip-prism-d', sfx_preset: 'crystal' }
        ],
        confetti_emojis: ['🌟', '✨', '🌱', '💛']
      };
      SLIDES.splice(insertIdx, 0, newSlide);
      SLIDES.forEach((s, i) => { s.slide_number = i + 1; });
      userOverrides.addedSlides = Array.isArray(userOverrides.addedSlides) ? userOverrides.addedSlides : [];
      userOverrides.addedSlides.push(newSlide);
      await persistUserOverrides();
      refreshDeckNavigationUI(); closeModal('addSlideModal');
      ['newSlideTitle', 'newSlideQuote', 'newSlideBullets', 'newSlideScript', 'newSlideYtUrl'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
      goToSlide(insertIdx);
      showToast(`✅ Đã thêm Trang ${insertIdx + 1} (${titleVal}) và luôn giữ Bàn cờ Canvas ở Trang ${SLIDES.length}!`);
    }

    async function initApp() {
      await loadPersistentOverrides();
      await loadCanvasState();
      const savedStyle = localStorage.getItem('ktcs_new_style') || 'cinema';
      const stSel = document.getElementById('styleSelect');
      if (stSel) stSel.value = savedStyle;
      document.body.className = 'style-' + savedStyle;

      document.documentElement.style.setProperty('--font-scale', String(fontScale));
      const fb = document.getElementById('fontBadge');
      if (fb) fb.textContent = Math.round(fontScale * 100) + '%';

      const autoBtn = document.getElementById('btnAutoReadSlide');
      if (autoBtn) { autoBtn.classList.toggle('active', autoReadOnSlideChange); autoBtn.textContent = autoReadOnSlideChange ? '🔁 Tự Đọc: BẬT' : '🔁 Tự Đọc: TẮT'; }
      const cmSel = document.getElementById('cardModeSelect');
      if (cmSel) cmSel.value = cardTransitionMode;
      const fxSel = document.getElementById('fxModeSelect');
      if (fxSel) fxSel.value = fxMode;
      const swapBtn = document.getElementById('btnSwapColumns');
      if (swapBtn) { swapBtn.classList.toggle('active', cardsOnLeft); swapBtn.textContent = cardsOnLeft ? '⇄ Thẻ Bên Trái: BẬT' : '⇄ Đảo Thẻ Trái/Phải'; }

      refreshDeckNavigationUI();
      initDrawBoard(); initParticles(); syncViewportChromeHeights();

      try {
        const qp = new URLSearchParams(window.location.search);
        const h = (window.location.hash || '').toLowerCase();
        const sParam = parseInt(qp.get('slide') || '0', 10);
        if (sParam >= 1 && sParam <= SLIDES.length) cur = sParam - 1;
        if (qp.get('canvas') === '1' || h === '#canvas') { cur = SLIDES.length - 1; canvasFocusMode = true; }
        renderSlide();
        if (qp.get('draw') === 'magnifier') { if (!drawOpen) toggleDrawBoard(); setDrawTool('magnifier', document.getElementById('btnToolMagnifier')); }
      } catch (e) { renderSlide(); }

      document.addEventListener('keydown', e => {
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName || '')) return;
        if (e.key === 'ArrowRight') nextSlide();
        else if (e.key === 'ArrowLeft') prevSlide();
        else if (e.key === 'f' || e.key === 'F') toggleFullscreen();
        else if (e.key === 's' || e.key === 'S') toggleSwapColumns();
        else if (e.key === 'Escape') {
          window.KTCSAudioLock.stopAll();
          document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open'));
          toggleThumbDrawer(false);
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && drawOpen) drawUndo();
      });
      window.addEventListener('beforeunload', () => window.KTCSAudioLock.stopAll());
      window.addEventListener('pagehide', () => window.KTCSAudioLock.stopAll());
    }

    initApp();
  

// === KTCS ENGINE V10 LOCKED MODULE ===

(function(){
  // Mặc định ẩn Menu trên cùng (dùng data-attr trên <html> để không bao giờ bị changeStyle ghi đè)
  document.documentElement.setAttribute('data-menu-hidden', '1');
  const sensor = document.createElement('div');
  sensor.id = 'fsTopHoverSensor';
  document.body.appendChild(sensor);

  const menuBtn = document.createElement('button');
  menuBtn.id = 'btnFloatingMenu';
  menuBtn.textContent = '☰ Menu';
  menuBtn.title = 'Hiện / Ẩn Menu (Phím M)';
  document.body.appendChild(menuBtn);

  let menuLocked = false;
  let hideTimer = null;
  function setMenuOpen(open) {
    if (open) document.documentElement.setAttribute('data-menu-open', '1');
    else document.documentElement.removeAttribute('data-menu-open');
    menuBtn.textContent = open ? '▲ Thu gọn' : '☰ Menu';
  }
  menuBtn.addEventListener('click', () => {
    menuLocked = !menuLocked;
    setMenuOpen(menuLocked);
  });
  sensor.addEventListener('mouseenter', () => {
    if (hideTimer) clearTimeout(hideTimer);
    setMenuOpen(true);
  });
  const topbar = document.getElementById('hudTopbar');
  if (topbar) {
    topbar.addEventListener('mouseenter', () => { if (hideTimer) clearTimeout(hideTimer); });
    topbar.addEventListener('mouseleave', () => {
      if (!menuLocked) hideTimer = setTimeout(() => setMenuOpen(false), 350);
    });
  }
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'm' || e.key === 'M') && !['INPUT','TEXTAREA'].includes((document.activeElement||{}).tagName)) {
      menuLocked = !menuLocked;
      setMenuOpen(menuLocked);
    }
  });

  // Ẩn tuyệt đối khối Copy Trang, Sửa Chữ, KTCSAudioLock khỏi sân khấu chính & mở rộng tiêu đề 100%
  function cleanStageHeader() {
    document.querySelectorAll('button, span, div').forEach(el => {
      if (el.closest('#hudTopbar')) return;
      const t = (el.textContent || '').trim();
      if (el.tagName === 'BUTTON' && (t.includes('Copy Trang') || t === 'Sửa Chữ' || t.includes('Sửa Chữ'))) {
        el.style.setProperty('display', 'none', 'important');
        if (el.parentElement && el.parentElement.children.length <= 3) {
          el.parentElement.style.setProperty('display', 'none', 'important');
        }
      }
      if (t.startsWith('KTCSAudioLock:') && el.children.length === 0) {
        el.style.setProperty('display', 'none', 'important');
        if (el.parentElement) el.parentElement.style.setProperty('display', 'none', 'important');
      }
    });
  }
  setTimeout(cleanStageHeader, 200);
  setInterval(cleanStageHeader, 1500);

  const wrap = document.querySelector('.open-folder-wrap');
  const pop = document.getElementById('openFolderPopover');
  if (wrap && pop) {
    wrap.addEventListener('mouseenter', () => { pop.style.display = 'block'; });
    wrap.addEventListener('mouseleave', () => { pop.style.display = 'none'; });
  }
  window.ktcsOpenFolder = async function() {
    const slugFromUrl = decodeURIComponent((location.pathname.split('/')[1] || '').trim());
    const localPath = window.KTCS_PROJECT_DIR || (slugFromUrl ? ('D:\\Google Antigravity\\' + slugFromUrl) : 'D:\\Google Antigravity\\ktcs-cong-dong-tich-cuc-va-diamond-xai-2027-22-trang');
    const isLocal = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
    if (isLocal) {
      try {
        const res = await fetch('/api/open-folder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: localPath })
        });
        const data = await res.json();
        if (data && data.ok) return;
      } catch (e) {}
    }
    try {
      await navigator.clipboard.writeText(localPath);
      alert('Đã sao chép đường dẫn thư mục:\n' + localPath);
    } catch (e) {
      prompt('Đường dẫn thư mục dự án:', localPath);
    }
  };

  // =========================================================================
  // ENGINE LUÂN PHIÊN 4 LỚP MEDIA KHÉP KÍN VÔ TẬN (V10/V21.3 AUTO-CYCLE LOOP)
  // Thứ tự: 1. Video (0.25x, muted, playsinline, onended / max 65s)
  //      -> 2. Ảnh Điện Ảnh (5.5s)
  //      -> 3. Ảnh Vẽ Tay (5.5s)
  //      -> 4. Preview YouTube Tĩnh (5.5s, KHÔNG autoplay)
  //      -> Tự động Loop quay lại 1. Video
  // =========================================================================
  const CYCLE_STEPS = ['video', 'flow_image', 'image', 'youtube'];
  const CYCLE_DURATIONS = {
    video_max_ms: 65000,
    video_skip_ms: 300,
    flow_image_ms: 5500,
    image_ms: 5500,
    youtube_ms: 5500
  };

  let cycleTimer = null;
  let cycleActive = false;
  let cycleGen = 0;
  let videoAbortCtrl = null;
  let cycleStopReason = '';

  function cancelCycleResources() {
    if (cycleTimer) { clearTimeout(cycleTimer); cycleTimer = null; }
    if (videoAbortCtrl) {
      try { videoAbortCtrl.abort(); } catch (e) {}
      videoAbortCtrl = null;
    }
  }

  // Thanh kéo tốc độ Video & YouTube đồng bộ (mặc định luôn 0.25x, lưu localStorage)
  window.ktcsVideoSpeed = 0.25;
  try {
    const savedSpd = parseFloat(localStorage.getItem('ktcs_vid_speed_v2') || '0.25');
    if (isFinite(savedSpd) && savedSpd >= 0.25 && savedSpd <= 1.5) window.ktcsVideoSpeed = savedSpd;
  } catch (e) {}

  window.ktcsSetVideoSpeed = function(rawVal) {
    let spd = parseFloat(rawVal);
    if (!isFinite(spd)) spd = 0.25;
    spd = Math.max(0.25, Math.min(1.5, Math.round(spd * 20) / 20));
    window.ktcsVideoSpeed = spd;
    try { localStorage.setItem('ktcs_vid_speed_v2', String(spd)); } catch (e) {}
    const rng = document.getElementById('vidSpeedRange');
    const lbl = document.getElementById('vidSpeedVal');
    if (rng && Math.abs(parseFloat(rng.value) - spd) > 0.001) rng.value = spd.toFixed(2);
    if (lbl) lbl.textContent = spd.toFixed(2) + 'x';
    const v = document.getElementById('activeFlowVideo');
    if (v) {
      v.defaultPlaybackRate = spd;
      v.playbackRate = spd;
    }
    document.querySelectorAll('iframe').forEach(f => {
      try { f.contentWindow.postMessage({ type: 'setPlaybackRate', rate: spd }, '*'); } catch (e) {}
    });
  };

  window.ktcsToggleMediaCycle = function() {
    if (cycleActive) window.ktcsStopMediaCycle('user-stop');
    else window.ktcsStartMediaCycle(true);
  };

  window.ktcsSyncCycleUI = function() {
    const mode = (typeof mediaMode !== 'undefined') ? mediaMode : 'video';
    document.querySelectorAll('.cycle-dot-btn, .dock-icon-btn[data-layer]').forEach(btn => {
      btn.classList.toggle('cycle-active', btn.dataset.layer === mode);
    });
    const toggleBtn = document.getElementById('btnCycleToggle');
    if (toggleBtn) {
      toggleBtn.classList.toggle('cycle-running', cycleActive);
      toggleBtn.classList.toggle('cycle-stopped', !cycleActive);
      toggleBtn.textContent = cycleActive ? '⏹' : '▶';
      toggleBtn.title = cycleActive ? 'Đang luân phiên 4 lớp (Bấm để Dừng)' : 'Đã dừng luân phiên (Bấm để Chạy tiếp)';
    }
    const rng = document.getElementById('vidSpeedRange');
    const lbl = document.getElementById('vidSpeedVal');
    const spd = window.ktcsVideoSpeed || 0.25;
    if (rng) rng.value = spd.toFixed(2);
    if (lbl) lbl.textContent = spd.toFixed(2) + 'x';
  };

  window.ktcsStopMediaCycle = function(reason) {
    cycleGen++;
    cycleActive = false;
    cycleStopReason = reason || 'user-stop';
    cancelCycleResources();
    window.ktcsSyncCycleUI();
  };

  function advanceToNextLayer(myGen, fromIdx) {
    if (!cycleActive || myGen !== cycleGen) return;
    const nextIdx = (fromIdx + 1) % CYCLE_STEPS.length;
    runCycleLayer(nextIdx, myGen, true);
  }

  function armCurrentLayer(stepIdx, myGen) {
    if (!cycleActive || myGen !== cycleGen) return;
    cancelCycleResources();
    const mode = CYCLE_STEPS[stepIdx];
    window.ktcsSyncCycleUI();

    if (mode === 'video') {
      const s = (typeof SLIDES !== 'undefined' && typeof cur !== 'undefined') ? SLIDES[cur] : null;
      const v = document.getElementById('activeFlowVideo');
      const vidUrl = s ? (s.customVideoUrl || s.video || '') : '';
      if (!v || !vidUrl) {
        cycleTimer = setTimeout(() => advanceToNextLayer(myGen, 0), CYCLE_DURATIONS.video_skip_ms);
        return;
      }

      videoAbortCtrl = new AbortController();
      const sig = videoAbortCtrl.signal;

      // Bắt buộc muted + playsinline + tốc độ đang chọn (mặc định 0.25x) + tắt loop trước khi play()
      const spd = (typeof window.ktcsVideoSpeed === 'number') ? window.ktcsVideoSpeed : 0.25;
      v.setAttribute('muted', '');
      v.setAttribute('playsinline', '');
      v.removeAttribute('loop');
      v.loop = false;
      v.muted = true;
      v.defaultMuted = true;
      v.volume = 0;
      v.defaultPlaybackRate = spd;
      v.playbackRate = spd;
      try { v.currentTime = 0; } catch (e) {}

      const enforceSlow = () => {
        if (myGen !== cycleGen) return;
        const curSpd = (typeof window.ktcsVideoSpeed === 'number') ? window.ktcsVideoSpeed : 0.25;
        v.muted = true;
        v.loop = false;
        v.defaultPlaybackRate = curSpd;
        v.playbackRate = curSpd;
      };
      v.addEventListener('loadedmetadata', enforceSlow, { signal: sig });
      v.addEventListener('play', enforceSlow, { signal: sig });

      // Đợi video chạy hết trọn vẹn rồi chuyển mượt sang Lớp 2 (Ảnh Điện Ảnh)
      let endedHandled = false;
      const onVideoDone = () => {
        if (endedHandled || !cycleActive || myGen !== cycleGen) return;
        endedHandled = true;
        advanceToNextLayer(myGen, 0);
      };
      v.addEventListener('ended', onVideoDone, { once: true, signal: sig });
      v.addEventListener('timeupdate', () => {
        if (v.duration && isFinite(v.duration) && v.currentTime >= v.duration - 0.05) {
          onVideoDone();
        }
      }, { signal: sig });

      // Nếu file video lỗi -> bỏ qua sau 300ms
      v.addEventListener('error', () => {
        if (!cycleActive || myGen !== cycleGen) return;
        cancelCycleResources();
        cycleTimer = setTimeout(() => advanceToNextLayer(myGen, 0), CYCLE_DURATIONS.video_skip_ms);
      }, { once: true, signal: sig });

      // Mốc dự phòng tối đa 65s (clip 15s chạy 0.25x = 60s)
      cycleTimer = setTimeout(() => {
        advanceToNextLayer(myGen, 0);
      }, CYCLE_DURATIONS.video_max_ms);

      const tryPlay = () => {
        if (!cycleActive || myGen !== cycleGen) return;
        enforceSlow();
        const p = v.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            v.addEventListener('canplay', () => {
              if (!cycleActive || myGen !== cycleGen) return;
              enforceSlow();
              v.play().catch(() => {});
            }, { once: true, signal: sig });
          });
        }
      };
      tryPlay();
    } else if (mode === 'flow_image') {
      cycleTimer = setTimeout(() => advanceToNextLayer(myGen, 1), CYCLE_DURATIONS.flow_image_ms);
    } else if (mode === 'image') {
      cycleTimer = setTimeout(() => advanceToNextLayer(myGen, 2), CYCLE_DURATIONS.image_ms);
    } else if (mode === 'youtube') {
      // Preview YouTube Tĩnh (KHÔNG tự động phát): chờ 5.5s, nếu không bấm Play thì loop về Lớp 1 (Video)
      cycleTimer = setTimeout(() => advanceToNextLayer(myGen, 3), CYCLE_DURATIONS.youtube_ms);
    }
  }

  window.toggleLineCompleted = function(el) {
    if (!el) return;
    const done = el.classList.toggle('line-completed');
    if (done) {
      try { navigator.clipboard.writeText((el.innerText || '').replace(/^✅\s*/, '').trim()); } catch (e) {}
    }
  };

  function runCycleLayer(stepIdx, myGen, shouldSwitchMode) {
    if (!cycleActive || myGen !== cycleGen) return;
    const targetMode = CYCLE_STEPS[stepIdx];
    if (shouldSwitchMode && (typeof mediaMode === 'undefined' || mediaMode !== targetMode)) {
      // ĐƯỜNG RAY ĐỘC LẬP: chỉ gọi renderMediaLayerOnly() — TUYỆT ĐỐI KHÔNG gọi renderSlide()
      renderMediaLayerOnly(stepIdx);
    }
    armCurrentLayer(stepIdx, myGen);
  }

  window.ktcsStartMediaCycle = function(fromCurrentLayer) {
    cancelCycleResources();
    cycleGen++;
    const myGen = cycleGen;
    cycleActive = true;
    cycleStopReason = '';
    const curMode = (typeof mediaMode !== 'undefined') ? mediaMode : 'video';
    let startIdx = 0;
    if (fromCurrentLayer) {
      const found = CYCLE_STEPS.indexOf(curMode);
      startIdx = found >= 0 ? found : 0;
    }
    runCycleLayer(startIdx, myGen, !fromCurrentLayer || CYCLE_STEPS.indexOf(curMode) < 0);
  };

  window.ktcsGetCycleState = function() {
    return {
      active: cycleActive,
      mode: (typeof mediaMode !== 'undefined') ? mediaMode : 'video',
      slide: (typeof cur !== 'undefined') ? cur + 1 : 1,
      stopReason: cycleStopReason,
      gen: cycleGen
    };
  };

  // Bắt sự kiện chuyển trang goToSlide -> CHỈ gọi renderSlide() khi thực sự đổi sang trang khác!
  let lastRenderedSlideIdx = -1;
  const origGoToSlide = window.goToSlide;
  if (typeof origGoToSlide === 'function') {
    window.goToSlide = function(idx) {
      const targetIdx = Math.max(0, Math.min(SLIDES.length - 1, idx));
      if (targetIdx === cur && lastRenderedSlideIdx === targetIdx) {
        return;
      }
      cancelCycleResources();
      cycleGen++;
      mediaMode = 'video';
      lastRenderedSlideIdx = targetIdx;
      const res = origGoToSlide.apply(this, arguments);
      setTimeout(() => { window.ktcsStartMediaCycle(false); }, 60);
      return res;
    };
  }

  // Deep Understanding Mode & Presenter View (P)
  window.KTCS_COUNCIL_MODE = 'Deep Understanding Mode';
  document.addEventListener('keydown', function(ev) {
    if (ev.key === 'p' || ev.key === 'P') {
      if (['INPUT','TEXTAREA'].includes((document.activeElement||{}).tagName)) return;
      const idx = (typeof cur !== 'undefined' ? cur : 0);
      const s = (typeof SLIDES !== 'undefined' && SLIDES[idx]) ? SLIDES[idx] : {};
      const w = window.open('', 'KTCSPresenterView', 'width=900,height=600');
      if (w) {
        w.document.write('<html><head><title>Presenter View - KTCSxAI</title><style>body{font-family:sans-serif;background:#0f172a;color:#f8fafc;padding:24px;line-height:1.6;}h2{color:#38bdf8;}</style></head><body><h2>Trang ' + (idx+1) + ': ' + (s.title_plain||'') + '</h2><p><strong>💎 Danh ngôn:</strong> ' + (s.quote||'') + '</p><p><strong>📝 Phao Giảng Viên:</strong> ' + (s.presenterNotes||'') + '</p><p><strong>🎙️ Thuyết minh:</strong> ' + (s.script||'') + '</p></body></html>');
        w.document.close();
      }
    }
  });

  // =========================================================================
  // ĐỔI VỊ TRÍ 3 THẺ CHUYỂN HÓA (Mặc định: Bên Phải lấp đầy cột nội dung -> Bên Trái -> Dưới Video)
  // =========================================================================
  window.ktcsCardsPlacement = 'right';
  try {
    const savedPos = localStorage.getItem('ktcs_cards_placement_v3');
    if (savedPos && ['right', 'left', 'under-video'].includes(savedPos)) {
      window.ktcsCardsPlacement = savedPos;
    }
  } catch (e) {}

  window.ktcsCycleCardsPlacement = function() {
    const order = ['right', 'left', 'under-video'];
    const idx = order.indexOf(window.ktcsCardsPlacement);
    window.ktcsCardsPlacement = order[(idx + 1) % order.length];
    try { localStorage.setItem('ktcs_cards_placement_v3', window.ktcsCardsPlacement); } catch (e) {}
    applyCardsPlacement();
  };

  function applyCardsPlacement() {
    const head = document.querySelector('.flip-section-head');
    const deck = document.querySelector('.flip-deck-grid');
    const underSlot = document.getElementById('underVideoCardsSlot');
    const bodyGrid = document.querySelector('.slide-body-grid');
    const rightCol = document.querySelector('.right-content-box');
    if (!head || !deck || !underSlot) return;

    // Gắn đúng 1 nút gọn Đổi Vị Trí Thẻ trong .flip-section-head
    let posBtn = document.getElementById('btnKtcsCycleCardsPos');
    if (!posBtn) {
      posBtn = document.createElement('button');
      posBtn.id = 'btnKtcsCycleCardsPos';
      posBtn.type = 'button';
      posBtn.className = 'nav-btn';
      posBtn.onclick = () => window.ktcsCycleCardsPlacement();
      head.appendChild(posBtn);
    }
    const labels = {
      'right': '⇄ Đổi Vị Trí Thẻ (Bên Phải)',
      'left': '⇄ Đổi Vị Trí Thẻ (Bên Trái)',
      'under-video': '⇄ Đổi Vị Trí Thẻ (Dưới Video)'
    };
    posBtn.textContent = labels[window.ktcsCardsPlacement] || '⇄ Đổi Vị Trí Thẻ';

    if (window.ktcsCardsPlacement === 'under-video') {
      if (bodyGrid) bodyGrid.classList.remove('swapped-cols');
      if (head.parentElement !== underSlot) underSlot.appendChild(head);
      if (deck.parentElement !== underSlot) underSlot.appendChild(deck);
    } else if (window.ktcsCardsPlacement === 'right') {
      if (bodyGrid) bodyGrid.classList.remove('swapped-cols');
      if (rightCol && head.parentElement !== rightCol) {
        rightCol.appendChild(head);
        rightCol.appendChild(deck);
      }
    } else if (window.ktcsCardsPlacement === 'left') {
      if (bodyGrid) bodyGrid.classList.add('swapped-cols');
      if (rightCol && head.parentElement !== rightCol) {
        rightCol.appendChild(head);
        rightCol.appendChild(deck);
      }
    }
  }

  // Nút thu gọn nhanh thanh Phụ đề thuyết minh trực tiếp để không che nội dung
  const dubBar = document.getElementById('liveCinemaDubBar');
  if (dubBar && !document.getElementById('btnCollapseSubBar')) {
    const ctrlRow = dubBar.querySelector('.karaoke-controls-row');
    if (ctrlRow) {
      const subToggle = document.createElement('button');
      subToggle.id = 'btnCollapseSubBar';
      subToggle.className = 'pill-btn';
      subToggle.textContent = '⊟ Thu gọn phụ đề';
      subToggle.onclick = () => {
        const col = dubBar.classList.toggle('ktcs-sub-collapsed');
        subToggle.textContent = col ? '⊞ Mở phụ đề' : '⊟ Thu gọn phụ đề';
      };
      ctrlRow.appendChild(subToggle);
    }
  }

  // Render thêm nút Copy AI Prompt ở Trang 07, 14, 19 & Bàn cờ Canvas ở Trang 22
  window.__ktcsRenderSlideCount = 0;
  const origRender = window.renderSlide;
  if (typeof origRender === 'function') {
    window.renderSlide = function() {
      window.__ktcsRenderSlideCount = (window.__ktcsRenderSlideCount || 0) + 1;
      lastRenderedSlideIdx = (typeof cur !== 'undefined') ? cur : 0;
      const res = origRender.apply(this, arguments);
      setTimeout(() => {
        window.ktcsSyncCycleUI();
        cleanStageHeader();
        applyCardsPlacement();
        if (typeof syncVoiceGenderBadges === 'function') syncVoiceGenderBadges();
      }, 60);
      try {
        const s = SLIDES[cur];
        const stage = document.querySelector('.cards-grid, .right-panel, #cardsContainer');
        document.querySelectorAll('.ktcs-extra-widget').forEach(el => el.remove());
        if (s && s.aiPrompts && stage) {
          const box = document.createElement('div');
          box.className = 'ktcs-extra-widget';
          box.style.cssText = 'margin-top:12px;padding:12px;background:rgba(15,23,42,0.9);border:1px solid #38bdf8;border-radius:12px;';
          box.innerHTML = '<div style="font-weight:700;color:#38bdf8;margin-bottom:8px;">🤖 CÂU LỆNH THỰC HÀNH AI (SAO CHÉP 1-CLICK)</div>' +
            s.aiPrompts.map((p, i) => `<div style="margin-bottom:8px;padding:8px;background:#1e293b;border-radius:8px;"><div style="font-weight:600;color:#fbbf24;margin-bottom:4px;">${p.label}</div><div style="font-size:14px;color:#e2e8f0;margin-bottom:6px;">${p.prompt}</div><button class="pill-btn" onclick="navigator.clipboard.writeText(SLIDES[${cur}].aiPrompts[${i}].prompt);this.textContent='✅ Đã Sao Chép!'">📋 Sao Chép 1-Click</button></div>`).join('');
          stage.parentNode.appendChild(box);
        }
        if (s && s.canvasColumns && stage) {
          const box = document.createElement('div');
          box.className = 'ktcs-extra-widget';
          box.style.cssText = 'margin-top:12px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;';
          box.innerHTML = s.canvasColumns.map(col => `<div style="padding:10px;background:#1e293b;border:1px solid #38bdf8;border-radius:10px;"><div style="font-weight:700;color:#fbbf24;font-size:13px;margin-bottom:6px;">${col.title}</div>${col.items.map(it => `<div draggable="true" style="padding:6px 8px;margin-bottom:6px;background:#0f172a;border-radius:6px;font-size:13px;cursor:grab;">✨ ${it}</div>`).join('')}</div>`).join('');
          stage.parentNode.appendChild(box);
        }
      } catch (e) {}
      return res;
    };
  }

  // Tự động khởi chạy Vòng lặp 4 lớp ngay khi mở bài giảng lần đầu (Trang 01)
  setTimeout(() => { window.ktcsStartMediaCycle(false); }, 250);
})();


// === KTCS SEND TO GEMINI HELPER ===
window.ktcsSendSlideToGemini = function() {
  const s = (typeof SLIDES !== 'undefined' && typeof cur !== 'undefined') ? SLIDES[cur] : null;
  if (!s) return;
  const promptText = `Hãy đồng hành phân tích sâu bài giảng KTCSxAI (Tuấn Tử Tế) cho học viên 38-58 tuổi.\nTrang ${s.slide_number}: ${s.title_plain || s.raw_title}\nDanh ngôn: ${s.quote}\nNội dung: ${s.caption}`;
  try { navigator.clipboard.writeText(promptText); } catch (e) {}
  window.open('https://gemini.google.com/app', '_blank');
  if (typeof showToast === 'function') showToast('📋 Đã sao chép nội dung trang & mở Gemini Chat!');
};
