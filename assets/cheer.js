/* ══════════════════════════════════════════════════════════
   WECheer — 오늘의 한 마디 (매일 오후 12시 응원 팝업)
   · 잠금을 풀고 서재에 들어온 뒤에만 뜹니다. (잠금 화면에서는 받지도 풀지도 않음)
   · 한국 시간 오후 12:00 이후, 하루 한 번만.
   · 문구는 data/cheer.js 안에 책 본문과 같은 방식(PIN → PBKDF2 → AES-256-GCM)으로
     암호화되어 있습니다. 평문 문구는 이 파일에도, 저장소 어디에도 없습니다.
       overrides["YYYY-MM-DD"]  → 그날 띄울 문구 (호준 님이 아침에 적는 자리)
       defaults                 → 날짜별 문구가 없을 때 anchor 날짜부터 하루씩 순환
   · 잠금을 풀 때 WECheer.unlock(key) 로 열쇠를 받아 그때 복호화합니다.
   · 닫으면 오늘 날짜를 localStorage(we.cheer.v1)에 남겨 같은 날 다시 뜨지 않습니다.
   · 책장 왼쪽 '💌 하루 한줄' 버튼을 누르면 지금까지 보냈던 날짜별 문구를
     최신순 카드로 모아 보여 줍니다. (오늘 날짜 문구는 낮 12시 전에도 보입니다)
   ══════════════════════════════════════════════════════════ */
window.WECheer = (function () {
  const K_SEEN = 'we.cheer.v1';
  const DATA_SRC = 'data/cheer.js';
  const KST_MS = 9 * 60 * 60 * 1000; // Asia/Seoul
  const HOUR = 12;

  let key = null;            // PIN에서 만든 AES 열쇠 — 잠그면 버립니다.
  let cfgPromise = null;     // 복호화된 문구 (잠그면 버립니다)
  let dataPromise = null;    // data/cheer.js 스크립트 적재
  let showing = false;
  let todayKey = '';
  let lastFocus = null;
  let archiveOpen = false;
  let archiveLastFocus = null;
  let bound = false;

  const $ = (id) => document.getElementById(id);

  /* ── 한국 시간 계산 ─────────────────────────────────── */
  function kst(now) {
    const t = new Date((now ? now.getTime() : Date.now()) + KST_MS);
    return {
      y: t.getUTCFullYear(),
      m: t.getUTCMonth() + 1,
      d: t.getUTCDate(),
      h: t.getUTCHours()
    };
  }

  const pad2 = (n) => (n < 10 ? '0' : '') + n;

  function keyOf(p) {
    return p.y + '-' + pad2(p.m) + '-' + pad2(p.d);
  }

  function dayNumber(key) {
    const parts = key.split('-').map(Number);
    return Math.round(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);
  }

  /* ── 암호문 받기 ────────────────────────────────────── */
  function loadBlob() {
    if (window.WIFE_CHEER) return Promise.resolve(window.WIFE_CHEER);
    if (dataPromise) return dataPromise;
    const url = DATA_SRC + '?v=' + Date.now(); // 캐시에 남은 옛 암호문을 쓰지 않도록
    dataPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = url;
      s.onload = () => resolve(window.WIFE_CHEER || null);
      s.onerror = () => reject(new Error('cheer data load failed: ' + url));
      document.body.appendChild(s);
    }).catch((err) => {
      dataPromise = null; // 다음에 다시 시도
      console.warn('응원 문구 파일을 받지 못했습니다.', err);
      return null;
    });
    return dataPromise;
  }

  /* ── 문구 데이터 (복호화) ───────────────────────────── */
  function loadConfig() {
    if (cfgPromise) return cfgPromise;
    if (!key) return Promise.resolve(null);   // 아직 잠금 상태 — 아무것도 풀지 않음
    const k = key;
    cfgPromise = loadBlob()
      .then((blob) => {
        if (!blob) return null;
        if (!window.WECrypto || typeof WECrypto.decryptJSON !== 'function') return null;
        return WECrypto.decryptJSON(k, blob);
      })
      .then(normalize)
      .catch((err) => {
        console.warn('응원 문구를 풀지 못했습니다.', err);
        return null;
      });
    return cfgPromise;
  }

  function normalize(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const list = Array.isArray(src.defaults)
      ? src.defaults.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim())
      : [];
    const overrides = {};
    if (src.overrides && typeof src.overrides === 'object') {
      Object.keys(src.overrides).forEach((k) => {
        const v = src.overrides[k];
        if (typeof v === 'string' && v.trim()) overrides[k] = v.trim();
      });
    }
    return {
      defaults: list,
      overrides: overrides,
      anchor: /^\d{4}-\d{2}-\d{2}$/.test(src.anchor || '') ? src.anchor : ''
    };
  }

  function textFor(cfg, key) {
    if (cfg.overrides[key]) return cfg.overrides[key];
    const n = cfg.defaults.length;
    if (!n) return '';
    const base = cfg.anchor ? dayNumber(cfg.anchor) : 0;
    let i = (dayNumber(key) - base) % n;
    if (i < 0) i += n;
    return cfg.defaults[i];
  }

  /* ── 하루 한 번 기억 ───────────────────────────────── */
  function seenOn(key) {
    try {
      return localStorage.getItem(K_SEEN) === key;
    } catch (e) {
      return false;
    }
  }

  function markSeen(key) {
    try {
      localStorage.setItem(K_SEEN, key);
    } catch (e) {
      /* 저장할 수 없으면 다음에 또 뜰 뿐입니다. */
    }
  }

  /* ── 팝업 열기 / 닫기 ──────────────────────────────── */
  function bind() {
    if (bound) return;
    const modal = $('cheerModal');
    const done = $('cheerDone');
    if (!modal) return;
    bound = true;

    if (done) done.addEventListener('click', close);

    const archiveClose = $('archiveClose');
    if (archiveClose) archiveClose.addEventListener('click', () => closeArchive());
    const archiveDim = $('archiveDim');
    if (archiveDim) archiveDim.addEventListener('click', () => closeArchive());
    const archiveBtn = $('btnDailyCheer');
    if (archiveBtn) {
      archiveBtn.addEventListener('click', () => {
        openArchive().catch((err) => console.warn('하루 한줄을 열지 못했습니다.', err));
      });
    }

    document.addEventListener('keydown', (e) => {
      if (showing) {
        if (e.key === 'Escape') {
          e.preventDefault();
          close();
        } else if (e.key === 'Tab') {
          e.preventDefault(); // 버튼 하나짜리 팝업 — 초점이 뒤로 새지 않게
          if (done) done.focus({ preventScroll: true });
        }
        return;
      }
      if (archiveOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeArchive();
        } else if (e.key === 'Tab') {
          e.preventDefault(); // 닫기 버튼 밖으로 초점이 새지 않게
          if (archiveClose) archiveClose.focus({ preventScroll: true });
        }
      }
    });

    // 바깥을 잘못 눌러 문구를 놓치지 않도록 배경으로는 닫지 않습니다.
  }

  function open(text, key) {
    bind();
    if (archiveOpen) closeArchive({ noFocus: true });
    const modal = $('cheerModal');
    const body = $('cheerBody');
    const done = $('cheerDone');
    if (!modal || !body) return;
    showing = true;
    todayKey = key;
    lastFocus = document.activeElement;
    body.textContent = text;
    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => {
      if (done) done.focus({ preventScroll: true });
    });
  }

  function hide(mark) {
    if (!showing) return;
    const modal = $('cheerModal');
    showing = false;
    if (modal) {
      modal.classList.remove('show');
      modal.setAttribute('aria-hidden', 'true');
    }
    if (mark && todayKey) markSeen(todayKey);
    todayKey = '';
    if (lastFocus && typeof lastFocus.focus === 'function') {
      try {
        lastFocus.focus({ preventScroll: true });
      } catch (e) {}
    }
    lastFocus = null;
  }

  function close() {
    hide(true);
  }

  /* ── 하루 한줄 (지금까지 보낸 문구 모아보기) ─────────── */
  const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

  function todayKstKey() {
    return keyOf(kst());
  }

  function formatDate(key) {
    const parts = key.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return key;
    const wd = WEEKDAYS[new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay()];
    return parts[0] + '. ' + parts[1] + '. ' + parts[2] + '. (' + wd + ')';
  }

  /** overrides 중 오늘까지의 날짜 문구를 최신순으로. */
  function archiveEntriesFrom(cfg) {
    if (!cfg) return [];
    const today = todayKstKey();
    return Object.keys(cfg.overrides || {})
      .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && k <= today)
      .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
      .map((k) => ({ date: k, text: cfg.overrides[k] }));
  }

  function renderArchive(list) {
    const box = $('archiveList');
    if (!box) return;
    box.innerHTML = '';
    if (!list.length) {
      const empty = document.createElement('p');
      empty.className = 'archive-empty';
      empty.textContent = '아직 남겨 둔 하루 한줄이 없어.';
      box.appendChild(empty);
      return;
    }
    const today = todayKstKey();
    const frag = document.createDocumentFragment();
    list.forEach((item) => {
      const card = document.createElement('article');
      card.className = 'archive-item' + (item.date === today ? ' is-today' : '');
      card.setAttribute('role', 'listitem');

      const meta = document.createElement('div');
      meta.className = 'archive-meta';

      const date = document.createElement('span');
      date.className = 'archive-date';
      date.textContent = formatDate(item.date);
      meta.appendChild(date);

      if (item.date === today) {
        const badge = document.createElement('span');
        badge.className = 'archive-today';
        badge.textContent = '오늘';
        meta.appendChild(badge);
      }

      const text = document.createElement('p');
      text.className = 'archive-text';
      text.textContent = item.text;

      card.appendChild(meta);
      card.appendChild(text);
      frag.appendChild(card);
    });
    box.appendChild(frag);
  }

  async function openArchive() {
    bind();
    if (archiveOpen) return;
    const modal = $('cheerArchive');
    const box = $('archiveList');
    if (!modal || !box) return;
    archiveOpen = true;
    archiveLastFocus = document.activeElement;
    box.innerHTML = '';
    const note = document.createElement('p');
    note.className = 'archive-empty';
    note.textContent = '한 줄 한 줄 불러오는 중...';
    box.appendChild(note);
    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
    const closeBtn = $('archiveClose');
    requestAnimationFrame(() => {
      if (closeBtn) closeBtn.focus({ preventScroll: true });
    });

    const cfg = await loadConfig();
    if (!archiveOpen) return; // 기다리는 사이에 닫혔거나 잠겼다
    renderArchive(archiveEntriesFrom(cfg));
  }

  function closeArchive(opts) {
    if (!archiveOpen) return;
    const modal = $('cheerArchive');
    const box = $('archiveList');
    archiveOpen = false;
    if (modal) {
      modal.classList.remove('show');
      modal.setAttribute('aria-hidden', 'true');
    }
    if (box) box.innerHTML = ''; // 닫으면 문구를 화면에 남기지 않음
    const prev = archiveLastFocus;
    archiveLastFocus = null;
    const refocus = !(opts && opts.noFocus);
    if (refocus && prev && typeof prev.focus === 'function') {
      try { prev.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  /* ── 잠금 풀 때 / 잠글 때 ───────────────────────────── */
  /** 잠금을 푼 직후에만 부릅니다. 열쇠로 문구를 풀어 둡니다. */
  function unlock(aesKey) {
    key = aesKey || null;
    cfgPromise = null;
    return loadConfig();
  }

  /** 잠글 때: 열쇠와 풀어 둔 문구를 모두 버립니다. */
  function lock() {
    hide(false); // 잠그면서 닫힌 팝업은 '오늘 봤음'으로 치지 않습니다.
    closeArchive({ noFocus: true });
    const list = $('archiveList');
    if (list) list.innerHTML = ''; // 화면에 남은 하루 한줄도 지웁니다.
    key = null;
    cfgPromise = null;
    const body = $('cheerBody');
    if (body) body.textContent = ''; // 화면에서도 문구를 지웁니다.
  }

  /* ── 부를 때: 서재가 열린 뒤 ────────────────────────── */
  async function maybeShow() {
    if (showing) return false;
    const now = kst();
    if (now.h < HOUR) return false;          // 오전에는 뜨지 않음
    let key = keyOf(now);
    if (seenOn(key)) return false;           // 오늘 이미 닫았음

    const cfg = await loadConfig();
    if (!cfg) return false;                  // 잠겨 있거나 문구를 못 풀었음

    if (showing) return false;
    const again = kst();
    if (again.h < HOUR) return false;
    key = keyOf(again);
    if (seenOn(key)) return false;

    const text = textFor(cfg, key);
    if (!text) return false;
    // 서가가 화면에 보일 때만 — 리더로 들어간 뒤에는 띄우지 않는다.
    const shelf = document.getElementById('shelfScreen');
    if (!shelf || !shelf.classList.contains('is-active')) return false;
    open(text, key);
    return true;
  }

  /* ── 확인용 (화면에 영향 없음) ─────────────────────── */
  async function inspect(now) {
    const p = kst(now);
    const key = keyOf(p);
    const cfg = await loadConfig();
    return {
      unlocked: !!cfg,
      hour: p.h,
      key: key,
      text: cfg ? textFor(cfg, key) : '',
      seen: seenOn(key),
      eligible: !!cfg && p.h >= HOUR && !seenOn(key)
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }

  async function archive() {
    const cfg = await loadConfig();
    return archiveEntriesFrom(cfg);
  }

  return {
    unlock: unlock,
    lock: lock,
    maybeShow: maybeShow,
    close: close,
    inspect: inspect,
    openArchive: openArchive,
    closeArchive: closeArchive,
    archive: archive
  };
})();
