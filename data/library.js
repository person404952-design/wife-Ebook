/* ────────────────────────────────────────────────
   찡뀸이꺼 서재 — 서가 목록
   책은 tools/build_book.py 로 암호화해서 여기에 등록합니다.
   ──────────────────────────────────────────────── */
window.WIFE_LIBRARY = /*LIB*/{
  "name": "찡뀸이꺼 서재",
  "version": 1,
  "categories": [
    {
      "id": "romance",
      "label": "로맨스, 코미디"
    },
    {
      "id": "mystery",
      "label": "추리"
    }
  ],
  "kdf": {
    "name": "PBKDF2",
    "hash": "SHA-256",
    "iterations": 150000,
    "salt": "xlo/sNlcbN9CdEU5r8Fxhg=="
  },
  "pinHash": "81c9de406b0cf501caf4439a472ea88c74b37f9fb27d59838f3bee42e5dd4b32",
  "books": [
    {
      "id": "five-anniversary",
      "file": "data/book-five-anniversary.js",
      "spine": "rose",
      "added": "",
      "category": "romance"
    },
    {
      "id": "dahaeng",
      "file": "data/book-dahaeng.js",
      "spine": "lilac",
      "added": "2026-12-12",
      "title": "다행히 너를 만나서",
      "preview": true,
      "previewLabel": "맛보기",
      "moreUrl": "https://docs.google.com/forms/d/e/1FAIpQLSeyeEAN1zntYFpCnF2DjWAv9NL6gyrETFTsSf34Fwe_nWHF4A/viewform",
      "moreField": "entry.1999629442",
      "category": "romance"
    },
    {
      "id": "marry-drowsy",
      "file": "data/book-marry-drowsy.js",
      "spine": "night",
      "added": "2026-12-12",
      "title": "결혼하고 싶어 잠 못 드는 밤",
      "preview": true,
      "previewLabel": "맛보기",
      "moreUrl": "https://docs.google.com/forms/d/e/1FAIpQLSeyeEAN1zntYFpCnF2DjWAv9NL6gyrETFTsSf34Fwe_nWHF4A/viewform",
      "moreField": "entry.1999629442",
      "category": "romance"
    },
    {
      "id": "mozong",
      "file": "data/book-mozong.js",
      "spine": "cocoa",
      "added": "2026-12-12",
      "title": "이혼 후, 나는 목 대표의 보물이 되었다",
      "preview": true,
      "previewLabel": "맛보기",
      "moreUrl": "https://docs.google.com/forms/d/e/1FAIpQLSeyeEAN1zntYFpCnF2DjWAv9NL6gyrETFTsSf34Fwe_nWHF4A/viewform",
      "moreField": "entry.1999629442",
      "category": "romance"
    },
    {
      "id": "gaozhi3",
      "file": "data/book-gaozhi3.js",
      "spine": "sage",
      "added": "2026-12-12",
      "title": "고지능 범죄 3 : 물리 교사의 시공간 트릭",
      "preview": true,
      "previewLabel": "맛보기",
      "moreUrl": "https://docs.google.com/forms/d/e/1FAIpQLSeyeEAN1zntYFpCnF2DjWAv9NL6gyrETFTsSf34Fwe_nWHF4A/viewform",
      "moreField": "entry.1999629442",
      "category": "mystery"
    },
    {
      "id": "qingming",
      "file": "data/book-qingming.js",
      "spine": "ink",
      "added": "2026-12-12",
      "title": "청명상하도 암호",
      "preview": true,
      "previewLabel": "맛보기",
      "moreUrl": "https://docs.google.com/forms/d/e/1FAIpQLSeyeEAN1zntYFpCnF2DjWAv9NL6gyrETFTsSf34Fwe_nWHF4A/viewform",
      "moreField": "entry.1999629442",
      "category": "mystery"
    },
    {
      "id": "end-believed",
      "file": "data/book-end-believed.js",
      "spine": "wine",
      "added": "2026-12-14",
      "range": "23화 ~ 228화 (완결)",
      "category": "romance"
    },
    {
      "id": "turning-point",
      "file": "data/book-turning-point.js",
      "spine": "night",
      "added": "2026-12-17",
      "category": "romance",
      "range": "13화 ~ 290화 (완결)"
    },
    {
      "id": "emperor-escape",
      "file": "data/book-emperor-escape.js",
      "spine": "sage",
      "added": "2026-12-26",
      "category": "romance",
      "range": "12화 ~ 100화 (연재 중)"
    }
  ]
}/*END*/;
