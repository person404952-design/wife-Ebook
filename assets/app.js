/* ══════════════════════════════════════════════════════════
   App — 잠금 · 서가 · 열기
   ══════════════════════════════════════════════════════════ */
(function () {
  const $ = (id) => document.getElementById(id);
  const LIB = window.WIFE_LIBRARY || { books: [], kdf: {}, pinHash: '' };

  const ui = {
    lockScreen: $('lockScreen'),
    shelfScreen: $('shelfScreen'),
    pinDots: $('pinDots'),
    pinMessage: $('pinMessage'),
    keypad: $('keypad'),
    bookGrid: $('bookGrid'),
    shelfCount: $('shelfCount'),
    shelfNote: $('shelfNote'),
    veil: $('veil'),
    veilText: $('veilText')
  };

  let pin = '';
  let busy = false;
  let unlockKey = null; // 잠금을 풀며 만든 AES 열쇠 (응원 문구 복호화에도 씀)
  // 이 페이지를 연 시각 — 책 데이터 파일을 항상 새로 받게 하는 꼬리표
  const CACHE_TAG = String(Date.now());
  const loadedFiles = {};
  const books = []; // 해제된 책들 (encrypted → 복호화된 JSON)

  /* ── 작은 도구들 ─────────────────────────────────────── */
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function showVeil(text) {
    if (text) ui.veilText.textContent = text;
    ui.veil.classList.add('show');
  }

  function hideVeil() {
    ui.veil.classList.remove('show');
  }

  function showScreen(name) {
    ui.lockScreen.classList.toggle('is-active', name === 'lock');
    ui.shelfScreen.classList.toggle('is-active', name === 'shelf');
  }

  // 서재에 들어온 뒤에만 오늘의 한 마디(응원 팝업)를 부른다.
  // 문구는 암호화되어 있어 잠금을 풀며 만든 열쇠를 넘겨야 풀립니다. (잠금 화면에서는 풀지 않음)
  function announceCheer(key) {
    if (!window.WECheer || typeof WECheer.maybeShow !== 'function') return;
    if (key) WECheer.unlock(key).catch((err) => console.warn('응원 문구를 풀지 못했어', err));
    WECheer.maybeShow().catch((err) => console.warn('응원 팝업을 띄우지 못했어', err));
  }

  function forgetCheer() {
    if (window.WECheer && typeof WECheer.lock === 'function') WECheer.lock();
  }

  function setMessage(text, isWrong) {
    ui.pinMessage.textContent = text || '숫자 네 자리';
    ui.pinMessage.classList.toggle('wrong', !!isWrong);
  }

  function paintDots() {
    const dots = ui.pinDots.querySelectorAll('i');
    dots.forEach((d, i) => d.classList.toggle('on', i < pin.length));
  }

  function clearPin() {
    pin = '';
    paintDots();
  }

  function withCacheBust(src) {
    return src + (src.indexOf('?') === -1 ? '?' : '&') + 'v=' + CACHE_TAG;
  }

  function injectScript(src) {
    const url = withCacheBust(src);
    return new Promise((resolve, reject) => {
      if (loadedFiles[url]) return resolve();
      const s = document.createElement('script');
      s.src = url;
      s.onload = () => {
        loadedFiles[url] = true;
        resolve();
      };
      s.onerror = () => reject(new Error('book file load failed: ' + url));
      document.body.appendChild(s);
    });
  }

  /* ── 서재 열기 ───────────────────────────────────────── */
  async function openLibrary(key) {
    books.length = 0;
    const metas = (LIB.books || []).slice();
    for (const meta of metas) {
      const blob = (window.WIFE_BOOKS || {})[meta.id];
      let cipher = blob;
      if (!cipher) {
        await injectScript(meta.file);
        cipher = (window.WIFE_BOOKS || {})[meta.id];
      }
      if (!cipher) continue;
      const data = await WECrypto.decryptBook(key, cipher);
      data.spine = meta.spine || 'rose';
      books.push(data);
    }
    if (!books.length) throw new Error('no books');
  }

  /* ── 서가 그리기 ─────────────────────────────────────── */
  function rangeLabel(book) {
    if (book.range) return book.range;
    const total = book.chapters.length;
    return '전체 ' + total + '장';
  }

  function renderShelf() {
    ui.bookGrid.innerHTML = '';
    const frag = document.createDocumentFragment();

    books.forEach((book, i) => {
      const total = book.chapters.length;
      const saved = WEStore.progress.get(book.id);
      const percent = saved
        ? Math.min(100, Math.round(((saved.c + saved.r) / total) * 100))
        : 0;
      const chapterLabel = saved ? saved.c + 1 + '/' + total + '화' : '';

      const card = document.createElement('button');
      card.className = 'book-card spine-' + book.spine;
      card.style.animationDelay = i * 55 + 'ms';
      card.setAttribute('aria-label', book.title + ' 펼치기');

      const cover = document.createElement('div');
      cover.className = 'cover';
      cover.innerHTML =
        '<span class="cover-range">' +
        (book.range ? book.range.replace(/\s/g, '') : total + '장') +
        '</span>' +
        '<div class="cover-inner">' +
        '<span class="cover-kicker">NOVEL</span>' +
        '<h3 class="cover-title"></h3>' +
        '<span class="cover-orn">❦</span>' +
        '</div>';
      cover.querySelector('.cover-title').textContent = book.title;

      const meta = document.createElement('div');
      meta.className = 'book-meta';
      meta.innerHTML =
        '<div class="book-title"></div>' +
        '<div class="book-sub"></div>' +
        '<div class="progress"><i></i></div>' +
        '<div class="book-cta"></div>';
      meta.querySelector('.book-title').textContent = book.title;
      meta.querySelector('.book-sub').textContent = rangeLabel(book) + ' · ' + total + '장';
      meta.querySelector('.progress i').style.width = percent + '%';
      meta.querySelector('.book-cta').textContent = saved
        ? (percent >= 99 ? '다시 읽기' : '이어 읽기 · ' + chapterLabel)
        : '처음부터 읽기';

      card.appendChild(cover);
      card.appendChild(meta);
      card.addEventListener('click', () => openBook(book, saved));
      frag.appendChild(card);
    });

    ui.bookGrid.appendChild(frag);
    ui.shelfCount.textContent = books.length + '권';
    ui.shelfNote.textContent = books.length
      ? '새 소설은 여기 한 칸씩 늘어나'
      : '아직 책이 없어';
  }

  function openBook(book, saved) {
    ui.shelfScreen.classList.remove('is-active');
    Reader.open(book, saved);
  }

  /* ── 잠금 ────────────────────────────────────────────── */
  function goLock(message) {
    books.length = 0;
    unlockKey = null;
    forgetCheer();
    Reader.close();
    ui.shelfScreen.classList.remove('is-active');
    ui.lockScreen.classList.add('is-active');
    clearPin();
    setMessage(message || '숫자 네 자리', false);
  }

  function lockNow() {
    WEStore.unlock.clear();
    goLock('잠갔어');
  }

  async function tryUnlock(entered) {
    if (busy) return;
    busy = true;
    ui.keypad.style.pointerEvents = 'none';
    try {
      const ok = await WECrypto.checkPin(entered, LIB.pinHash);
      if (!ok) {
        ui.pinDots.classList.add('shake');
        setMessage('비밀번호가 달라', true);
        setTimeout(() => ui.pinDots.classList.remove('shake'), 460);
        setTimeout(clearPin, 380);
        return;
      }

      showVeil('서재를 여는 중');
      await wait(120);
      const key = await WECrypto.deriveKey(entered, LIB.kdf);
      await openLibrary(key);
      unlockKey = key;
      WEStore.unlock.set(await WECrypto.exportKey(key));

      renderShelf();
      showScreen('shelf');
      clearPin();
      setMessage('', false);
      announceCheer(key);
    } catch (err) {
      console.error(err);
      setMessage('서재를 열지 못했어. 새로고침 해줘', true);
      clearPin();
    } finally {
      busy = false;
      ui.keypad.style.pointerEvents = '';
      hideVeil();
    }
  }

  /* ── 열쇠가 남아 있으면 바로 서재로 ──────────────────── */
  async function restoreSession() {
    const saved = WEStore.unlock.get();
    if (!saved) return false;
    try {
      showVeil('서재를 여는 중');
      const key = await WECrypto.importKey(saved.k);
      await openLibrary(key);
      unlockKey = key;
      renderShelf();
      showScreen('shelf');
      announceCheer(key);
      return true;
    } catch (err) {
      console.warn('이전 열쇠로 열지 못했습니다.', err);
      WEStore.unlock.clear();
      return false;
    } finally {
      hideVeil();
    }
  }

  /* ── 키패드 ──────────────────────────────────────────── */
  function pressKey(k) {
    if (busy) return;
    if (k === 'back') {
      pin = pin.slice(0, -1);
      paintDots();
      setMessage('', false);
      return;
    }
    if (!/^[0-9]$/.test(k)) return;
    if (pin.length >= 4) return;
    pin += k;
    paintDots();
    if (pin.length === 4) {
      const entered = pin;
      setTimeout(() => tryUnlock(entered), 90);
    }
  }

  ui.keypad.addEventListener('click', (e) => {
    const btn = e.target.closest('.key');
    if (!btn) return;
    pressKey(btn.dataset.k);
  });

  document.addEventListener('keydown', (e) => {
    if (!ui.lockScreen.classList.contains('is-active')) return;
    if (/^[0-9]$/.test(e.key)) pressKey(e.key);
    else if (e.key === 'Backspace') {
      e.preventDefault();
      pressKey('back');
    }
  });

  /* ── 버튼들 ──────────────────────────────────────────── */
  $('btnLock').addEventListener('click', lockNow);

  Reader.setExitHandler((opts) => {
    if (opts && opts.lock) {
      lockNow();
      return;
    }
    renderShelf();
    ui.shelfScreen.classList.add('is-active');
    announceCheer(unlockKey);
  });

  /* ── 시작 ────────────────────────────────────────────── */
  function boot() {
    if (!WECrypto.available()) {
      setMessage('이 브라우저에서는 열 수 없어요', true);
      return;
    }
    if (!LIB.pinHash) {
      setMessage('서재 설정이 비어 있어요', true);
      return;
    }
    restoreSession().then((opened) => {
      if (!opened) showScreen('lock');
    });
  }

  paintDots();
  boot();
})();
