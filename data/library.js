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
      "range": "12화 ~ 200화 (연재 중 · 137화 원문 대기)"
    }
  ]
}/*END*/;
