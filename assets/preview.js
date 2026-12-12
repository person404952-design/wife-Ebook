/* ══════════════════════════════════════════════════════════
   맛보기(preview) 책 표시 — 표지 배지 + "더 읽고 싶어요" 버튼
   · app.js 는 건드리지 않고, 서가가 그려진 뒤에 붙입니다.
   · 설정은 data/library.js 의 책 항목에서 읽습니다.
       { "id": "...", "preview": true, "title": "책 제목",
         "previewLabel": "맛보기", "moreUrl": "", "moreField": "" }
     moreUrl/moreField 는 위쪽 "preview" 공통 설정에서도 읽습니다.
   ══════════════════════════════════════════════════════════ */
(function () {
  var LIB = window.WIFE_LIBRARY || {};
  var BOOKS = LIB.books || [];
  var SHARED = LIB.preview || {};

  function cfgOf(entry) {
    return {
      label: entry.previewLabel || '맛보기',
      moreUrl: entry.moreUrl || SHARED.moreUrl || '',
      moreField: entry.moreField || SHARED.moreField || ''
    };
  }

  function previewEntries() {
    return BOOKS.filter(function (b) { return b && b.preview; });
  }

  /* ── 시트(작은 안내 카드) ─────────────────────────────── */
  var sheet = null;

  function buildSheet() {
    var el = document.createElement('div');
    el.className = 'preview-sheet';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML =
      '<div class="ps-dim" data-close="1"></div>' +
      '<div class="ps-card">' +
      '<span class="ps-heart" aria-hidden="true">♡</span>' +
      '<p class="ps-kicker">찡뀸에게</p>' +
      '<h2 class="ps-title"></h2>' +
      '<p class="ps-body"></p>' +
      '<div class="ps-actions">' +
      '<button class="ps-btn ps-yes" type="button"></button>' +
      '<button class="ps-btn ps-no" type="button">다음에</button>' +
      '</div>' +
      '</div>';
    document.body.appendChild(el);

    el.addEventListener('click', function (e) {
      if (e.target.getAttribute('data-close') === '1' || e.target.classList.contains('ps-no')) {
        closeSheet();
      }
    });
    return el;
  }

  function openSheet(entry) {
    if (!sheet) sheet = buildSheet();
    var cfg = cfgOf(entry);
    var title = entry.title || '';
    var titleEl = sheet.querySelector('.ps-title');
    var bodyEl = sheet.querySelector('.ps-body');
    var yesBtn = sheet.querySelector('.ps-yes');

    titleEl.textContent = '『' + title + '』';
    yesBtn.onclick = null;

    if (cfg.moreUrl) {
      bodyEl.textContent = '이 맛보기를 더 읽고 싶다고 호준 오빠에게 전할까요?';
      yesBtn.textContent = '전할게요';
      yesBtn.disabled = false;
      yesBtn.style.display = '';
      sheet.querySelector('.ps-no').textContent = '다음에';
      yesBtn.onclick = function () { sendWish(entry, cfg); };
    } else {
      bodyEl.textContent = '마음을 전하는 길을 아직 준비하고 있어. 조금만 기다려 줘. 호준 오빠가 곧 열어 줄 거야.';
      yesBtn.style.display = 'none';
      sheet.querySelector('.ps-no').textContent = '알겠어';
    }

    sheet.classList.add('show');
  }

  function closeSheet() {
    if (sheet) sheet.classList.remove('show');
  }

  function sendWish(entry, cfg) {
    var bodyEl = sheet.querySelector('.ps-body');
    var yesBtn = sheet.querySelector('.ps-yes');

    if (!cfg.moreField) {
      // 어떤 책인지만 폼 주소에 실어 보낼 수 없는 경우 — 폼을 그대로 열어 준다.
      window.open(cfg.moreUrl, '_blank', 'noopener');
      bodyEl.textContent = '열린 화면에서 한 번만 눌러 주면 호준 오빠에게 전해져.';
      yesBtn.style.display = 'none';
      return;
    }

    var data = new FormData();
    data.append(cfg.moreField, entry.title || entry.id);

    yesBtn.disabled = true;
    yesBtn.textContent = '전하는 중...';

    fetch(cfg.moreUrl.replace('/viewform', '/formResponse'), {
      method: 'POST',
      mode: 'no-cors',
      body: data
    })
      .then(function () {
        bodyEl.textContent = '전했어. 호준 오빠가 보고 다음 편을 준비할 거야 ♡';
        yesBtn.style.display = 'none';
        sheet.querySelector('.ps-no').textContent = '고마워';
        markWished(entry.id);
      })
      .catch(function () {
        bodyEl.textContent = '지금은 전하지 못했어. 잠시 뒤에 다시 눌러 줘.';
        yesBtn.disabled = false;
        yesBtn.textContent = '전할게요';
      });
  }

  /* 어떤 책에 마음을 남겼는지 이 브라우저에만 조용히 기록 */
  function wishKey(id) { return 'wife-ebook:wish:' + id; }

  function markWished(id) {
    try { localStorage.setItem(wishKey(id), new Date().toISOString()); } catch (e) {}
  }

  function hasWished(id) {
    try { return !!localStorage.getItem(wishKey(id)); } catch (e) { return false; }
  }

  /* ── 서가 카드에 붙이기 ───────────────────────────────── */
  function decorate() {
    var grid = document.getElementById('bookGrid');
    if (!grid) return;
    var cards = grid.querySelectorAll('.book-card');
    if (!cards.length) return;

    previewEntries().forEach(function (entry) {
      var title = entry.title || '';
      if (!title) return;
      var card = null;
      for (var i = 0; i < cards.length; i++) {
        var label = cards[i].getAttribute('aria-label') || '';
        if (label.indexOf(title) === 0) { card = cards[i]; break; }
      }
      if (!card || card.getAttribute('data-preview') === '1') return;
      card.setAttribute('data-preview', '1');

      var cfg = cfgOf(entry);

      var cover = card.querySelector('.cover');
      if (cover && !cover.querySelector('.preview-badge')) {
        var badge = document.createElement('span');
        badge.className = 'preview-badge';
        badge.textContent = cfg.label;
        cover.appendChild(badge);
      }

      var meta = card.querySelector('.book-meta');
      if (meta && !meta.querySelector('.preview-more')) {
        var more = document.createElement('div');
        more.className = 'preview-more';
        more.setAttribute('role', 'button');
        more.setAttribute('tabindex', '0');
        more.setAttribute('data-book', entry.id);
        more.textContent = hasWished(entry.id) ? '더 읽고 싶다고 했어 ♡' : '더 읽고 싶어요 ♡';
        meta.appendChild(more);
      }
    });
  }

  var grid = document.getElementById('bookGrid');
  if (grid) {
    // 카드 안쪽 버튼이 책을 열어 버리지 않도록, 캡처 단계에서 먼저 받는다.
    grid.addEventListener('click', function (e) {
      var more = e.target.closest && e.target.closest('.preview-more');
      if (!more) return;
      e.preventDefault();
      e.stopPropagation();
      var entry = null;
      for (var i = 0; i < BOOKS.length; i++) {
        if (BOOKS[i] && BOOKS[i].id === more.getAttribute('data-book')) { entry = BOOKS[i]; break; }
      }
      if (entry) openSheet(entry);
    }, true);

    grid.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var more = e.target.closest && e.target.closest('.preview-more');
      if (!more) return;
      e.preventDefault();
      more.click();
    });

    new MutationObserver(decorate).observe(grid, { childList: true });
    decorate();
  }
})();
