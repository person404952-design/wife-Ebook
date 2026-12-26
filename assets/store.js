/* ══════════════════════════════════════════════════════════
   WEStore — 브라우저에 남기는 것들
   · we.cfg.v1             : 글꼴·테마·글자 크기
   · we.p.v1.<책 id>       : 책별 읽던 자리 (회차 + 페이지 비율)
   · we.unlock.v1          : 잠금 해제 기억 (열쇠만 보관, 비밀번호는 저장 안 함)
   · wife_ebook_read_books : 다 읽은 책 (책 id → 읽은 시각)
   ══════════════════════════════════════════════════════════ */
window.WEStore = (function () {
  const K_CFG = 'we.cfg.v1';
  const K_P = 'we.p.v1.';
  const K_UNLOCK = 'we.unlock.v1';
  const K_READ = 'wife_ebook_read_books';

  function readJSON(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* 저장 공간이 없거나 사생활 보호 모드일 때는 조용히 넘어갑니다. */
    }
  }

  const defaultCfg = { theme: 'paper', font: 'Hahmlet', size: 17 };

  /* 다 읽은 책 — { <책 id>: { at: 읽은 시각(ms) } }
     책 제목 같은 내용은 저장하지 않고 id 와 시각만 남깁니다. */
  function readAll() {
    const raw = readJSON(K_READ);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    Object.keys(raw).forEach((id) => {
      const v = raw[id];
      if (!id) return;
      if (v && typeof v === 'object') out[id] = { at: Number(v.at) || 0 };
      else if (typeof v === 'number') out[id] = { at: v };
      else out[id] = { at: 0 };
    });
    return out;
  }

  function writeRead(all) {
    writeJSON(K_READ, all);
  }

  return {
    cfg: {
      get() {
        const saved = readJSON(K_CFG) || {};
        return {
          theme: saved.theme || defaultCfg.theme,
          font: saved.font || defaultCfg.font,
          size: Number(saved.size) || defaultCfg.size
        };
      },
      set(cfg) {
        writeJSON(K_CFG, cfg);
      }
    },
    progress: {
      get(bookId) {
        const p = readJSON(K_P + bookId);
        if (!p || typeof p.c !== 'number') return null;
        return { c: p.c, r: Number(p.r) || 0, at: p.at || 0 };
      },
      set(bookId, progress) {
        writeJSON(K_P + bookId, {
          c: progress.c,
          r: Number(progress.r) || 0,
          at: Date.now()
        });
      }
    },
    unlock: {
      get() {
        const u = readJSON(K_UNLOCK);
        return u && u.k ? u : null;
      },
      set(keyB64) {
        writeJSON(K_UNLOCK, { k: keyB64, at: Date.now() });
      },
      clear() {
        try {
          localStorage.removeItem(K_UNLOCK);
        } catch (e) {}
      }
    },
    read: {
      all() {
        return readAll();
      },
      get(bookId) {
        const all = readAll();
        return Object.prototype.hasOwnProperty.call(all, bookId) ? all[bookId] : null;
      },
      isRead(bookId) {
        return Object.prototype.hasOwnProperty.call(readAll(), bookId);
      },
      mark(bookId) {
        const all = readAll();
        if (!all[bookId]) all[bookId] = { at: Date.now() };
        writeRead(all);
      },
      unmark(bookId) {
        const all = readAll();
        if (Object.prototype.hasOwnProperty.call(all, bookId)) {
          delete all[bookId];
          writeRead(all);
        }
      }
    }
  };
})();
