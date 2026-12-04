/* ══════════════════════════════════════════════════════════
   Reader — 한 권을 펼치는 화면
   · 좌우 스와이프 / 화면 양옆 터치로 책장 넘김
   · ☰ 회차 선택, 가 글꼴·테마, ← 책장
   · 책별·회차별 읽던 자리 자동 저장
   ══════════════════════════════════════════════════════════ */
window.Reader = (function () {
  const $ = (id) => document.getElementById(id);

  const el = {};
  let built = false;

  const state = {
    book: null,
    chapterIdx: 0,
    pageRatio: 0,
    pageIdx: 0,
    totalPages: 1,
    pageWidth: 360,
    theme: 'paper',
    font: 'Hahmlet',
    size: 17
  };

  let onExit = null;
  let toastTimer = null;

  function build() {
    if (built) return;
    built = true;

    el.screen = $('readerScreen');
    el.viewport = $('viewport');
    el.track = $('track');
    el.chapterContent = $('chapterContent');
    el.statusTop = $('statusTop');
    el.statusChapter = $('statusChapter');
    el.statusPage = $('statusPage');
    el.hudTitle = $('hudTitle');
    el.pageSlider = $('pageSlider');
    el.sliderPageLabel = $('sliderPageLabel');
    el.totalProgressLabel = $('totalProgressLabel');
    el.btnPrevChap = $('btnPrevChap');
    el.btnNextChap = $('btnNextChap');
    el.tocDrawer = $('tocDrawer');
    el.tocList = $('tocList');
    el.tocBook = $('tocBook');
    el.settingsSheet = $('settingsSheet');
    el.backdrop = $('backdrop');
    el.toast = $('toast');

    const cfg = WEStore.cfg.get();
    state.theme = cfg.theme;
    state.font = cfg.font;
    state.size = cfg.size;

    bindEvents();
  }

  function bindEvents() {
    $('btnShelf').addEventListener('click', () => exit());
    $('btnHudShelf').addEventListener('click', () => exit());
    $('btnHudLock').addEventListener('click', () => {
      if (onExit) onExit({ lock: true });
    });

    $('btnToc').addEventListener('click', openToc);
    $('btnQuickToc').addEventListener('click', (e) => {
      e.stopPropagation();
      openToc();
    });
    $('btnQuickSettings').addEventListener('click', (e) => {
      e.stopPropagation();
      openSettings();
    });
    $('btnHudSettings').addEventListener('click', () => {
      el.tocDrawer.classList.remove('open');
      el.settingsSheet.classList.add('open');
      el.backdrop.classList.add('open');
    });
    $('btnCloseToc').addEventListener('click', closeOverlays);
    $('btnSheetDone').addEventListener('click', closeOverlays);
    el.backdrop.addEventListener('click', closeOverlays);

    el.pageSlider.addEventListener('input', (e) => {
      goToPage(parseInt(e.target.value, 10) - 1, false, true);
    });

    el.btnPrevChap.addEventListener('click', () => {
      if (state.chapterIdx > 0) loadChapter(state.chapterIdx - 1, 0, true);
    });
    el.btnNextChap.addEventListener('click', () => {
      if (state.book && state.chapterIdx < state.book.chapters.length - 1) {
        loadChapter(state.chapterIdx + 1, 0, true);
      }
    });

    $('themeBtns').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.theme = btn.dataset.val;
      applyAppearance(true);
    });
    $('fontBtns').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.font = btn.dataset.val;
      applyAppearance(true);
      requestAnimationFrame(() => layoutPages(true));
    });
    $('sizeBtns').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.size = Number(btn.dataset.val);
      applyAppearance(true);
      requestAnimationFrame(() => layoutPages(true));
    });

    window.addEventListener('resize', () => {
      if (!isActive()) return;
      requestAnimationFrame(() => layoutPages(true));
    });

    window.addEventListener('keydown', (e) => {
      if (!isActive()) return;
      if (el.tocDrawer.classList.contains('open') || el.settingsSheet.classList.contains('open')) {
        if (e.key === 'Escape') closeOverlays();
        return;
      }
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        nextPage();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prevPage();
      } else if (e.key === 'Escape') {
        document.body.classList.remove('hud-open');
      }
    });

    bindGestures();
  }

  /* ── 제스처 ───────────────────────────────────────────── */
  function bindGestures() {
    let startX = 0;
    let startY = 0;
    let deltaX = 0;
    let swiping = false;
    let startTime = 0;

    el.viewport.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        deltaX = 0;
        swiping = false;
        startTime = Date.now();
        el.track.classList.remove('animating');
      },
      { passive: true }
    );

    el.viewport.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - startX;
        const dy = e.touches[0].clientY - startY;
        if (!swiping && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          swiping = true;
        }
        if (!swiping) return;
        deltaX = dx;
        const base = -state.pageIdx * state.pageWidth;
        const atEdge =
          (state.pageIdx === 0 && dx > 0) ||
          (state.pageIdx === state.totalPages - 1 && dx < 0);
        const offset = atEdge ? dx * 0.32 : dx;
        el.track.style.transform = 'translate3d(' + (base + offset) + 'px, 0, 0)';
      },
      { passive: true }
    );

    el.viewport.addEventListener(
      'touchend',
      () => {
        if (!swiping) return;
        const dt = Date.now() - startTime;
        const threshold = dt < 250 ? 28 : state.pageWidth * 0.18;
        if (deltaX < -threshold) nextPage();
        else if (deltaX > threshold) prevPage();
        else goToPage(state.pageIdx, true, false);
        swiping = false;
        // 스와이프 직후 발생하는 click 이 페이지를 한 번 더 넘기지 않게 합니다.
        suppressClick = true;
        setTimeout(() => {
          suppressClick = false;
        }, 320);
      },
      { passive: true }
    );

    el.viewport.addEventListener('click', (e) => {
      if (suppressClick) return;
      const rect = el.viewport.getBoundingClientRect();
      const xRatio = (e.clientX - rect.left) / rect.width;

      if (document.body.classList.contains('hud-open')) {
        document.body.classList.remove('hud-open');
        return;
      }
      if (el.tocDrawer.classList.contains('open') || el.settingsSheet.classList.contains('open')) {
        return;
      }
      if (xRatio < 0.28) prevPage();
      else if (xRatio > 0.72) nextPage();
      else document.body.classList.toggle('hud-open');
    });
  }

  let suppressClick = false;

  /* ── 표시 설정 ────────────────────────────────────────── */
  function applyAppearance(save) {
    if (state.theme === 'paper') el.screen.removeAttribute('data-theme');
    else el.screen.setAttribute('data-theme', state.theme);

    const fontStack =
      state.font === 'Hahmlet'
        ? "'Hahmlet', 'Nanum Myeongjo', 'AppleMyungjo', 'Apple SD Gothic Neo', serif"
        : "'Pretendard', -apple-system, 'Apple SD Gothic Neo', sans-serif";
    el.screen.style.setProperty('--font-family', fontStack);
    el.screen.style.setProperty('--font-size', state.size + 'px');

    document.querySelectorAll('#themeBtns .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === state.theme);
    });
    document.querySelectorAll('#fontBtns .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === state.font);
    });
    document.querySelectorAll('#sizeBtns .seg-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.val) === state.size);
    });

    if (save) {
      WEStore.cfg.set({ theme: state.theme, font: state.font, size: state.size });
    }
  }

  /* ── 쪽 나누기 ───────────────────────────────────────── */
  function measure() {
    state.pageWidth = el.viewport.clientWidth || window.innerWidth;
    el.track.style.columnWidth = state.pageWidth + 'px';
    el.track.style.width = state.pageWidth + 'px';
    void el.track.offsetWidth;
    state.totalPages = Math.max(1, Math.round(el.track.scrollWidth / state.pageWidth));
  }

  function layoutPages(keepRatio) {
    measure();
    if (keepRatio) {
      state.pageIdx = Math.min(
        state.totalPages - 1,
        Math.max(0, Math.round(state.pageRatio * (state.totalPages - 1)))
      );
    } else {
      state.pageIdx = Math.min(state.totalPages - 1, Math.max(0, state.pageIdx));
    }
    goToPage(state.pageIdx, false, false);
  }

  function saveProgress() {
    if (!state.book) return;
    const ratio =
      state.totalPages > 1 ? state.pageIdx / (state.totalPages - 1) : 0;
    state.pageRatio = ratio;
    WEStore.progress.set(state.book.id, {
      c: state.chapterIdx,
      r: ratio
    });
  }

  /* ── 회차 그리기 ──────────────────────────────────────── */
  function renderToc(doneIdx) {
    if (!state.book) return;
    el.tocBook.textContent = state.book.title;
    el.tocList.innerHTML = '';
    const frag = document.createDocumentFragment();
    state.book.chapters.forEach((ch, idx) => {
      const btn = document.createElement('button');
      btn.className = 'toc-item';
      if (idx === state.chapterIdx) btn.classList.add('active');
      else if (idx < (doneIdx || 0)) btn.classList.add('done');
      btn.textContent = ch.title;
      btn.addEventListener('click', () => {
        closeOverlays();
        document.body.classList.remove('hud-open');
        loadChapter(idx, 0, true);
      });
      frag.appendChild(btn);
    });
    el.tocList.appendChild(frag);
  }

  function loadChapter(idx, targetPage, save) {
    if (!state.book) return;
    const total = state.book.chapters.length;
    state.chapterIdx = Math.min(Math.max(idx, 0), total - 1);
    const ch = state.book.chapters[state.chapterIdx];

    el.chapterContent.innerHTML = '';
    const h = document.createElement('h1');
    h.className = 'chapter-heading';
    h.textContent = ch.title;
    el.chapterContent.appendChild(h);

    const frag = document.createDocumentFragment();
    ch.paragraphs.forEach((text) => {
      const p = document.createElement('p');
      if (text.startsWith('"') || text.startsWith('“') || text.startsWith("'")) {
        p.className = 'dialogue';
      }
      p.textContent = text;
      frag.appendChild(p);
    });
    el.chapterContent.appendChild(frag);

    const saved = WEStore.progress.get(state.book.id);
    renderToc(saved ? saved.c : 0);

    requestAnimationFrame(() => {
      measure();
      if (targetPage === 'end') {
        state.pageIdx = state.totalPages - 1;
      } else if (targetPage === 'ratio') {
        state.pageIdx = Math.min(
          state.totalPages - 1,
          Math.max(0, Math.round(state.pageRatio * (state.totalPages - 1)))
        );
      } else {
        state.pageIdx = Math.min(state.totalPages - 1, Math.max(0, Number(targetPage) || 0));
      }
      goToPage(state.pageIdx, false, save);
      if (el.pageSlider) {
        el.pageSlider.max = state.totalPages;
        el.pageSlider.value = state.pageIdx + 1;
      }
    });
  }

  function goToPage(idx, animate, save) {
    if (!state.book) return;
    state.pageIdx = Math.min(state.totalPages - 1, Math.max(0, idx));
    el.track.classList.toggle('animating', !!animate);
    el.track.style.transform = 'translate3d(' + -state.pageIdx * state.pageWidth + 'px, 0, 0)';

    const ch = state.book.chapters[state.chapterIdx];
    const total = state.book.chapters.length;

    el.statusTop.textContent = ch.title;
    el.hudTitle.textContent = ch.title;
    el.statusChapter.textContent = state.chapterIdx + 1 + ' / ' + total + '화';
    el.statusPage.textContent = state.pageIdx + 1 + ' / ' + state.totalPages;

    el.pageSlider.max = state.totalPages;
    el.pageSlider.value = state.pageIdx + 1;
    el.sliderPageLabel.textContent = state.pageIdx + 1 + '/' + state.totalPages;

    const progress =
      (state.chapterIdx + (state.pageIdx + 1) / state.totalPages) / total;
    el.totalProgressLabel.textContent = '전체 ' + Math.round(progress * 100) + '%';

    el.btnPrevChap.disabled = state.chapterIdx === 0;
    el.btnNextChap.disabled = state.chapterIdx === total - 1;

    if (save) saveProgress();
  }

  function nextPage() {
    if (!state.book) return;
    const total = state.book.chapters.length;
    if (state.pageIdx < state.totalPages - 1) {
      goToPage(state.pageIdx + 1, true, true);
    } else if (state.chapterIdx < total - 1) {
      loadChapter(state.chapterIdx + 1, 0, true);
      showToast(state.book.chapters[state.chapterIdx].title);
    } else {
      showToast('마지막 장이에요');
    }
  }

  function prevPage() {
    if (!state.book) return;
    if (state.pageIdx > 0) {
      goToPage(state.pageIdx - 1, true, true);
    } else if (state.chapterIdx > 0) {
      loadChapter(state.chapterIdx - 1, 'end', true);
      showToast(state.book.chapters[state.chapterIdx].title);
    } else {
      showToast('첫 장이에요');
    }
  }

  /* ── 겹쳐지는 창 ─────────────────────────────────────── */
  function closeOverlays() {
    el.tocDrawer.classList.remove('open');
    el.settingsSheet.classList.remove('open');
    el.backdrop.classList.remove('open');
  }

  function openToc() {
    el.settingsSheet.classList.remove('open');
    el.tocDrawer.classList.add('open');
    el.backdrop.classList.add('open');
    const active = el.tocList.querySelector('.toc-item.active');
    if (active) setTimeout(() => active.scrollIntoView({ block: 'center' }), 60);
  }

  function openSettings() {
    el.tocDrawer.classList.remove('open');
    el.settingsSheet.classList.add('open');
    el.backdrop.classList.add('open');
  }

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 1500);
  }

  function isActive() {
    return !!(el.screen && el.screen.classList.contains('is-active'));
  }

  /* ── 열고 닫기 ───────────────────────────────────────── */
  function open(book, startAt) {
    build();
    state.book = book;
    state.pageRatio = startAt && startAt.r ? startAt.r : 0;
    const startChapter =
      startAt && typeof startAt.c === 'number'
        ? Math.min(Math.max(startAt.c, 0), book.chapters.length - 1)
        : 0;

    document.body.classList.remove('hud-open');
    closeOverlays();
    el.screen.classList.add('is-active');
    el.tocBook.textContent = book.title;
    applyAppearance(false);

    requestAnimationFrame(() => {
      loadChapter(startChapter, startAt ? 'ratio' : 0, false);
    });
  }

  function exit() {
    saveProgress();
    document.body.classList.remove('hud-open');
    closeOverlays();
    el.screen.classList.remove('is-active');
    if (onExit) onExit({ lock: false });
  }

  /** 읽던 자리만 저장하고 조용히 닫습니다 (잠금 버튼용). */
  function close() {
    if (!built || !isActive()) return;
    saveProgress();
    document.body.classList.remove('hud-open');
    closeOverlays();
    el.screen.classList.remove('is-active');
  }

  function setExitHandler(fn) {
    onExit = fn;
  }

  return {
    open,
    exit,
    close,
    setExitHandler,
    isActive,
    showToast
  };
})();
