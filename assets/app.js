/* ══════════════════════════════════════════════════════════
   App — 잠금 · 서가 · 열기
   ══════════════════════════════════════════════════════════ */
(function () {
  const $ = (id) => document.getElementById(id);
  const LIB = window.WIFE_LIBRARY || { books: [], kdf: {}, pinHash: '' };

  const ui = {
    lockScreen: $('lockScreen'),
    homeScreen: $('homeScreen'),
    shelfScreen: $('shelfScreen'),
    pinDots: $('pinDots'),
    pinMessage: $('pinMessage'),
    keypad: $('keypad'),
    bookGrid: $('bookGrid'),
    categoryNav: $('categoryNav'),
    categoryName: $('categoryName'),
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

  // 카테고리 — data/library.js 의 categories 를 쓰고, 없으면 아래 기본값
  const DEFAULT_CATEGORIES = [
    { id: 'romance', label: '로맨스, 코미디' },
    { id: 'mystery', label: '추리' }
  ];
  const ETC = { id: '__etc', label: '기타' }; // 카테고리를 정하지 않은 책이 있을 때만 나타남
  let activeCategory = '';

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
    ui.homeScreen.classList.toggle('is-active', name === 'home');
    ui.shelfScreen.classList.toggle('is-active', name === 'shelf');
  }

  function showHome() {
    if (Reader.isActive()) Reader.close();
    ui.shelfScreen.classList.remove('is-active');
    showScreen('home');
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
      data.preview = !!meta.preview;
      data.category = meta.category || '';
      books.push(data);
    }
    if (!books.length) throw new Error('no books');
  }

  /* ── 카테고리 ────────────────────────────────────────── */
  function categoryList() {
    const base = (Array.isArray(LIB.categories) && LIB.categories.length)
      ? LIB.categories
          .filter((c) => c && c.id)
          .map((c) => ({ id: c.id, label: c.label || c.id }))
      : DEFAULT_CATEGORIES.map((c) => ({ id: c.id, label: c.label }));
    const known = new Set(base.map((c) => c.id));
    const hasEtc = books.some((b) => !known.has(b.category));
    return { list: hasEtc ? base.concat([ETC]) : base, known };
  }

  function booksIn(catId, known) {
    return books.filter((b) =>
      catId === ETC.id ? !known.has(b.category) : b.category === catId
    );
  }

  // 맛보기가 아닌 일반(연재·완결) 소설을 먼저, 그다음에 맛보기.
  // 같은 무리 안에서는 서가에 등록된 순서를 그대로 지킨다.
  function sortForShelf(list) {
    return list
      .map((book, i) => ({ book, i }))
      .sort((a, b) => {
        const byPreview = (a.book.preview ? 1 : 0) - (b.book.preview ? 1 : 0);
        return byPreview !== 0 ? byPreview : a.i - b.i;
      })
      .map((item) => item.book);
  }

  function renderCategories(cats, known) {
    ui.categoryNav.innerHTML = '';
    const frag = document.createDocumentFragment();
    cats.forEach((cat) => {
      const count = booksIn(cat.id, known).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-btn' + (cat.id === activeCategory ? ' is-on' : '');
      btn.setAttribute('data-cat', cat.id);
      btn.setAttribute('aria-pressed', cat.id === activeCategory ? 'true' : 'false');

      const label = document.createElement('span');
      label.className = 'cat-label';
      label.textContent = cat.label;

      const badge = document.createElement('span');
      badge.className = 'cat-count';
      badge.textContent = count + '권';

      btn.appendChild(label);
      btn.appendChild(badge);
      btn.addEventListener('click', () => {
        if (activeCategory === cat.id) return;
        activeCategory = cat.id;
        renderShelf();
        const scroll = ui.bookGrid.parentElement;
        if (scroll) scroll.scrollTop = 0;
      });
      frag.appendChild(btn);
    });
    ui.categoryNav.appendChild(frag);
  }

  /* ── 서가 그리기 ─────────────────────────────────────── */
  function rangeLabel(book) {
    if (book.range) return book.range;
    const total = book.chapters.length;
    return '전체 ' + total + '장';
  }

  function renderShelf() {
    const { list: cats, known } = categoryList();
    if (!cats.some((c) => c.id === activeCategory)) {
      activeCategory = cats.length ? cats[0].id : '';
    }
    renderCategories(cats, known);

    const cat = cats.find((c) => c.id === activeCategory);
    const list = sortForShelf(cat ? booksIn(cat.id, known) : books.slice());

    ui.categoryName.textContent = cat ? cat.label : '서재';
    ui.shelfCount.textContent = list.length + '권';

    ui.bookGrid.innerHTML = '';
    const frag = document.createDocumentFragment();

    list.forEach((book, i) => {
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
    ui.shelfNote.textContent = !books.length
      ? '아직 책이 없어'
      : (list.length ? '새 소설은 여기 한 칸씩 늘어나' : '이 카테고리에는 아직 책이 없어');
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
    ui.homeScreen.classList.remove('is-active');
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
      showScreen('home');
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
      showScreen('home');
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
  $('btnHomeLock').addEventListener('click', lockNow);

  $('btnEnterShelf').addEventListener('click', () => {
    showScreen('shelf');
  });

  $('btnHome').addEventListener('click', showHome);
  $('btnHomeTitle').addEventListener('click', showHome);

  Reader.setExitHandler((opts) => {
    if (opts && opts.lock) {
      lockNow();
      return;
    }
    renderShelf();
    showScreen('shelf');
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
