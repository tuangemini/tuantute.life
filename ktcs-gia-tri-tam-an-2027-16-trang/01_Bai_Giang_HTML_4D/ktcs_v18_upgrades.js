/* ============================================================================
   KTCS xAI — V18 UPGRADES JS (KHÔNG SỬA CORE ENGINE)
   1. Vòng lật thẻ 3D chậm rãi 5 lớp khép kín (gồm Typography trên ảnh điện ảnh mờ)
      chỉ cập nhật #leftVisualBox qua renderMediaLayerOnly() — KHÔNG gọi renderSlide()
   2. Thanh đáy đơn mảnh 36px sạch 100%, 0 nút nổi đè đỉnh khung Media
   3. Lật chậm tuần tự 3 Thẻ Nội Dung (10s/thẻ, tự tạm dừng khi rê chuột / chạm)
   4. Trang 16 Xưởng Vẽ Canvas Khổng Lồ (Antigravity-Ready, >=88% viewport + 100vw)
   5. Phím dừng khẩn cấp Ctrl + Shift + Q
   ============================================================================ */

(function initKtcsV18Upgrades() {
  "use strict";

  const V18_LAYERS = ["video", "flow_image", "typography", "diagram", "youtube"];
  const V18_DURATIONS = {
    video_max_ms: 65000,
    video_skip_ms: 300,
    flow_image_ms: 11000,
    typography_ms: 11000,
    diagram_ms: 12000,
    youtube_ms: 10000,
  };
  window.KTCS_V18_LAYERS = V18_LAYERS;
  window.KTCS_V18_DURATIONS = V18_DURATIONS;

  let v18Timer = null;
  let v18Active = false;
  let v18Gen = 0;
  let v18VidAbort = null;
  let v18CurrentLayer = "video";

  function getSlideIdx() {
    try {
      if (typeof cur === "number" && cur >= 0) return cur;
    } catch (_) {}
    const sel = document.getElementById("slideSelect");
    const v = sel ? parseInt(sel.value, 10) : 0;
    return isFinite(v) && v >= 0 ? v : 0;
  }

  function getSlides() {
    try {
      if (typeof SLIDES !== "undefined" && Array.isArray(SLIDES)) return SLIDES;
    } catch (_) {}
    return Array.isArray(window.SLIDES) ? window.SLIDES : [];
  }

  function getCurSlide() {
    const arr = getSlides();
    return arr[getSlideIdx()] || arr[0] || null;
  }

  function hasDiagramForSlide(s) {
    return !!(s && (s.diagram_webp || s.diagram) && s.has_diagram !== false);
  }

  function activeLayersForSlide(s) {
    return hasDiagramForSlide(s)
      ? ["video", "flow_image", "typography", "diagram", "youtube"]
      : ["video", "flow_image", "typography", "youtube"];
  }

  function clearV18CycleResources() {
    if (v18Timer) {
      clearTimeout(v18Timer);
      v18Timer = null;
    }
    if (v18VidAbort) {
      try { v18VidAbort.abort(); } catch (_) {}
      v18VidAbort = null;
    }
  }

  function stopCoreCycleQuietly() {
    try {
      if (typeof window.__ktcsOrigStopCycle === "function") {
        window.__ktcsOrigStopCycle("v18-takeover");
      }
    } catch (_) {}
  }

  function escHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function ytIdFromUrl(url) {
    const m = String(url || "").match(/(?:youtube\.com\/(?:watch\?.*?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : "";
  }

  // =========================================================================
  // 1. RENDER 5 LỚP MEDIA RIÊNG BIỆT VỚI LẬT THẺ 3D CHẬM (1.0s ease-in-out)
  // =========================================================================
  function buildLayerInnerHtml(s, layer) {
    const posterUrl = s.customFlowImageUrl || s.image_flow_webp || s.image_flow || s.image_webp || s.image || "";
    const rawTitle = escHtml(s.raw_title || s.title_plain || "");

    if (layer === "video") {
      const vidUrl = s.customVideoUrl || s.video || "";
      if (!vidUrl) {
        return `<div class="ktcs-typo-stage"><img class="ktcs-typo-bg" src="${posterUrl}" alt=""/><div class="ktcs-typo-scrim"></div><div class="ktcs-typo-frame"><div class="ktcs-typo-quote">Đang chuyển mượt sang ảnh điện ảnh…</div></div></div>`;
      }
      return `<video id="activeFlowVideo" class="flow-mp4-player" src="${vidUrl}" poster="${posterUrl}" controls playsinline muted preload="auto"></video>`;
    }

    if (layer === "flow_image") {
      const imgSrc = s.customFlowImageUrl || s.image_flow_webp || s.image_flow || posterUrl;
      return `<div class="pdf-4d-stage"><img class="pdf-living-img" src="${imgSrc}" alt="${rawTitle}" /><div class="cinema-light-sweep"></div></div>`;
    }

    if (layer === "typography") {
      const bgSrc = s.customFlowImageUrl || s.image_flow_webp || s.image_flow || posterUrl;
      const typoHtml = s.typography_html || escHtml(s.quote || s.title_plain || "");
      return `
        <div class="ktcs-typo-stage" data-layer="typography">
          <img class="ktcs-typo-bg" src="${bgSrc}" alt="" />
          <div class="ktcs-typo-scrim"></div>
          <div class="ktcs-typo-frame">
            <div class="ktcs-typo-eyebrow">KTCSxAI · TRANG ${String(s.slide_number || 1).padStart(2, "0")}/16 · DANH NGÔN TỈNH THỨC</div>
            <div class="ktcs-typo-quote">${typoHtml}</div>
            <div class="ktcs-typo-sig">Tuấn Tử Tế Từ Tâm</div>
          </div>
        </div>`;
    }

    if (layer === "diagram") {
      const dSrc = s.diagram_webp || s.diagram || "";
      const dFull = s.diagram || dSrc;
      return `
        <div class="ktcs-diagram-stage" data-layer="diagram" onclick="window.ktcsOpenDiagramLightbox('${dFull.replace(/'/g, "\\'")}', '${rawTitle.replace(/'/g, "\\'")}')" title="Bấm để phóng to sơ đồ quy trình 16:9">
          <img src="${dSrc}" onerror="this.onerror=null;this.src='${dFull}';" alt="Sơ đồ quy trình ${rawTitle}" />
        </div>`;
    }

    if (layer === "youtube") {
      const vidId = ytIdFromUrl(s.youtube_url);
      if (!vidId) {
        return `<div style="padding:24px;color:#fff;text-align:center;display:flex;align-items:center;justify-content:center;height:100%;">Chưa có link YouTube cho trang này</div>`;
      }
      const thumb = `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`;
      const durMin = Math.floor((s.youtube_duration_sec || 0) / 60);
      const durSec = String((s.youtube_duration_sec || 0) % 60).padStart(2, "0");
      return `
        <div id="ytStageHost" class="yt-preview-card" onclick="playYouTubeEmbed('${vidId}')">
          <img src="${thumb}" alt="${escHtml(s.youtube_title || rawTitle)}" />
          <div class="yt-play-overlay">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <span style="background:#dc2626;color:#fff;font-size:0.74rem;font-weight:800;padding:3px 9px;border-radius:999px;">▶ YOUTUBE · ${durMin}:${durSec}</span>
              <span style="background:rgba(0,0,0,0.75);color:#fde047;font-size:0.74rem;font-weight:700;padding:3px 9px;border-radius:999px;">Không tự phát — Bấm Play để xem</span>
            </div>
            <button class="yt-center-btn" type="button" aria-label="Phát YouTube">▶</button>
            <div>
              <div style="color:#fff;font-weight:800;font-size:0.9rem;margin-bottom:5px;">${escHtml(s.youtube_title || rawTitle)}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;" onclick="event.stopPropagation()">
                <button class="btn-top btn-speak" onclick="playYouTubeEmbed('${vidId}')">▶ Phát Video Ngay</button>
                <button class="btn-top btn-flow" onclick="copyCurrentYtLink()">📋 Copy Link</button>
              </div>
            </div>
          </div>
        </div>`;
    }

    if (layer === "external") {
      const ext = s.external_embed_url || s.external_url || "";
      if (!ext) {
        return `<div style="padding:26px;text-align:center;color:#e2e8f0;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;"><p style="font-weight:800;margin-bottom:10px;">🔗 Chưa gắn Link ngoài</p><button class="btn-top btn-dub" onclick="openMediaReplaceModal()">🔄 Dán Link Mới Ngay</button></div>`;
      }
      return `<div style="position:relative;width:100%;height:100%;background:#020612;"><iframe src="${ext}" style="width:100%;height:100%;border:0;" allowfullscreen></iframe></div>`;
    }

    return `<div class="pdf-4d-stage"><img class="pdf-living-img" src="${posterUrl}" alt="${rawTitle}" /></div>`;
  }

  window.ktcsOpenDiagramLightbox = function (src, title) {
    const modal = document.getElementById("ktcsQuoteArtLightbox");
    const img = document.getElementById("quoteLightboxImg");
    const tEl = document.getElementById("quoteLightboxTitle");
    const dl = document.getElementById("quoteLightboxDownload");
    if (!modal || !img) return;
    img.src = src;
    if (tEl) tEl.textContent = "🗺️ Sơ Đồ Quy Trình 16:9 — " + (title || "");
    if (dl) {
      dl.href = src;
      dl.setAttribute("download", "KTCSxAI_SoDoQuyTrinh.png");
    }
    modal.classList.add("open");
  };

  let v18SyncQueued = false;
  function v18SyncDockUI() {
    const s = getCurSlide();
    const dock = document.getElementById("ktcsSingleVideoDock");
    if (!dock) return;

    // Đảm bảo slider tốc độ đúng min=0.25 max=1.5 step=0.05 value=0.25 (đồng bộ localStorage)
    const rng = document.getElementById("vidSpeedRange");
    const lbl = document.getElementById("vidSpeedVal");
    if (rng) {
      if (rng.min !== "0.25") rng.min = "0.25";
      if (rng.max !== "1.5") rng.max = "1.5";
      if (rng.step !== "0.05") rng.step = "0.05";
      const spd = Math.max(0.25, Math.min(1.5, Number(window.ktcsVideoSpeed || 0.25)));
      const spdStr = spd.toFixed(2);
      if (rng.value !== spdStr) rng.value = spdStr;
      if (lbl && lbl.textContent !== spdStr + "x") lbl.textContent = spdStr + "x";
    }

    // Đảm bảo đủ 5 nút lớp gọn trên thanh đáy duy nhất 36px
    const center = document.getElementById("cycleLayerDots");
    if (center && !center.getAttribute("data-v18-dock")) {
      center.setAttribute("data-v18-dock", "1");
      center.innerHTML = [
        `<button type="button" class="nav-btn cycle-dot-btn" data-layer="video" onclick="window.setMediaMode('video')" title="Lớp 1: Video Google Flow 0.25x">🎬 Video</button>`,
        `<button type="button" class="nav-btn cycle-dot-btn" data-layer="flow_image" onclick="window.setMediaMode('flow_image')" title="Lớp 2: Ảnh Điện Ảnh 16:9 (11s)">🖼️ Ảnh</button>`,
        `<button type="button" class="nav-btn cycle-dot-btn" data-layer="typography" onclick="window.setMediaMode('typography')" title="Lớp 3: Typography Danh Ngôn Trên Nền Mờ (11s)">✨ Typo</button>`,
        `<button type="button" class="nav-btn cycle-dot-btn" data-layer="diagram" onclick="window.setMediaMode('diagram')" title="Lớp 4: Sơ Đồ Quy Trình 16:9 (12s)">🗺️ Sơ đồ</button>`,
        `<button type="button" class="nav-btn cycle-dot-btn" data-layer="youtube" onclick="window.setMediaMode('youtube')" title="Lớp 5: Preview YouTube Tĩnh (10s)">▶️ YT</button>`,
        `<button type="button" class="nav-btn dock-icon-btn" data-layer="external" onclick="window.setMediaMode('external')" title="Mở Link Ngoài">🔗</button>`,
        `<button type="button" class="nav-btn dock-icon-btn" onclick="openMediaReplaceModal()" title="Đổi Media nguồn">🔄</button>`,
      ].join("");
    }

    const showDiag = hasDiagramForSlide(s);
    dock.querySelectorAll(".cycle-dot-btn, .dock-icon-btn[data-layer]").forEach((btn) => {
      const lyr = btn.getAttribute("data-layer");
      btn.classList.toggle("cycle-active", lyr === v18CurrentLayer);
      if (lyr === "diagram") {
        btn.classList.toggle("layer-hidden", !showDiag);
      }
    });

    const toggleBtn = document.getElementById("btnCycleToggle");
    if (toggleBtn) {
      toggleBtn.classList.toggle("cycle-running", v18Active);
      toggleBtn.classList.toggle("cycle-stopped", !v18Active);
      const nextIcon = v18Active ? "⏹" : "▶";
      if (toggleBtn.textContent !== nextIcon) toggleBtn.textContent = nextIcon;
      toggleBtn.title = v18Active
        ? "Đang lật 3D tự động 5 lớp (Bấm để Dừng)"
        : "Đã dừng lật tự động (Bấm để Chạy tiếp)";
    }

    const pageBadge = document.getElementById("dockPageNum");
    if (pageBadge) {
      const nextTxt = `${String(getSlideIdx() + 1).padStart(2, "0")}/${getSlides().length || 16}`;
      if (pageBadge.textContent !== nextTxt) pageBadge.textContent = nextTxt;
    }

    // Gỡ nút thừa từ bản cũ (nếu có)
    const oldQuoteBtn = document.getElementById("btnKtcsQuoteArt");
    if (oldQuoteBtn) oldQuoteBtn.remove();
  }

  window.ktcsSyncCycleUI = v18SyncDockUI;

  // CHỈ cập nhật #leftVisualBox (#media-viewport) — TUYỆT ĐỐI KHÔNG gọi renderSlide()
  function v18RenderMediaLayerOnly(layerOrIdx) {
    const s = getCurSlide();
    if (!s) return;

    let resolved = "video";
    if (typeof layerOrIdx === "number") {
      const list = activeLayersForSlide(s);
      resolved = list[((layerOrIdx % list.length) + list.length) % list.length] || "video";
    } else if (layerOrIdx === "image") {
      // Giữ tương thích ngược nếu gọi tên lớp cũ 'image'
      resolved = hasDiagramForSlide(s) ? "diagram" : "typography";
    } else {
      resolved = layerOrIdx || "video";
    }

    if (resolved === "diagram" && !hasDiagramForSlide(s)) {
      resolved = "youtube";
    }

    v18CurrentLayer = resolved;
    window.KTCS_CURRENT_MEDIA_LAYER = resolved;
    try {
      // Đồng bộ biến mediaMode bên trong engine nếu truy cập được qua window
      window.mediaMode = resolved;
    } catch (_) {}

    const leftBox = document.getElementById("leftVisualBox") || document.getElementById("media-viewport");
    if (leftBox) {
      const i = getSlideIdx();
      const total = getSlides().length || 16;
      leftBox.setAttribute("data-media-layer", resolved);
      leftBox.setAttribute("data-slide-number", String(s.slide_number || i + 1));
      leftBox.innerHTML = `
        <button type="button" id="btnMediaArrowPrev" class="media-edge-nav media-edge-prev" onclick="event.stopPropagation();prevSlide()" ${i === 0 ? "disabled" : ""}>‹</button>
        <button type="button" id="btnMediaArrowNext" class="media-edge-nav media-edge-next" onclick="event.stopPropagation();nextSlide()" ${i === total - 1 ? "disabled" : ""}>›</button>
        <div class="ktcs-media-3d-shell ktcs-media-3d-flip-in">${buildLayerInnerHtml(s, resolved)}</div>
      `;

      const vid = document.getElementById("activeFlowVideo");
      if (vid) {
        const spd = Math.max(0.25, Math.min(1.5, Number(window.ktcsVideoSpeed || 0.25)));
        vid.muted = true;
        vid.defaultMuted = true;
        vid.volume = 0;
        vid.defaultPlaybackRate = spd;
        vid.playbackRate = spd;
        vid.addEventListener("play", () => {
          if (window.KTCSAudioLock && window.KTCSAudioLock.internalChange) return;
          if (window.KTCSAudioLock && (window.KTCSAudioLock.videoMutedByUser || vid.muted || vid.volume === 0)) {
            vid.muted = true;
            vid.volume = 0;
          }
        });
      }
    }

    v18SyncDockUI();
  }

  window.renderMediaLayerOnly = v18RenderMediaLayerOnly;

  function armV18Layer(layer, myGen) {
    if (!v18Active || myGen !== v18Gen) return;
    clearV18CycleResources();
    const s = getCurSlide();
    if (!s) return;
    const seq = activeLayersForSlide(s);
    const curPos = Math.max(0, seq.indexOf(layer));
    const nextLayer = seq[(curPos + 1) % seq.length];

    v18SyncDockUI();

    if (layer === "video") {
      const v = document.getElementById("activeFlowVideo");
      const vidUrl = s.customVideoUrl || s.video || "";
      if (!v || !vidUrl) {
        v18Timer = setTimeout(() => stepV18Cycle(nextLayer, myGen), V18_DURATIONS.video_skip_ms);
        return;
      }
      v18VidAbort = new AbortController();
      const sig = v18VidAbort.signal;
      const spd = Math.max(0.25, Math.min(1.5, Number(window.ktcsVideoSpeed || 0.25)));
      v.setAttribute("muted", "");
      v.setAttribute("playsinline", "");
      v.removeAttribute("loop");
      v.loop = false;
      v.muted = true;
      v.defaultMuted = true;
      v.volume = 0;
      v.defaultPlaybackRate = spd;
      v.playbackRate = spd;
      try { v.currentTime = 0; } catch (_) {}

      const enforceRate = () => {
        if (myGen !== v18Gen) return;
        const r = Math.max(0.25, Math.min(1.5, Number(window.ktcsVideoSpeed || 0.25)));
        v.muted = true;
        v.loop = false;
        v.defaultPlaybackRate = r;
        v.playbackRate = r;
      };
      v.addEventListener("loadedmetadata", enforceRate, { signal: sig });
      v.addEventListener("play", enforceRate, { signal: sig });

      let done = false;
      const onEnd = () => {
        if (done || !v18Active || myGen !== v18Gen) return;
        done = true;
        stepV18Cycle(nextLayer, myGen);
      };
      v.addEventListener("ended", onEnd, { once: true, signal: sig });
      v.addEventListener("timeupdate", () => {
        if (v.duration && isFinite(v.duration) && v.currentTime >= v.duration - 0.08) onEnd();
      }, { signal: sig });
      v.addEventListener("error", () => {
        if (!v18Active || myGen !== v18Gen) return;
        clearV18CycleResources();
        v18Timer = setTimeout(() => stepV18Cycle(nextLayer, myGen), V18_DURATIONS.video_skip_ms);
      }, { once: true, signal: sig });

      v18Timer = setTimeout(() => stepV18Cycle(nextLayer, myGen), V18_DURATIONS.video_max_ms);
      const p = v.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          v.addEventListener("canplay", () => {
            if (!v18Active || myGen !== v18Gen) return;
            enforceRate();
            v.play().catch(() => {});
          }, { once: true, signal: sig });
        });
      }
      return;
    }

    const waitMs =
      layer === "flow_image" ? V18_DURATIONS.flow_image_ms :
      layer === "typography" ? V18_DURATIONS.typography_ms :
      layer === "diagram" ? V18_DURATIONS.diagram_ms :
      V18_DURATIONS.youtube_ms;

    v18Timer = setTimeout(() => stepV18Cycle(nextLayer, myGen), waitMs);
  }

  function stepV18Cycle(targetLayer, myGen) {
    if (!v18Active || myGen !== v18Gen) return;
    v18RenderMediaLayerOnly(targetLayer);
    armV18Layer(targetLayer, myGen);
  }

  window.ktcsStartMediaCycle = function (restartFromVideo) {
    stopCoreCycleQuietly();
    v18Gen++;
    v18Active = true;
    const myGen = v18Gen;
    const startLayer = restartFromVideo ? "video" : (v18CurrentLayer || "video");
    v18RenderMediaLayerOnly(startLayer);
    armV18Layer(startLayer, myGen);
  };

  window.ktcsStopMediaCycle = function () {
    v18Gen++;
    v18Active = false;
    clearV18CycleResources();
    v18SyncDockUI();
  };

  window.ktcsToggleMediaCycle = function () {
    if (v18Active) window.ktcsStopMediaCycle();
    else window.ktcsStartMediaCycle(false);
  };

  window.setMediaMode = function (mode, opts) {
    const isManual = !(opts && opts.auto === true);
    if (isManual) window.ktcsStopMediaCycle();
    v18RenderMediaLayerOnly(mode);
    // Giữ nguyên giọng đang đọc (KTCSAudioLock)
    if (window.KTCSAudioLock && (window.KTCSAudioLock.speaking || window.KTCSAudioLock.liveDubbing)) {
      const v = document.getElementById("activeFlowVideo");
      if (v) { v.muted = true; v.volume = 0; }
    }
  };

  // Ghi đè tốc độ video clamp chuẩn 0.25 - 1.5
  const origSetSpeed = window.ktcsSetVideoSpeed;
  window.ktcsSetVideoSpeed = function (rawVal) {
    let spd = parseFloat(rawVal);
    if (!isFinite(spd)) spd = 0.25;
    spd = Math.max(0.25, Math.min(1.5, Math.round(spd * 20) / 20));
    if (typeof origSetSpeed === "function") origSetSpeed(spd);
    window.ktcsVideoSpeed = spd;
    try { localStorage.setItem("ktcs_vid_speed_v2", String(spd)); } catch (_) {}
    const rng = document.getElementById("vidSpeedRange");
    const lbl = document.getElementById("vidSpeedVal");
    if (rng) rng.value = spd.toFixed(2);
    if (lbl) lbl.textContent = spd.toFixed(2) + "x";
    const v = document.getElementById("activeFlowVideo");
    if (v) {
      v.defaultPlaybackRate = spd;
      v.playbackRate = spd;
    }
  };

  // =========================================================================
  // 2. LẬT CHẬM TUẦN TỰ 3 THẺ NỘI DUNG (10s/thẻ, TẠM DỪNG KHI RÊ CHUỘT)
  // =========================================================================
  let cardAutoTimer = null;
  let cardAutoEnabled = true;
  let cardAutoPaused = false;
  let cardAutoIdx = 0;
  const CARD_EFFECT_POOL = ["flip3d", "slide-x", "slide-y", "zoom", "curtain", "halo"];

  function applyRandomCardEffect() {
    const deck = document.querySelector(".flip-deck-grid");
    if (!deck) return;
    const pick = CARD_EFFECT_POOL[Math.floor(Math.random() * CARD_EFFECT_POOL.length)];
    CARD_EFFECT_POOL.forEach((m) => deck.classList.remove("card-mode-" + m));
    deck.classList.add("card-mode-" + pick);
  }

  function injectCardAutoFlipControl() {
    const head = document.querySelector(".flip-section-head > div");
    if (!head || document.getElementById("btnAutoFlipCards")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "btnAutoFlipCards";
    btn.className = "nav-btn" + (cardAutoEnabled ? " active-auto" : "");
    btn.textContent = cardAutoEnabled ? "⏱️ Lật Thẻ: 10s" : "⏱️ Lật Thẻ: TẮT";
    btn.title = "Tự động lật chậm từng thẻ nội dung (10s/thẻ, tạm dừng khi rê chuột)";
    btn.addEventListener("click", () => {
      cardAutoEnabled = !cardAutoEnabled;
      btn.classList.toggle("active-auto", cardAutoEnabled);
      btn.textContent = cardAutoEnabled ? "⏱️ Lật Thẻ: 10s" : "⏱️ Lật Thẻ: TẮT";
    });
    head.appendChild(btn);

    // Gọn nhãn nút Đổi Vị Trí Thẻ (bỏ chú thích thừa nếu có)
    const cycBtn = document.getElementById("btnCycleCardOrder");
    if (cycBtn) cycBtn.textContent = "Đổi Vị Trí Thẻ";

    // Tự tạm dừng khi rê chuột hoặc chạm thẻ
    const deck = document.querySelector(".flip-deck-grid");
    if (deck && !deck.getAttribute("data-hover-bound")) {
      deck.setAttribute("data-hover-bound", "1");
      deck.addEventListener("mouseenter", () => { cardAutoPaused = true; });
      deck.addEventListener("mouseleave", () => { cardAutoPaused = false; });
      deck.addEventListener("pointerdown", () => { cardAutoPaused = true; setTimeout(() => { cardAutoPaused = false; }, 14000); });
    }
  }

  function startCardAutoFlipLoop() {
    if (cardAutoTimer) clearInterval(cardAutoTimer);
    cardAutoTimer = setInterval(() => {
      if (!cardAutoEnabled || cardAutoPaused) return;
      if (document.getElementById("ktcsGiantCanvasStudio")?.classList.contains("open")) return;
      const cards = Array.from(document.querySelectorAll(".flip-deck-grid .flip-card"));
      if (!cards.length) return;
      cards.forEach((c) => c.classList.remove("ktcs-slow-focus-ring"));
      const target = cards[cardAutoIdx % cards.length];
      applyRandomCardEffect();
      target.classList.add("ktcs-slow-focus-ring");
      target.classList.toggle("flipped");
      cardAutoIdx = (cardAutoIdx + 1) % cards.length;
    }, 10000);
  }

  // =========================================================================
  // 3. KHO 24 BIỂU TƯỢNG OFFLINE (INLINE SVG DATA URI — 0 LINK VỠ)
  // =========================================================================
  function svgIconUri(bg1, bg2, symbol, sub) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs>
      <rect x="4" y="4" width="88" height="88" rx="22" fill="url(#g)" stroke="rgba(255,255,255,0.4)" stroke-width="3"/>
      <text x="48" y="${sub ? 52 : 60}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="${symbol.length > 2 ? 26 : 42}" font-weight="900" fill="#FFFFFF">${symbol}</text>
      ${sub ? `<text x="48" y="76" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="800" fill="#FDE047">${sub}</text>` : ""}
    </svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  const OFFLINE_ICONS = [
    // Nhóm AI & Kho nguồn mở
    { id: "antigravity", group: "ai", label: "Google Antigravity", src: svgIconUri("#1e3a8a", "#0284c7", "AG", "AI IDE") },
    { id: "gemini", group: "ai", label: "Gemini", src: svgIconUri("#4f46e5", "#06b6d4", "✦", "GEMINI") },
    { id: "chatgpt", group: "ai", label: "ChatGPT", src: svgIconUri("#065f46", "#10b981", "◎", "GPT") },
    { id: "claude", group: "ai", label: "Claude", src: svgIconUri("#9a3412", "#f59e0b", "✳", "CLAUDE") },
    { id: "github", group: "ai", label: "GitHub", src: svgIconUri("#0f172a", "#334155", "GH", "REPO") },
    { id: "kc2027", group: "ai", label: "kc2027.life", src: svgIconUri("#0c4a6e", "#f59e0b", "KC", "2027") },
    { id: "gdrive", group: "ai", label: "Google Drive", src: svgIconUri("#1d4ed8", "#16a34a", "△", "DRIVE") },
    { id: "flow", group: "ai", label: "Google Flow / Veo", src: svgIconUri("#7c3aed", "#ec4899", "🎬", "FLOW") },
    { id: "python", group: "ai", label: "Python", src: svgIconUri("#1e40af", "#eab308", "Py", "3.12") },
    { id: "ffmpeg", group: "ai", label: "FFmpeg", src: svgIconUri("#14532d", "#22c55e", "FF", "MEDIA") },
    { id: "lego3", group: "ai", label: "3 Ngăn Lego", src: svgIconUri("#312e81", "#d97706", "🧱", "CORE/CT") },
    // Nhóm Kênh & Cuộc sống
    { id: "zalo", group: "life", label: "Zalo", src: svgIconUri("#0369a1", "#0ea5e9", "Za", "ZALO") },
    { id: "facebook", group: "life", label: "Facebook", src: svgIconUri("#1e40af", "#2563eb", "f", "FB") },
    { id: "messenger", group: "life", label: "Messenger", src: svgIconUri("#7e22ce", "#ec4899", "⚡", "MSG") },
    { id: "youtube", group: "life", label: "YouTube", src: svgIconUri("#991b1b", "#ef4444", "▶", "YT") },
    { id: "reels", group: "life", label: "Reels", src: svgIconUri("#be185d", "#f97316", "🎞️", "REELS") },
    { id: "website", group: "life", label: "Website", src: svgIconUri("#0f766e", "#38bdf8", "🌐", "WEB") },
    { id: "windows", group: "life", label: "Máy tính Windows", src: svgIconUri("#1e3a8a", "#0ea5e9", "⊞", "PC") },
    { id: "phone", group: "life", label: "Điện thoại", src: svgIconUri("#334155", "#0ea5e9", "📱", "APP") },
    { id: "diamond", group: "life", label: "Diamond xAI", src: svgIconUri("#4338ca", "#f5d061", "💎", "xAI") },
    { id: "goal", group: "life", label: "Mục tiêu", src: svgIconUri("#b91c1c", "#f59e0b", "🎯", "GOAL") },
    { id: "clock", group: "life", label: "Đồng hồ", src: svgIconUri("#0f766e", "#eab308", "⏰", "TIME") },
    { id: "flowstep", group: "life", label: "Khung bước quy trình", src: svgIconUri("#075985", "#1e3a8a", "B+", "BƯỚC") },
    { id: "arrowbox", group: "life", label: "Mũi tên luồng", src: svgIconUri("#92400e", "#f5d061", "→", "LUỒNG") },
  ];

  // =========================================================================
  // 4. XƯỞNG VẼ CANVAS KHỔNG LỒ TRANG 18 (ANTIGRAVITY-READY)
  // =========================================================================
  const GC_STORAGE_KEY = "ktcs_v18_giant_canvas_v1";
  const GC_CUSTOM_ICONS_KEY = "ktcs_v18_custom_icons_v1";

  let gcState = {
    nodes: [],
    edges: [],
  };
  let gcHistory = [];
  let gcRedo = [];
  let gcSelectedId = null;
  let gcConnectMode = false;
  let gcConnectSrcId = null;
  let gcClipboardNode = null;
  let gcBound = false;

  function loadGcState() {
    try {
      const raw = localStorage.getItem(GC_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.nodes) && Array.isArray(parsed.edges) && parsed.nodes.length) {
          gcState = parsed;
          return;
        }
      }
    } catch (_) {}
    // Mẫu khởi đầu trực quan sẵn 4 bước (GitHub -> Antigravity -> 3 Ngăn Lego -> Diamond xAI)
    gcState = {
      nodes: [
        { id: "n1", step: "B1", label: "GitHub kc2027.life", x: 30, y: 200, w: 162, h: 112, border: "#f5d061", bg: "#0b1b3a", icon: OFFLINE_ICONS[4].src },
        { id: "n2", step: "B2", label: "Google Antigravity", x: 305, y: 200, w: 168, h: 112, border: "#38bdf8", bg: "#0b2248", icon: OFFLINE_ICONS[0].src },
        { id: "n3", step: "B3", label: "3 Ngăn Lego (core/custom)", x: 585, y: 200, w: 186, h: 112, border: "#34d399", bg: "#08292b", icon: OFFLINE_ICONS[10].src },
        { id: "n4", step: "B4", label: "Kênh Zalo & YouTube", x: 895, y: 100, w: 170, h: 106, border: "#38bdf8", bg: "#0b1b3a", icon: OFFLINE_ICONS[11].src },
        { id: "n5", step: "B5", label: "Diamond xAI 2027", x: 895, y: 300, w: 170, h: 106, border: "#f5d061", bg: "#1c193f", icon: OFFLINE_ICONS[19].src },
      ],
      edges: [
        { id: "e1", from: "n1", to: "n2", label: "Lệnh 5 Khối" },
        { id: "e2", from: "n2", to: "n3", label: "Tự Dựng Sạch" },
        { id: "e3", from: "n3", to: "n4", label: "Chia Sẻ Sạch" },
        { id: "e4", from: "n3", to: "n5", label: "Di Sản 2027" },
      ],
    };
  }

  function saveGcState(pushHistory) {
    if (pushHistory) {
      gcHistory.push(JSON.stringify(gcState));
      if (gcHistory.length > 40) gcHistory.shift();
      gcRedo = [];
    }
    try { localStorage.setItem(GC_STORAGE_KEY, JSON.stringify(gcState)); } catch (_) {}
  }

  function loadCustomIcons() {
    try {
      const arr = JSON.parse(localStorage.getItem(GC_CUSTOM_ICONS_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  }

  function saveCustomIcons(arr) {
    try { localStorage.setItem(GC_CUSTOM_ICONS_KEY, JSON.stringify(arr.slice(0, 30))); } catch (_) {}
  }

  function ensureGiantCanvasDom() {
    if (document.getElementById("ktcsGiantCanvasStudio")) return;
    loadGcState();

    const wrap = document.createElement("div");
    wrap.id = "ktcsGiantCanvasStudio";
    wrap.innerHTML = `
      <div class="gc-topbar">
        <div class="gc-top-left">
          <span class="gc-title-pill">🧩 CANVAS KHỔNG LỒ</span>
          <button type="button" class="gc-btn" id="gcToggleSide" title="Thu gọn / Mở kho biểu tượng">☰ Icon</button>
          <button type="button" class="gc-btn" id="gcAddBox">➕ Khối</button>
          <button type="button" class="gc-btn cyan" id="gcConnectBtn">🔗 Nối</button>
          <button type="button" class="gc-btn" id="gcDupBtn" title="Nhân bản (Ctrl+D)">⧉</button>
          <button type="button" class="gc-btn" id="gcUndoBtn" title="Hoàn tác (Ctrl+Z)">↩</button>
          <button type="button" class="gc-btn" id="gcRedoBtn" title="Làm lại (Ctrl+Y)">↪</button>
          <input type="color" id="gcColorPick" value="#f5d061" title="Đổi màu viền khối đang chọn" style="width:24px;height:26px;border:none;background:transparent;cursor:pointer;" />
          <label class="gc-btn" style="cursor:pointer;" title="Chèn ảnh/icon riêng & lưu vào ngăn cá nhân">➕ Ảnh<input type="file" id="gcUploadIcon" accept="image/*" style="display:none;" /></label>
          <button type="button" class="gc-btn" id="gcClearBtn" title="Xóa sạch Canvas">🗑️</button>
        </div>
        <div class="gc-top-right">
          <button type="button" class="gc-btn emerald" id="gcCopyImgBtn" title="Copy Ảnh Canvas (Ctrl+Shift+C)">📸 Copy Ảnh</button>
          <button type="button" class="gc-btn" id="gcSavePngBtn" title="Tải PNG 2x Sắc Nét">💾 PNG 2x</button>
          <button type="button" class="gc-btn gold" id="gcExportAgBtn" title="Copy Lệnh + Sơ Đồ Cho Antigravity (Ảnh + JSON/Mermaid)">🤖 Copy Lệnh + Sơ Đồ</button>
          <button type="button" class="gc-btn" id="gcSaveFolderBtn" title="Lưu Vào Thư Mục custom/canvas_saves/">💾 Lưu</button>
          <button type="button" class="gc-btn" id="gcOpenFolderBtn" title="Mở Thư Mục">📂</button>
          <button type="button" class="gc-btn cyan" id="gcFsBtn" title="Phóng Toàn Màn Hình 100vw x 96dvh">⛶ 100vw</button>
          <button type="button" class="gc-btn" id="gcCloseBtn" title="Đóng Canvas">✕</button>
        </div>
      </div>
      <div class="gc-body">
        <aside class="gc-sidebar" id="gcSidebar">
          <div>
            <div class="gc-group-title">🤖 AI &amp; Kho Nguồn Mở</div>
            <div class="gc-icon-grid" id="gcIconsAi"></div>
          </div>
          <div>
            <div class="gc-group-title">🌐 Kênh &amp; Cuộc Sống</div>
            <div class="gc-icon-grid" id="gcIconsLife"></div>
          </div>
          <div>
            <div class="gc-group-title">⭐ Biểu Tượng Cá Nhân</div>
            <div class="gc-icon-grid" id="gcIconsCustom"></div>
          </div>
        </aside>
        <div class="gc-stage-wrap" id="gcStageWrap" tabindex="0">
          <svg id="gcEdgeLayer" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <marker id="gcArrowGold" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto">
                <path d="M0,1 L11,6 L0,11 L2.5,6 Z" fill="#f5d061" />
              </marker>
            </defs>
          </svg>
          <div id="gcNodeLayer"></div>
        </div>
      </div>
      <div class="gc-statusbar">
        <span id="gcStatusText">💡 Mẹo: Bấm Icon để thả · Kéo góc phải dưới để đổi cỡ · Ctrl+V dán ảnh/chữ từ Clipboard · Nhấn đúp chữ để sửa nhãn.</span>
        <span id="gcCountText">0 khối · 0 mũi tên</span>
      </div>
    `;
    document.body.appendChild(wrap);

    // Modal xem nhanh JSON / Mermaid / Siêu Câu Lệnh 5 Khối cho Antigravity
    const expModal = document.createElement("div");
    expModal.className = "modal-backdrop";
    expModal.id = "gcExportModal";
    expModal.onclick = () => expModal.classList.remove("open");
    expModal.innerHTML = `
      <div class="modal-card" onclick="event.stopPropagation()">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
          <h2 style="color:#fde047;font-size:1.1rem;font-weight:900;">🤖 Đã Đóng Gói Ảnh + Mermaid + JSON + Lệnh 5 Khối Cho Google Antigravity</h2>
          <button type="button" class="nav-btn" onclick="document.getElementById('gcExportModal').classList.remove('open')">✕ Đóng</button>
        </div>
        <p style="font-size:0.84rem;color:#7dd3fc;margin-bottom:8px;">Dán trực tiếp nội dung bên dưới kèm ảnh Canvas (bấm <b>📸 Copy Ảnh Canvas</b>) vào Google Antigravity, ChatGPT, Claude hoặc Gemini để AI thực thi đúng 100% ý đồ sơ đồ!</p>
        <textarea id="gcExportText" readonly></textarea>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
          <button type="button" class="btn-top btn-speak" id="gcCopyExportAgain">📋 Copy Lại Toàn Bộ</button>
          <button type="button" class="btn-top btn-flow" id="gcCopyPngFromModal">📸 Copy Ảnh Canvas</button>
        </div>
      </div>
    `;
    document.body.appendChild(expModal);

    renderIconSidebars();
    bindGiantCanvasEvents();
    renderGiantCanvas();
  }

  function renderIconSidebars() {
    const aiEl = document.getElementById("gcIconsAi");
    const lifeEl = document.getElementById("gcIconsLife");
    const custEl = document.getElementById("gcIconsCustom");
    if (!aiEl || !lifeEl || !custEl) return;

    const makeChip = (ico) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gc-icon-chip";
      btn.innerHTML = `<img src="${ico.src}" alt="" /><span>${escHtml(ico.label)}</span>`;
      btn.addEventListener("click", () => addCanvasNode({ label: ico.label, icon: ico.src }));
      return btn;
    };

    aiEl.innerHTML = "";
    lifeEl.innerHTML = "";
    OFFLINE_ICONS.filter((x) => x.group === "ai").forEach((x) => aiEl.appendChild(makeChip(x)));
    OFFLINE_ICONS.filter((x) => x.group === "life").forEach((x) => lifeEl.appendChild(makeChip(x)));

    const customs = loadCustomIcons();
    custEl.innerHTML = "";
    if (!customs.length) {
      custEl.innerHTML = `<div style="grid-column:span 2;font-size:0.65rem;color:#94a3b8;text-align:center;padding:4px;">Bấm ➕ Ảnh Riêng để lưu icon cá nhân</div>`;
    } else {
      customs.forEach((x) => custEl.appendChild(makeChip(x)));
    }
  }

  function nextStepLabel() {
    return "B" + (gcState.nodes.length + 1);
  }

  function addCanvasNode(opts) {
    saveGcState(true);
    const stage = document.getElementById("gcStageWrap");
    const sw = stage ? stage.clientWidth : 900;
    const sh = stage ? stage.clientHeight : 560;
    const offset = (gcState.nodes.length % 7) * 28;
    const node = {
      id: "n_" + Date.now() + "_" + Math.floor(Math.random() * 999),
      step: opts.step || nextStepLabel(),
      label: opts.label || "Bước mới",
      x: typeof opts.x === "number" ? opts.x : Math.max(40, Math.min(sw - 220, 120 + offset)),
      y: typeof opts.y === "number" ? opts.y : Math.max(40, Math.min(sh - 140, 120 + offset)),
      w: opts.w || 168,
      h: opts.h || 108,
      border: opts.border || "#f5d061",
      bg: opts.bg || "#0b1b3a",
      icon: opts.icon || "",
    };
    gcState.nodes.push(node);
    gcSelectedId = node.id;
    saveGcState(false);
    renderGiantCanvas();
    return node;
  }

  function renderGiantCanvas() {
    const nodeLayer = document.getElementById("gcNodeLayer");
    const edgeLayer = document.getElementById("gcEdgeLayer");
    if (!nodeLayer || !edgeLayer) return;

    nodeLayer.innerHTML = "";
    const byId = {};
    gcState.nodes.forEach((n) => { byId[n.id] = n; });

    // Vẽ đường nối mũi tên có hướng SVG
    const defs = edgeLayer.querySelector("defs")?.outerHTML || "";
    const edgeParts = [];
    gcState.edges.forEach((e) => {
      const a = byId[e.from];
      const b = byId[e.to];
      if (!a || !b) return;
      const x1 = a.x + a.w / 2;
      const y1 = a.y + a.h / 2;
      const x2 = b.x + b.w / 2;
      const y2 = b.y + b.h / 2;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const padA = Math.min(a.w, a.h) * 0.45;
      const padB = Math.min(b.w, b.h) * 0.52;
      const sx = x1 + (dx / len) * padA;
      const sy = y1 + (dy / len) * padA;
      const ex = x2 - (dx / len) * padB;
      const ey = y2 - (dy / len) * padB;
      const mx = (sx + ex) / 2;
      const my = (sy + ey) / 2;
      edgeParts.push(`<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="#f5d061" stroke-width="3" marker-end="url(#gcArrowGold)" />`);
      if (e.label) {
        edgeParts.push(`<rect x="${mx - 54}" y="${my - 12}" width="108" height="22" rx="8" fill="#07142b" stroke="#38bdf8" stroke-width="1"/>`);
        edgeParts.push(`<text x="${mx}" y="${my + 3}" text-anchor="middle" fill="#e0f2fe" font-family="Be Vietnam Pro, sans-serif" font-size="11" font-weight="700">${escHtml(e.label)}</text>`);
      }
    });
    edgeLayer.innerHTML = defs + edgeParts.join("");

    // Vẽ các khối nút kéo thả & resize
    gcState.nodes.forEach((n) => {
      const el = document.createElement("div");
      el.className = "gc-node" + (n.id === gcSelectedId ? " selected" : "") + (n.id === gcConnectSrcId ? " connect-src" : "");
      el.dataset.nodeId = n.id;
      el.style.left = n.x + "px";
      el.style.top = n.y + "px";
      el.style.width = n.w + "px";
      el.style.height = n.h + "px";
      el.style.borderColor = n.border || "#f5d061";
      el.style.background = n.bg || "#0b1b3a";

      const stepEl = document.createElement("span");
      stepEl.className = "gc-node-step";
      stepEl.textContent = n.step || "B1";
      stepEl.title = "Bấm để sửa nhãn bước (B1, B2...)";
      stepEl.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const nv = prompt("Nhập nhãn bước (ví dụ: B1, B2, B3):", n.step || "B1");
        if (nv !== null) { saveGcState(true); n.step = nv.trim() || n.step; saveGcState(false); renderGiantCanvas(); }
      });
      el.appendChild(stepEl);

      const delEl = document.createElement("button");
      delEl.type = "button";
      delEl.className = "gc-node-del";
      delEl.textContent = "✕";
      delEl.title = "Xóa khối này";
      delEl.addEventListener("click", (ev) => {
        ev.stopPropagation();
        saveGcState(true);
        gcState.nodes = gcState.nodes.filter((x) => x.id !== n.id);
        gcState.edges = gcState.edges.filter((e) => e.from !== n.id && e.to !== n.id);
        if (gcSelectedId === n.id) gcSelectedId = null;
        saveGcState(false);
        renderGiantCanvas();
      });
      el.appendChild(delEl);

      if (n.icon) {
        const img = document.createElement("img");
        img.src = n.icon;
        img.alt = "";
        el.appendChild(img);
      }

      const lbl = document.createElement("div");
      lbl.className = "gc-node-label";
      lbl.contentEditable = "true";
      lbl.textContent = n.label || "";
      lbl.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      lbl.addEventListener("blur", () => {
        const nextTxt = lbl.textContent.trim();
        if (nextTxt !== n.label) {
          saveGcState(true);
          n.label = nextTxt;
          saveGcState(false);
        }
      });
      el.appendChild(lbl);

      const rh = document.createElement("div");
      rh.className = "gc-resize-h";
      el.appendChild(rh);

      // Kéo di chuyển / nối mũi tên
      el.addEventListener("pointerdown", (ev) => {
        if (ev.target === rh || ev.target === delEl || ev.target === stepEl) return;
        ev.stopPropagation();

        if (gcConnectMode) {
          if (!gcConnectSrcId) {
            gcConnectSrcId = n.id;
            renderGiantCanvas();
            setGcStatus("🔗 Đã chọn nguồn: " + n.label + " — Giờ hãy bấm khối ĐÍCH!");
          } else if (gcConnectSrcId !== n.id) {
            saveGcState(true);
            gcState.edges.push({ id: "e_" + Date.now(), from: gcConnectSrcId, to: n.id, label: "" });
            gcConnectSrcId = null;
            gcConnectMode = false;
            document.getElementById("gcConnectBtn")?.classList.remove("active");
            saveGcState(false);
            renderGiantCanvas();
            setGcStatus("✅ Đã nối mũi tên có hướng!");
          }
          return;
        }

        gcSelectedId = n.id;
        const startX = ev.clientX;
        const startY = ev.clientY;
        const origX = n.x;
        const origY = n.y;
        let moved = false;

        const onMove = (me) => {
          const dx = me.clientX - startX;
          const dy = me.clientY - startY;
          if (Math.hypot(dx, dy) > 3 && !moved) {
            moved = true;
            saveGcState(true);
          }
          n.x = Math.max(8, origX + dx);
          n.y = Math.max(12, origY + dy);
          el.style.left = n.x + "px";
          el.style.top = n.y + "px";
          // Redraw edges fast
          const by = {};
          gcState.nodes.forEach((x) => { by[x.id] = x; });
          const d = edgeLayer.querySelector("defs")?.outerHTML || "";
          edgeLayer.innerHTML = d + gcState.edges.map((e) => {
            const a = by[e.from], b = by[e.to];
            if (!a || !b) return "";
            const ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, byc = b.y + b.h / 2;
            const ddx = bx - ax, ddy = byc - ay, ll = Math.hypot(ddx, ddy) || 1;
            const sx = ax + (ddx / ll) * Math.min(a.w, a.h) * 0.45;
            const sy = ay + (ddy / ll) * Math.min(a.w, a.h) * 0.45;
            const ex = bx - (ddx / ll) * Math.min(b.w, b.h) * 0.52;
            const ey = byc - (ddy / ll) * Math.min(b.w, b.h) * 0.52;
            const mx = (sx + ex) / 2, my = (sy + ey) / 2;
            return `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="#f5d061" stroke-width="3" marker-end="url(#gcArrowGold)" />` +
              (e.label ? `<rect x="${mx - 54}" y="${my - 12}" width="108" height="22" rx="8" fill="#07142b" stroke="#38bdf8" stroke-width="1"/><text x="${mx}" y="${my + 3}" text-anchor="middle" fill="#e0f2fe" font-family="Be Vietnam Pro, sans-serif" font-size="11" font-weight="700">${escHtml(e.label)}</text>` : "");
          }).join("");
        };
        const onUp = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          saveGcState(false);
          renderGiantCanvas();
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });

      // Resize góc phải dưới
      rh.addEventListener("pointerdown", (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
        saveGcState(true);
        const sx = ev.clientX, sy = ev.clientY, ow = n.w, oh = n.h;
        const onMove = (me) => {
          n.w = Math.max(100, ow + (me.clientX - sx));
          n.h = Math.max(66, oh + (me.clientY - sy));
          el.style.width = n.w + "px";
          el.style.height = n.h + "px";
        };
        const onUp = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          saveGcState(false);
          renderGiantCanvas();
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });

      nodeLayer.appendChild(el);
    });

    const cnt = document.getElementById("gcCountText");
    if (cnt) cnt.textContent = `${gcState.nodes.length} khối · ${gcState.edges.length} mũi tên`;
  }

  function setGcStatus(msg) {
    const el = document.getElementById("gcStatusText");
    if (el) el.textContent = msg;
    if (typeof showToast === "function") showToast(msg);
  }

  // Xuất Canvas ra PNG 2x sắc nét (auto-fit bounding box + nền sapphire sâu)
  async function renderCanvasToPngDataUrl() {
    const scale = 2;
    const pad = 64;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    if (!gcState.nodes.length) {
      minX = 0; minY = 0; maxX = 1100; maxY = 600;
    } else {
      gcState.nodes.forEach((n) => {
        minX = Math.min(minX, n.x);
        minY = Math.min(minY, n.y);
        maxX = Math.max(maxX, n.x + n.w);
        maxY = Math.max(maxY, n.y + n.h);
      });
    }
    const cw = Math.max(900, maxX - minX + pad * 2);
    const ch = Math.max(520, maxY - minY + pad * 2 + 54);
    const offX = pad - minX;
    const offY = pad - minY + 42;

    const c = document.createElement("canvas");
    c.width = cw * scale;
    c.height = ch * scale;
    const ctx = c.getContext("2d");
    ctx.scale(scale, scale);

    // Nền sapphire
    const grad = ctx.createLinearGradient(0, 0, cw, ch);
    grad.addColorStop(0, "#050d1e");
    grad.addColorStop(1, "#0a1d3e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);

    // Lưới mờ
    ctx.strokeStyle = "rgba(56,189,248,0.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x < cw; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, ch); ctx.stroke(); }
    for (let y = 0; y < ch; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cw, y); ctx.stroke(); }

    // Tiêu đề
    ctx.fillStyle = "#fde047";
    ctx.font = "900 20px 'Be Vietnam Pro', 'Segoe UI', Arial";
    ctx.fillText("KTCSxAI · SƠ ĐỒ QUY TRÌNH ANTIGRAVITY-READY", 28, 34);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "italic 700 13px 'Be Vietnam Pro', 'Segoe UI', Arial";
    ctx.fillText("Tuấn Tử Tế Từ Tâm", cw - 156, ch - 16);

    const byId = {};
    gcState.nodes.forEach((n) => { byId[n.id] = n; });

    // Mũi tên có hướng
    gcState.edges.forEach((e) => {
      const a = byId[e.from], b = byId[e.to];
      if (!a || !b) return;
      const x1 = a.x + offX + a.w / 2, y1 = a.y + offY + a.h / 2;
      const x2 = b.x + offX + b.w / 2, y2 = b.y + offY + b.h / 2;
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
      const ex = x2 - (dx / len) * (Math.min(b.w, b.h) * 0.54);
      const ey = y2 - (dy / len) * (Math.min(b.w, b.h) * 0.54);
      ctx.strokeStyle = "#f5d061";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(ex, ey); ctx.stroke();
      const ang = Math.atan2(ey - y1, ex - x1);
      ctx.fillStyle = "#f5d061";
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - 12 * Math.cos(ang - 0.45), ey - 12 * Math.sin(ang - 0.45));
      ctx.lineTo(ex - 12 * Math.cos(ang + 0.45), ey - 12 * Math.sin(ang + 0.45));
      ctx.closePath(); ctx.fill();
    });

    // Tải ảnh icon trước khi vẽ
    const loadImg = (src) => new Promise((res) => {
      if (!src) return res(null);
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = src;
    });

    for (const n of gcState.nodes) {
      const nx = n.x + offX, ny = n.y + offY;
      ctx.fillStyle = n.bg || "#0b1b3a";
      ctx.strokeStyle = n.border || "#f5d061";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(nx, ny, n.w, n.h, 14);
      else ctx.rect(nx, ny, n.w, n.h);
      ctx.fill(); ctx.stroke();

      // Badge bước
      ctx.fillStyle = "#f5d061";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(nx - 6, ny - 10, 40, 20, 10);
      else ctx.rect(nx - 6, ny - 10, 40, 20);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.font = "900 11px 'Be Vietnam Pro', Arial";
      ctx.textAlign = "center";
      ctx.fillText(n.step || "B1", nx + 14, ny + 4);

      const im = await loadImg(n.icon);
      if (im) {
        const iw = Math.min(n.w - 28, 48);
        const ih = Math.min(n.h - 42, 48);
        ctx.drawImage(im, nx + (n.w - iw) / 2, ny + 12, iw, ih);
      }

      ctx.fillStyle = "#f8fafc";
      ctx.font = "800 13px 'Be Vietnam Pro', 'Segoe UI', Arial";
      ctx.fillText(String(n.label || "").slice(0, 28), nx + n.w / 2, ny + n.h - 14);
      ctx.textAlign = "left";
    }

    return c.toDataURL("image/png");
  }

  function buildAntigravityPackage() {
    const byId = {};
    gcState.nodes.forEach((n) => { byId[n.id] = n; });
    const mermaidLines = ["flowchart LR"];
    gcState.nodes.forEach((n) => {
      const safe = String(n.label || "").replace(/"/g, "'");
      mermaidLines.push(`  ${n.id}["${n.step || "B"}: ${safe}"]`);
    });
    gcState.edges.forEach((e) => {
      if (byId[e.from] && byId[e.to]) {
        const lbl = e.label ? `|${String(e.label).replace(/\|/g, "/")}|` : "";
        mermaidLines.push(`  ${e.from} -->${lbl} ${e.to}`);
      }
    });
    const mermaid = mermaidLines.join("\n");
    const jsonCanvas = {
      schema: "ktcs-antigravity-canvas-v1",
      generatedAt: new Date().toISOString(),
      nodes: gcState.nodes.map((n) => ({ id: n.id, step: n.step, label: n.label, x: Math.round(n.x), y: Math.round(n.y), w: Math.round(n.w), h: Math.round(n.h) })),
      edges: gcState.edges.map((e) => ({ from: e.from, to: e.to, label: e.label || "" })),
    };
    const prompt = [
      "=== SIÊU CÂU LỆNH 5 KHỐI — THỰC THI SƠ ĐỒ TỪ CANVAS KTCSxAI ===",
      "1. BỐI CẢNH: Tôi là học viên KTCSxAI (tuổi 39–58) trên Windows PC, vừa vẽ xong sơ đồ quy trình trên Xưởng Vẽ Canvas Khổng Lồ (Trang 16).",
      "2. MỤC TIÊU: Đọc chính xác sơ đồ Mermaid + JSON Canvas (kèm ảnh PNG tôi dán kèm) và triển khai đúng 100% luồng từ " + (gcState.nodes[0]?.label || "Bước 1") + " đến " + (gcState.nodes[gcState.nodes.length - 1]?.label || "Bước cuối") + ".",
      "3. KIẾN TRÚC 3 NGĂN LEGO: Giữ nguyên lõi trong core/, tùy biến ở custom/, khóa mọi dữ liệu nhạy cảm trong KTCS_BI_MAT_CA_NHAN/ (ngoài .gitignore).",
      "4. BẢO MẬT 3 LỚP: Cấm chạm mật khẩu Chrome, User Data, Cookies, Login Data hay API key; cài Python bằng python -m pip; video nặng chuyển về D:\\Video\\.",
      "5. ĐẦU RA: Chạy kiểm thử 200 OK, xuất file .bat chạy 1 chạm và báo cáo ngắn gọn.",
      "",
      "```mermaid",
      mermaid,
      "```",
      "",
      "```json",
      JSON.stringify(jsonCanvas, null, 2),
      "```",
    ].join("\n");
    return { mermaid, jsonCanvas, prompt };
  }

  async function copyCanvasPngToClipboard() {
    const dataUrl = await renderCanvasToPngDataUrl();
    try {
      const resp = await fetch(dataUrl);
      const blob = await resp.blob();
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setGcStatus("📸 Đã Copy Ảnh Canvas 2x sắc nét vào Clipboard!");
        return dataUrl;
      }
    } catch (_) {}
    // Fallback download
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = "KTCSxAI_Canvas_2x.png";
    a.click();
    setGcStatus("💾 Trình duyệt chặn Copy ảnh trực tiếp — đã tải PNG 2x sắc nét!");
    return dataUrl;
  }

  function bindGiantCanvasEvents() {
    if (gcBound) return;
    gcBound = true;

    const studio = document.getElementById("ktcsGiantCanvasStudio");
    document.getElementById("gcToggleSide")?.addEventListener("click", () => {
      document.getElementById("gcSidebar")?.classList.toggle("collapsed");
    });
    document.getElementById("gcAddBox")?.addEventListener("click", () => {
      addCanvasNode({ label: "Bước quy trình mới", icon: OFFLINE_ICONS[22].src });
    });
    document.getElementById("gcConnectBtn")?.addEventListener("click", (ev) => {
      gcConnectMode = !gcConnectMode;
      gcConnectSrcId = null;
      ev.currentTarget.classList.toggle("active", gcConnectMode);
      renderGiantCanvas();
      setGcStatus(gcConnectMode ? "🔗 Chế độ Nối Mũi Tên: Bấm khối NGUỒN trước, rồi bấm khối ĐÍCH." : "Đã tắt chế độ nối mũi tên.");
    });
    document.getElementById("gcDupBtn")?.addEventListener("click", () => {
      const n = gcState.nodes.find((x) => x.id === gcSelectedId);
      if (!n) return setGcStatus("Chọn 1 khối trước khi nhân bản.");
      addCanvasNode({ ...n, x: n.x + 36, y: n.y + 36, step: nextStepLabel() });
    });
    document.getElementById("gcUndoBtn")?.addEventListener("click", () => {
      if (!gcHistory.length) return;
      gcRedo.push(JSON.stringify(gcState));
      gcState = JSON.parse(gcHistory.pop());
      saveGcState(false); renderGiantCanvas();
    });
    document.getElementById("gcRedoBtn")?.addEventListener("click", () => {
      if (!gcRedo.length) return;
      gcHistory.push(JSON.stringify(gcState));
      gcState = JSON.parse(gcRedo.pop());
      saveGcState(false); renderGiantCanvas();
    });
    document.getElementById("gcColorPick")?.addEventListener("input", (ev) => {
      const n = gcState.nodes.find((x) => x.id === gcSelectedId);
      if (!n) return;
      n.border = ev.target.value;
      saveGcState(false); renderGiantCanvas();
    });
    document.getElementById("gcUploadIcon")?.addEventListener("change", (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        const customs = loadCustomIcons();
        const label = file.name.replace(/\.[^.]+$/, "").slice(0, 18);
        customs.unshift({ id: "c_" + Date.now(), group: "custom", label, src: dataUrl });
        saveCustomIcons(customs);
        renderIconSidebars();
        addCanvasNode({ label, icon: dataUrl, w: 170, h: 120 });
      };
      reader.readAsDataURL(file);
    });
    document.getElementById("gcClearBtn")?.addEventListener("click", () => {
      if (!confirm("Xóa sạch toàn bộ khối trên Canvas?")) return;
      saveGcState(true);
      gcState = { nodes: [], edges: [] };
      gcSelectedId = null;
      saveGcState(false); renderGiantCanvas();
    });
    document.getElementById("gcCopyImgBtn")?.addEventListener("click", copyCanvasPngToClipboard);
    document.getElementById("gcSavePngBtn")?.addEventListener("click", async () => {
      const url = await renderCanvasToPngDataUrl();
      const a = document.createElement("a");
      a.href = url;
      a.download = "KTCSxAI_Canvas_2x_" + new Date().toISOString().slice(0, 10) + ".png";
      a.click();
      setGcStatus("💾 Đã tải ảnh Canvas PNG 2x sắc nét!");
    });
    document.getElementById("gcExportAgBtn")?.addEventListener("click", () => {
      const pkg = buildAntigravityPackage();
      const txtEl = document.getElementById("gcExportText");
      if (txtEl) txtEl.value = pkg.prompt;
      try { navigator.clipboard.writeText(pkg.prompt); } catch (_) {}
      document.getElementById("gcExportModal")?.classList.add("open");
      setGcStatus("🤖 Đã Copy Siêu Câu Lệnh + Mermaid + JSON Canvas cho Google Antigravity!");
    });
    document.getElementById("gcCopyExportAgain")?.addEventListener("click", () => {
      const v = document.getElementById("gcExportText")?.value || "";
      try { navigator.clipboard.writeText(v); setGcStatus("📋 Đã copy lại toàn bộ!"); } catch (_) {}
    });
    document.getElementById("gcCopyPngFromModal")?.addEventListener("click", copyCanvasPngToClipboard);
    document.getElementById("gcSaveFolderBtn")?.addEventListener("click", async () => {
      const pkg = buildAntigravityPackage();
      const pngDataUrl = await renderCanvasToPngDataUrl();
      try {
        const res = await fetch("/api/save-canvas-file", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "so_do_trang_18", json: pkg.jsonCanvas, mermaid: pkg.mermaid, pngDataUrl }),
        });
        const j = await res.json();
        if (j && j.ok) return setGcStatus("💾 Đã lưu JSON + Mermaid + PNG vào " + j.dir);
      } catch (_) {}
      // Fallback download JSON
      const blob = new Blob([JSON.stringify(pkg.jsonCanvas, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "ktcs_canvas.json";
      a.click();
      setGcStatus("💾 Đã tải xuống file JSON Canvas!");
    });
    document.getElementById("gcOpenFolderBtn")?.addEventListener("click", () => {
      if (typeof window.ktcsOpenFolder === "function") window.ktcsOpenFolder();
    });
    document.getElementById("gcFsBtn")?.addEventListener("click", (ev) => {
      const fs = studio.classList.toggle("giant-fs");
      ev.currentTarget.textContent = fs ? "🗗 Thu" : "⛶ 100vw";
    });
    document.getElementById("gcCloseBtn")?.addEventListener("click", () => {
      studio.classList.remove("open", "giant-fs");
    });

    // Dán trực tiếp từ Clipboard (Ctrl+V: ảnh, PNG/SVG, logo, đoạn chữ)
    document.addEventListener("paste", (ev) => {
      if (!studio.classList.contains("open")) return;
      const activeTag = (document.activeElement?.tagName || "").toLowerCase();
      if (activeTag === "input" || activeTag === "textarea" || document.activeElement?.isContentEditable) return;

      const items = ev.clipboardData?.items || [];
      for (const it of items) {
        if (it.type && it.type.startsWith("image/")) {
          const f = it.getAsFile();
          if (f) {
            ev.preventDefault();
            const r = new FileReader();
            r.onload = () => addCanvasNode({ label: "Ảnh vừa dán", icon: String(r.result || ""), w: 200, h: 140 });
            r.readAsDataURL(f);
            setGcStatus("📋 Đã dán ảnh trực tiếp từ Clipboard lên Canvas!");
            return;
          }
        }
      }
      const txt = ev.clipboardData?.getData("text/plain") || "";
      if (txt.trim()) {
        ev.preventDefault();
        addCanvasNode({ label: txt.trim().slice(0, 60), border: "#38bdf8" });
        setGcStatus("📋 Đã dán nội dung chữ từ Clipboard lên Canvas!");
      }
    });

    // Phím tắt trong Canvas
    document.addEventListener("keydown", (ev) => {
      if (!studio.classList.contains("open")) return;
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      const editing = tag === "input" || tag === "textarea" || document.activeElement?.isContentEditable;

      if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && ev.key.toLowerCase() === "c") {
        ev.preventDefault();
        copyCanvasPngToClipboard();
        return;
      }
      if (editing) return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "c") {
        const n = gcState.nodes.find((x) => x.id === gcSelectedId);
        if (n) { gcClipboardNode = JSON.parse(JSON.stringify(n)); setGcStatus("Đã copy khối: " + n.label); }
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "v" && gcClipboardNode) {
        // Nếu paste event không mang dữ liệu clipboard ngoài, nhân bản khối nội bộ
        setTimeout(() => {}, 10);
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "d") {
        const n = gcState.nodes.find((x) => x.id === gcSelectedId);
        if (n) { ev.preventDefault(); addCanvasNode({ ...n, x: n.x + 32, y: n.y + 32, step: nextStepLabel() }); }
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
        ev.preventDefault();
        document.getElementById("gcUndoBtn")?.click();
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y") {
        ev.preventDefault();
        document.getElementById("gcRedoBtn")?.click();
      } else if (ev.key === "Delete" && gcSelectedId) {
        saveGcState(true);
        gcState.nodes = gcState.nodes.filter((x) => x.id !== gcSelectedId);
        gcState.edges = gcState.edges.filter((e) => e.from !== gcSelectedId && e.to !== gcSelectedId);
        gcSelectedId = null;
        saveGcState(false); renderGiantCanvas();
      }
    });
  }

  window.openVisualCanvasStudio = function () {
    ensureGiantCanvasDom();
    const st = document.getElementById("ktcsGiantCanvasStudio");
    if (st) {
      st.classList.add("open");
      renderGiantCanvas();
    }
  };
  window.ktcsBuildAntigravityPackage = buildAntigravityPackage;
  window.ktcsRenderCanvasToPngDataUrl = renderCanvasToPngDataUrl;

  // =========================================================================
  // 5. PHÍM DỪNG KHẨN CẤP CTRL + SHIFT + Q & GẮN KẾT SLIDE
  // =========================================================================
  document.addEventListener("keydown", (ev) => {
    if (ev.ctrlKey && ev.shiftKey && ev.key.toLowerCase() === "q") {
      ev.preventDefault();
      window.ktcsStopMediaCycle();
      cardAutoEnabled = false;
      try { window.KTCSAudioLock?.manualStopAll?.(); } catch (_) {}
      if (typeof showToast === "function") showToast("🛑 ĐÃ DỪNG KHẨN CẤP (Ctrl + Shift + Q)");
    }
  });

  function hookSlideRender() {
    if (typeof window.ktcsStopMediaCycle === "function" && !window.__ktcsOrigStopCycle) {
      // đã override ở trên
    }
    const origGoTo = window.goToSlide;
    if (typeof origGoTo === "function" && !origGoTo._v18Wrapped) {
      const wrapped = function (idx) {
        window.ktcsStopMediaCycle();
        origGoTo.apply(this, arguments);
        setTimeout(() => {
          v18CurrentLayer = "video";
          v18SyncDockUI();
          injectCardAutoFlipControl();
          window.ktcsStartMediaCycle(true);
        }, 120);
      };
      wrapped._v18Wrapped = true;
      window.goToSlide = wrapped;
    }

    const origPrev = window.prevSlide;
    if (typeof origPrev === "function" && !origPrev._v18Wrapped) {
      const w = function () {
        window.ktcsStopMediaCycle();
        origPrev.apply(this, arguments);
        setTimeout(() => { v18CurrentLayer = "video"; v18SyncDockUI(); injectCardAutoFlipControl(); window.ktcsStartMediaCycle(true); }, 120);
      };
      w._v18Wrapped = true;
      window.prevSlide = w;
    }
    const origNext = window.nextSlide;
    if (typeof origNext === "function" && !origNext._v18Wrapped) {
      const w = function () {
        window.ktcsStopMediaCycle();
        origNext.apply(this, arguments);
        setTimeout(() => { v18CurrentLayer = "video"; v18SyncDockUI(); injectCardAutoFlipControl(); window.ktcsStartMediaCycle(true); }, 120);
      };
      w._v18Wrapped = true;
      window.nextSlide = w;
    }
  }

  // Khởi động sạch sau khi ktcs_engine.js tải xong
  function bootV18() {
    ensureGiantCanvasDom();
    hookSlideRender();
    v18SyncDockUI();
    injectCardAutoFlipControl();
    startCardAutoFlipLoop();
    // Quan sát DOM để giữ thanh đáy 36px 5 nút + nút lật chậm thẻ luôn đồng bộ sau mọi lần renderSlide()
    const container = document.getElementById("slideContainer");
    if (container && window.MutationObserver && !container.getAttribute("data-v18-obs")) {
      container.setAttribute("data-v18-obs", "1");
      const obs = new MutationObserver(() => {
        if (v18SyncQueued) return;
        v18SyncQueued = true;
        setTimeout(() => {
          v18SyncQueued = false;
          v18SyncDockUI();
          injectCardAutoFlipControl();
        }, 80);
      });
      obs.observe(container, { childList: true });
    }
    // Khởi chạy vòng lật 3D 5 lớp chậm rãi
    setTimeout(() => {
      v18SyncDockUI();
      injectCardAutoFlipControl();
      window.ktcsStartMediaCycle(true);
      const qp = new URLSearchParams(location.search);
      if (qp.get("canvas") === "1" || location.hash === "#canvas") {
        window.openVisualCanvasStudio();
      }
    }, 520);
  }

  // Đợi ktcs_engine.js tải xong rồi mới bootV18
  window.addEventListener("ktcsEngineReady", () => setTimeout(bootV18, 120));
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(bootV18, 650));
  } else {
    setTimeout(bootV18, 650);
  }
})();


/* === KTCS 23/12/2026: Copy 1 Chạm Siêu Câu Lệnh Gọn (Trang 11) + Ctrl+Shift+Q === */
window.ktcsCopyStudentPrompt11 = function () {
  const el = document.getElementById('studentPromptText11');
  const txt = el ? el.textContent.trim() : '';
  if (!txt) return;
  const done = function () {
    const btn = document.getElementById('btnCopyStudentPrompt11');
    if (btn) {
      btn.textContent = '✅ Đã copy 1 chạm!';
      btn.style.background = '#34d399';
      setTimeout(() => { btn.textContent = '📋 Copy 1 Chạm'; btn.style.background = '#f5d061'; }, 2400);
    }
    if (typeof showToast === 'function') showToast('✅ Đã copy trọn Siêu Câu Lệnh Gọn (không dính cổng 9222)!');
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(done).catch(() => {
      const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); document.body.removeChild(ta); done();
    });
  } else {
    const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); document.body.removeChild(ta); done();
  }
};
