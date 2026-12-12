/* ══════════════════════════════════════════════════════════
   WECheer — 오늘의 한 마디 (매일 오후 12시 응원 팝업)
   · 잠금을 풀고 서재에 들어온 뒤에만 뜹니다. (잠금 화면에서는 뜨지 않음)
   · 한국 시간 오후 12:00 이후, 하루 한 번만.
   · 문구는 data/cheer.json 에서 읽습니다.
       overrides["YYYY-MM-DD"]  → 그날 띄울 문구 (호준 님이 아침에 적는 자리)
       defaults                 → 날짜별 문구가 없을 때 anchor 날짜부터 하루씩 순환
   · 닫으면 오늘 날짜를 localStorage(we.cheer.v1)에 남겨 같은 날 다시 뜨지 않습니다.
   ══════════════════════════════════════════════════════════ */
window.WECheer = (function () {
  const K_SEEN = 'we.cheer.v1';
  const DATA_URL = 'data/cheer.json';
  const KST_MS = 9 * 60 * 60 * 1000; // Asia/Seoul
  const HOUR = 12;

  // data/cheer.json 을 못 받아도 팝업이 뜨게 하는 기본 문구 (확정된 4개)
  const FALLBACK = [
    '[암호화되어 옮긴 문구]',
    '[암호화되어 옮긴 문구]',
    '[암호화되어 옮긴 문구]',
    '[암호화되어 옮긴 문구]'
  ];
  const FALLBACK_ANCHOR = '2026-12-12';

  let cfgPromise = null;
  let showing = false;
  let todayKey = '';
  let lastFocus = null;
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

  /* ── 문구 데이터 ────────────────────────────────────── */
  function loadConfig() {
    if (cfgPromise) return cfgPromise;
    const url = DATA_URL + '?v=' + Date.now(); // 캐시에 남은 옛 문구를 쓰지 않도록
    const req = typeof fetch === 'function'
      ? fetch(url, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null))
      : Promise.resolve(null);
    cfgPromise = req
      .catch((err) => {
        console.warn('응원 문구를 받지 못해 기본 문구로 띄웁니다.', err);
        return null;
      })
      .then(normalize);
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
      defaults: list.length ? list : FALLBACK.slice(),
      overrides: overrides,
      anchor: /^\d{4}-\d{2}-\d{2}$/.test(src.anchor || '') ? src.anchor : FALLBACK_ANCHOR
    };
  }

  function textFor(cfg, key) {
    if (cfg.overrides[key]) return cfg.overrides[key];
    const n = cfg.defaults.length;
    if (!n) return '';
    let i = (dayNumber(key) - dayNumber(cfg.anchor)) % n;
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

    document.addEventListener('keydown', (e) => {
      if (!showing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === 'Tab') {
        e.preventDefault(); // 버튼 하나짜리 팝업 — 초점이 뒤로 새지 않게
        if (done) done.focus({ preventScroll: true });
      }
    });

    // 바깥을 잘못 눌러 문구를 놓치지 않도록 배경으로는 닫지 않습니다.
  }

  function open(text, key) {
    bind();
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

  function close() {
    if (!showing) return;
    const modal = $('cheerModal');
    showing = false;
    if (modal) {
      modal.classList.remove('show');
      modal.setAttribute('aria-hidden', 'true');
    }
    if (todayKey) markSeen(todayKey);
    todayKey = '';
    if (lastFocus && typeof lastFocus.focus === 'function') {
      try {
        lastFocus.focus({ preventScroll: true });
      } catch (e) {}
    }
    lastFocus = null;
  }

  /* ── 부를 때: 서재가 열린 뒤 ────────────────────────── */
  async function maybeShow() {
    if (showing) return false;
    const now = kst();
    if (now.h < HOUR) return false;          // 오전에는 뜨지 않음
    let key = keyOf(now);
    if (seenOn(key)) return false;           // 오늘 이미 닫았음

    const cfg = await loadConfig();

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
      hour: p.h,
      key: key,
      text: textFor(cfg, key),
      seen: seenOn(key),
      eligible: p.h >= HOUR && !seenOn(key)
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }

  return { maybeShow: maybeShow, close: close, inspect: inspect };
})();
