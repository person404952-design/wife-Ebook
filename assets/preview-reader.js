/* ══════════════════════════════════════════════════════════
   맛보기(preview) 책 — 마지막 장 끝의 "더 읽고 싶으신가요?" 카드
   · assets/preview.js 가 서가 카드에 붙이는 버튼과 같은 곳으로 보냅니다.
     (서가 카드의 '더 읽고 싶어요' 버튼을 대신 눌러 주는 방식이라
      보내는 길이 한 곳에서만 관리됩니다.)
   · 설정은 data/library.js 의 책 항목(preview: true, title)을 그대로 씁니다.
   ══════════════════════════════════════════════════════════ */
(function () {
  var LIB = window.WIFE_LIBRARY || {};
  var BOOKS = LIB.books || [];

  var content = document.getElementById('chapterContent');
  var tocList = document.getElementById('tocList');
  var tocBook = document.getElementById('tocBook');
  if (!content || !tocList || !tocBook) return;

  /* ── 스타일 (이 파일 하나로 끝나게 여기서 넣습니다) ────── */
  var style = document.createElement('style');
  style.textContent = [
    '.preview-end{',
    '  margin-top: 26px; padding: 18px 16px 20px;',
    '  border: 1px solid rgba(200, 150, 150, 0.38);',
    '  border-radius: 14px; background: rgba(255, 250, 244, 0.72);',
    '  text-align: center; break-inside: avoid;',
    '}',
    '.preview-end .pe-kicker{',
    '  font-family: var(--sans, sans-serif); font-size: 9px; font-weight: 700;',
    '  letter-spacing: 0.22em; text-indent: 0.22em; color: #A08D80;',
    '  margin: 0 0 7px;',
    '}',
    '.preview-end .pe-title{',
    '  font-family: var(--font-family, serif); font-size: 1.02em; font-weight: 700;',
    '  letter-spacing: -0.01em; color: inherit; margin: 0 0 6px; line-height: 1.5;',
    '  word-break: keep-all;',
    '}',
    '.preview-end .pe-body{',
    '  font-family: var(--font-family, serif); font-size: 0.86em; line-height: 1.75;',
    '  color: #6E635A; margin: 0 0 14px; word-break: keep-all;',
    '}',
    '.preview-end .pe-btn{',
    '  display: inline-block; padding: 9px 22px; border: 0; border-radius: 99px;',
    '  font-family: var(--sans, sans-serif); font-size: 12px; font-weight: 700;',
    '  color: #FFF9F2; background: linear-gradient(160deg, #C88C8C, #A75F66);',
    '  box-shadow: 0 4px 12px rgba(140, 70, 70, 0.22); cursor: pointer;',
    '  -webkit-tap-highlight-color: transparent;',
    '}',
    '.preview-end .pe-btn:active{ transform: scale(0.985); }',
    '.preview-end .pe-note{',
    '  font-family: var(--sans, sans-serif); font-size: 9.5px; color: #9A8C80;',
    '  margin: 9px 0 0; letter-spacing: -0.01em;',
    '}'
  ].join('\n');
  document.head.appendChild(style);

  function entryByTitle(title) {
    title = (title || '').trim();
    if (!title) return null;
    for (var i = 0; i < BOOKS.length; i++) {
      var b = BOOKS[i];
      if (b && b.preview && (b.title || '').trim() === title) return b;
    }
    return null;
  }

  function isLastChapter() {
    var items = tocList.querySelectorAll('.toc-item');
    if (!items.length) return false;
    var active = tocList.querySelector('.toc-item.active');
    return !!active && active === items[items.length - 1];
  }

  function wishKey(id) { return 'wife-ebook:wish:' + id; }

  function hasWished(id) {
    try { return !!localStorage.getItem(wishKey(id)); } catch (e) { return false; }
  }

  function removeCard() {
    var old = content.querySelector('.preview-end');
    if (old) old.remove();
  }

  function ask(entry) {
    // 서가 카드의 버튼(preview.js)을 그대로 눌러 같은 안내 카드를 띄웁니다.
    var more = document.querySelector('.preview-more[data-book="' + entry.id + '"]');
    if (more) {
      more.click();
      return true;
    }
    return false;
  }

  function mount() {
    removeCard();

    var entry = entryByTitle(tocBook.textContent);
    if (!entry || !isLastChapter()) return;

    var box = document.createElement('div');
    box.className = 'preview-end';

    var kicker = document.createElement('p');
    kicker.className = 'pe-kicker';
    kicker.textContent = '맛보기 여기까지';

    var title = document.createElement('p');
    title.className = 'pe-title';
    title.textContent = '더 읽고 싶으신가요?';

    var body = document.createElement('p');
    body.className = 'pe-body';

    var btn = document.createElement('button');
    btn.className = 'pe-btn';
    btn.type = 'button';

    var note = document.createElement('p');
    note.className = 'pe-note';

    function paint() {
      if (hasWished(entry.id)) {
        body.textContent = '호준이한테 더 읽고 싶다고 전해 뒀어.';
        btn.textContent = '한 번 더 전할게요 ♡';
        note.textContent = '전한 기록은 이 기기에만 남아.';
      } else {
        body.textContent = '여기서 끝나니 아쉽죠? 마음을 전하면 호준이가 다음 편을 준비할 거예요.';
        btn.textContent = '더 읽고 싶어요 ♡';
        note.textContent = '';
      }
    }
    paint();

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (!ask(entry)) {
        note.textContent = '책장으로 나가서 다시 한 번 눌러 줘.';
        return;
      }
      setTimeout(function () {
        if (hasWished(entry.id)) paint();
      }, 400);
    });

    box.appendChild(kicker);
    box.appendChild(title);
    box.appendChild(body);
    box.appendChild(btn);
    box.appendChild(note);
    content.appendChild(box);
  }

  var busy = false;

  function onChange() {
    if (busy) return;
    busy = true;
    try {
      mount();
    } finally {
      // mount() 가 만든 변화로 다시 돌지 않게 잠깐 풀어 둡니다.
      setTimeout(function () { busy = false; }, 0);
    }
  }

  new MutationObserver(onChange).observe(content, { childList: true });
  new MutationObserver(onChange).observe(tocList, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class']
  });

  if (content.children.length || tocList.children.length) onChange();
})();
