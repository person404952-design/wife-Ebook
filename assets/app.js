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
    lockForm: $('lockForm'),
    pwField: $('pwField'),
    pwInput: $('pwInput'),
    pwToggle: $('pwToggle'),
    pwSubmit: $('pwSubmit'),
    pinMessage: $('pinMessage'),
    bookGrid: $('bookGrid'),
    categoryNav: $('categoryNav'),
    categoryName: $('categoryName'),
    shelfCount: $('shelfCount'),
    shelfNote: $('shelfNote'),
    shelfMainHead: $('shelfMainHead'),
    shelfScroll: $('shelfScroll'),
    shelfEmpty: $('shelfEmpty'),
    btnEmptyToRead: $('btnEmptyToRead'),
    readView: $('readView'),
    readGrid: $('readGrid'),
    readCount: $('readCount'),
    readEmpty: $('readEmpty'),
    readScroll: $('readScroll'),
    readBackBtn: $('readBackBtn'),
    btnReadBooks: $('btnReadBooks'),
    readBadge: $('readBadge'),
    shelfToast: $('shelfToast'),
    shelfToastText: $('shelfToastText'),
    shelfToastUndo: $('shelfToastUndo'),
    btnHudRead: $('btnHudRead'),
    veil: $('veil'),
    veilText: $('veilText')
  };

  const MSG_DEFAULT = '비밀번호를 입력해 주세요';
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
  let view = 'shelf'; // 'shelf' = 지금 볼 책 책장, 'read' = 다 읽은 책 모아보기
  let currentBook = null; // 리더에서 펼쳐 둔 책
  let shelfToastTimer = null;
  let shelfToastUndoFn = null;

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
    ui.pinMessage.textContent = text || MSG_DEFAULT;
    ui.pinMessage.classList.toggle('wrong', !!isWrong);
  }

  function clearPin() {
    ui.pwInput.value = '';
  }

  function shakeField() {
    ui.pwField.classList.remove('shake');
    void ui.pwField.offsetWidth; // 다시 틀렸을 때도 흔들림이 재생되도록
    ui.pwField.classList.add('shake');
  }

  function setPasswordVisible(show) {
    ui.pwInput.type = show ? 'text' : 'password';
    ui.pwToggle.textContent = show ? '숨기기' : '보기';
    ui.pwToggle.setAttribute('aria-pressed', show ? 'true' : 'false');
    ui.pwToggle.setAttribute('aria-label', show ? '비밀번호 숨기기' : '비밀번호 보기');
  }

  function setFormBusy(on) {
    ui.pwInput.disabled = on;
    ui.pwToggle.disabled = on;
    ui.pwSubmit.disabled = on;
    ui.lockForm.setAttribute('aria-busy', on ? 'true' : 'false');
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
    // 책이 한 권도 없는 카테고리는 숨긴다. (나중에 그 카테고리에 책을 넣으면 다시 나타남)
    const visible = base.filter((c) => books.some((b) => b.category === c.id));
    const hasEtc = books.some((b) => !known.has(b.category));
    return { list: hasEtc ? visible.concat([ETC]) : visible, known };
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
      // 배지에는 아직 안 읽은(지금 볼 수 있는) 책 수를 보여 준다.
      const count = booksIn(cat.id, known).filter((b) => !WEStore.read.isRead(b.id)).length;
      const on = view === 'shelf' && cat.id === activeCategory;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-btn' + (on ? ' is-on' : '');
      btn.setAttribute('data-cat', cat.id);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');

      const label = document.createElement('span');
      label.className = 'cat-label';
      label.textContent = cat.label;

      const badge = document.createElement('span');
      badge.className = 'cat-count';
      badge.textContent = count + '권';

      btn.appendChild(label);
      btn.appendChild(badge);
      btn.addEventListener('click', () => {
        if (view === 'shelf' && activeCategory === cat.id) return;
        activeCategory = cat.id;
        view = 'shelf';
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

  function formatReadDate(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '.';
  }

  function readCountOf(list) {
    return list.filter((b) => WEStore.read.isRead(b.id)).length;
  }

  function makeCover(book, total, stampRead) {
    const cover = document.createElement('div');
    cover.className = 'cover';

    const range = document.createElement('span');
    range.className = 'cover-range';
    range.textContent = book.range ? book.range.replace(/\s/g, '') : total + '장';
    cover.appendChild(range);

    const inner = document.createElement('div');
    inner.className = 'cover-inner';
    const kicker = document.createElement('span');
    kicker.className = 'cover-kicker';
    kicker.textContent = 'NOVEL';
    const title = document.createElement('h3');
    title.className = 'cover-title';
    title.textContent = book.title;
    const orn = document.createElement('span');
    orn.className = 'cover-orn';
    orn.textContent = '❦';
    inner.appendChild(kicker);
    inner.appendChild(title);
    inner.appendChild(orn);
    cover.appendChild(inner);

    if (stampRead) {
      const stamp = document.createElement('span');
      stamp.className = 'read-stamp';
      stamp.textContent = '✓ 다 읽음';
      cover.appendChild(stamp);
    }
    return cover;
  }

  function buildBookCard(book, index, mode) {
    const total = book.chapters.length;
    const saved = WEStore.progress.get(book.id);
    const percent = saved
      ? Math.min(100, Math.round(((saved.c + saved.r) / total) * 100))
      : 0;
    const chapterLabel = saved ? saved.c + 1 + '/' + total + '화' : '';
    const isReadMode = mode === 'read';

    const card = document.createElement('div');
    card.className = 'book-card spine-' + book.spine + (isReadMode ? ' is-read' : '');
    card.style.animationDelay = index * 55 + 'ms';
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-label', book.title + (isReadMode ? ' 다시 읽기' : ' 펼치기'));
    card.setAttribute('data-book-id', book.id);

    card.appendChild(makeCover(book, total, isReadMode));

    const meta = document.createElement('div');
    meta.className = 'book-meta';

    const title = document.createElement('div');
    title.className = 'book-title';
    title.textContent = book.title;

    const sub = document.createElement('div');
    sub.className = 'book-sub';
    sub.textContent = rangeLabel(book) + ' · ' + total + '장';

    const progress = document.createElement('div');
    progress.className = 'progress';
    const bar = document.createElement('i');
    bar.style.width = percent + '%';
    progress.appendChild(bar);

    const cta = document.createElement('div');
    cta.className = 'book-cta';
    cta.textContent = isReadMode
      ? (saved ? (percent >= 99 ? '다시 읽기' : '이어 읽기 · ' + chapterLabel) : '다시 읽기')
      : (saved ? (percent >= 99 ? '다시 읽기' : '이어 읽기 · ' + chapterLabel) : '처음부터 읽기');

    meta.appendChild(title);
    meta.appendChild(sub);
    meta.appendChild(progress);
    meta.appendChild(cta);

    if (isReadMode) {
      const at = WEStore.read.get(book.id);
      const date = formatReadDate(at && at.at);
      if (date) {
        const atEl = document.createElement('div');
        atEl.className = 'read-at';
        atEl.textContent = date + ' 다 읽음';
        meta.appendChild(atEl);
      }
    }

    const actions = document.createElement('div');
    actions.className = 'book-actions';
    const action = document.createElement('button');
    action.type = 'button';
    if (isReadMode) {
      action.className = 'read-undo';
      action.textContent = '↩ 읽는 중으로 되돌리기';
      action.setAttribute('aria-label', book.title + ' 읽는 중으로 되돌리기');
      action.addEventListener('click', (e) => {
        e.stopPropagation();
        unmarkRead(book);
      });
    } else {
      action.className = 'read-mark';
      action.textContent = '✓ 다 읽었어요';
      action.setAttribute('aria-label', book.title + ' 다 읽었어요');
      action.addEventListener('click', (e) => {
        e.stopPropagation();
        markRead(book);
      });
    }
    actions.appendChild(action);
    meta.appendChild(actions);

    card.appendChild(meta);

    card.addEventListener('click', () => openBook(book, saved));
    card.addEventListener('keydown', (e) => {
      if (e.target !== card) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openBook(book, saved);
      }
    });
    return card;
  }

  function showShelfToast(text, undoFn) {
    ui.shelfToastText.textContent = text;
    shelfToastUndoFn = typeof undoFn === 'function' ? undoFn : null;
    ui.shelfToastUndo.hidden = !shelfToastUndoFn;
    ui.shelfToast.classList.add('show');
    clearTimeout(shelfToastTimer);
    shelfToastTimer = setTimeout(hideShelfToast, shelfToastUndoFn ? 5200 : 2400);
  }

  function hideShelfToast() {
    ui.shelfToast.classList.remove('show');
    shelfToastUndoFn = null;
    clearTimeout(shelfToastTimer);
  }

  function markRead(book) {
    WEStore.read.mark(book.id);
    renderShelf();
    showShelfToast('『' + book.title + '』 다 읽었어요', () => {
      WEStore.read.unmark(book.id);
      renderShelf();
      hideShelfToast();
    });
  }

  function unmarkRead(book) {
    WEStore.read.unmark(book.id);
    renderShelf();
    if (view === 'read') showShelfToast('『' + book.title + '』 읽는 중으로 되돌렸어요');
  }

  function setView(next) {
    view = next === 'read' ? 'read' : 'shelf';
    hideShelfToast();
    renderShelf();
    const sc = view === 'read' ? ui.readScroll : ui.shelfScroll;
    if (sc) sc.scrollTop = 0;
  }

  function renderReadView(allReadCount) {
    const readList = books
      .filter((b) => WEStore.read.isRead(b.id))
      .sort((a, b) => {
        const aa = (WEStore.read.get(a.id) || {}).at || 0;
        const bb = (WEStore.read.get(b.id) || {}).at || 0;
        return bb - aa;
      });

    ui.readBadge.textContent = allReadCount + '권';
    ui.readCount.textContent = readList.length + '권';
    ui.btnReadBooks.classList.toggle('is-on', view === 'read');
    ui.btnReadBooks.setAttribute('aria-pressed', view === 'read' ? 'true' : 'false');
    ui.btnEmptyToRead.hidden = allReadCount === 0;
    ui.btnEmptyToRead.textContent = '✓ 읽은 책 보기 · ' + allReadCount + '권';

    ui.readGrid.innerHTML = '';
    const frag = document.createDocumentFragment();
    readList.forEach((book, i) => frag.appendChild(buildBookCard(book, i, 'read')));
    ui.readGrid.appendChild(frag);

    ui.readGrid.hidden = readList.length === 0;
    ui.readEmpty.hidden = readList.length > 0;
  }

  function applyView() {
    const isRead = view === 'read';
    ui.shelfScreen.classList.toggle('is-read-view', isRead);
    ui.shelfMainHead.hidden = isRead;
    ui.shelfScroll.hidden = isRead;
    ui.readView.hidden = !isRead;
  }

  function renderShelf() {
    const { list: cats, known } = categoryList();
    if (!cats.some((c) => c.id === activeCategory)) {
      activeCategory = cats.length ? cats[0].id : '';
    }
    renderCategories(cats, known);

    const cat = cats.find((c) => c.id === activeCategory);
    const catBooks = cat ? booksIn(cat.id, known) : books.slice();
    // 지금 볼 책 — 아직 '다 읽었어요'로 표시하지 않은 책만 책장에 보여 준다.
    const list = sortForShelf(catBooks).filter((b) => !WEStore.read.isRead(b.id));

    ui.categoryName.textContent = cat ? cat.label : '서재';
    ui.shelfCount.textContent = list.length + '권';

    ui.bookGrid.innerHTML = '';
    const frag = document.createDocumentFragment();
    list.forEach((book, i) => frag.appendChild(buildBookCard(book, i, 'shelf')));
    ui.bookGrid.appendChild(frag);

    const readTotal = readCountOf(books);

    if (!books.length) {
      ui.shelfEmpty.hidden = true;
      ui.shelfNote.hidden = false;
      ui.shelfNote.textContent = '아직 책이 없어';
    } else if (!list.length) {
      ui.shelfEmpty.hidden = false;
      ui.shelfNote.hidden = true;
    } else {
      ui.shelfEmpty.hidden = true;
      ui.shelfNote.hidden = false;
      ui.shelfNote.textContent = '새 소설은 여기 한 칸씩 늘어나';
    }

    renderReadView(readTotal);
    applyView();
  }

  function openBook(book, saved) {
    currentBook = book;
    syncReaderReadButton();
    hideShelfToast();
    ui.shelfScreen.classList.remove('is-active');
    Reader.open(book, saved);
  }

  function syncReaderReadButton() {
    if (!ui.btnHudRead) return;
    const read = !!(currentBook && WEStore.read.isRead(currentBook.id));
    ui.btnHudRead.classList.toggle('is-on', read);
    ui.btnHudRead.setAttribute('aria-pressed', read ? 'true' : 'false');
    ui.btnHudRead.textContent = read ? '✓ 다 읽음' : '✓ 다 읽었어요';
  }

  /* ── 잠금 ────────────────────────────────────────────── */
  function goLock(message) {
    books.length = 0;
    unlockKey = null;
    currentBook = null;
    view = 'shelf';
    hideShelfToast();
    forgetCheer();
    Reader.close();
    ui.homeScreen.classList.remove('is-active');
    ui.shelfScreen.classList.remove('is-active');
    ui.lockScreen.classList.add('is-active');
    clearPin();
    setPasswordVisible(false);
    ui.pwField.classList.remove('is-wrong', 'shake');
    setMessage(message || MSG_DEFAULT, false);
    setTimeout(() => ui.pwInput.focus(), 60);
  }

  function lockNow() {
    WEStore.unlock.clear();
    goLock('잠갔어');
  }

  async function tryUnlock(entered) {
    if (busy) return;
    busy = true;
    setFormBusy(true);
    ui.pwField.classList.remove('is-wrong', 'shake');
    try {
      const ok = await WECrypto.checkPin(entered, LIB.pinHash);
      if (!ok) {
        shakeField();
        ui.pwField.classList.add('is-wrong');
        setMessage('비밀번호가 달라', true);
        clearPin();
        setTimeout(() => ui.pwField.classList.remove('shake'), 460);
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
      setPasswordVisible(false);
      setMessage('', false);
      announceCheer(key);
    } catch (err) {
      console.error(err);
      setMessage('서재를 열지 못했어. 새로고침 해줘', true);
      clearPin();
    } finally {
      busy = false;
      setFormBusy(false);
      hideVeil();
      if (ui.lockScreen.classList.contains('is-active')) ui.pwInput.focus();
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

  /* ── 비밀번호 입력 ───────────────────────────────────── */
  ui.lockForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (busy) return;
    const entered = ui.pwInput.value;
    if (!entered) {
      shakeField();
      ui.pwField.classList.add('is-wrong');
      setMessage('비밀번호를 입력해 주세요', true);
      setTimeout(() => ui.pwField.classList.remove('shake'), 460);
      ui.pwInput.focus();
      return;
    }
    tryUnlock(entered);
  });

  ui.pwInput.addEventListener('input', () => {
    if (ui.pwField.classList.contains('is-wrong')) {
      ui.pwField.classList.remove('is-wrong');
      if (ui.pinMessage.classList.contains('wrong')) setMessage('', false);
    }
  });

  ui.pwToggle.addEventListener('click', () => {
    if (busy) return;
    const show = ui.pwInput.type === 'password';
    setPasswordVisible(show);
    ui.pwInput.focus();
    const end = ui.pwInput.value.length;
    try {
      ui.pwInput.setSelectionRange(end, end);
    } catch (err) {}
  });

  /* ── 버튼들 ──────────────────────────────────────────── */
  $('btnLock').addEventListener('click', lockNow);
  $('btnHomeLock').addEventListener('click', lockNow);

  $('btnEnterShelf').addEventListener('click', () => {
    view = 'shelf';
    renderShelf();
    showScreen('shelf');
    ui.shelfScroll.scrollTop = 0;
  });

  // 읽은 책 — 다 읽은 책 모아보기와 되돌리기
  ui.btnReadBooks.addEventListener('click', () => setView('read'));
  ui.readBackBtn.addEventListener('click', () => setView('shelf'));
  ui.btnEmptyToRead.addEventListener('click', () => setView('read'));
  ui.shelfToastUndo.addEventListener('click', (e) => {
    e.stopPropagation();
    const undo = shelfToastUndoFn;
    hideShelfToast();
    if (undo) undo();
  });

  // 리더 안에서도 다 읽었어요 토글 (HUD 아래 줄)
  if (ui.btnHudRead) {
    ui.btnHudRead.addEventListener('click', () => {
      if (!currentBook) return;
      if (WEStore.read.isRead(currentBook.id)) {
        WEStore.read.unmark(currentBook.id);
        Reader.showToast('읽을 책으로 되돌렸어요');
      } else {
        WEStore.read.mark(currentBook.id);
        Reader.showToast('다 읽은 책으로 담았어요 ✓');
      }
      syncReaderReadButton();
    });
  }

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
      if (!opened) {
        showScreen('lock');
        ui.pwInput.focus();
      }
    });
  }

  boot();
})();
