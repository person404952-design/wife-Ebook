# 찡뀸이꺼 — 비밀 서재

비밀번호로 잠긴 개인용 전자책 서재입니다. GitHub Pages로 열립니다.

## 열기

- 주소: https://person404952-design.github.io/wife-Ebook/
- 잠금 화면에서 숫자 네 자리를 누르면 서가가 열립니다.
- 한 번 열면 그 브라우저에서는 잠금이 기억됩니다. 상단 **🔒 잠금** 을 누르면 다시 잠깁니다.
- 리더에서 `← 책장` 으로 서가로 돌아가고, `☰ 회차` 로 회차를 고르고, `가` 로 글꼴·글자 크기·테마를 바꿉니다.
- 읽던 자리는 책마다·회차마다 자동으로 저장됩니다.

## 오늘의 한 마디 (매일 오후 12시 응원 팝업)

- 잠금을 풀어 서재에 들어온 뒤, **한국 시간 오후 12시 이후** 하루 한 번 다정한 카드 팝업이 뜹니다.
- 닫으면 그날 날짜를 브라우저에 남겨 같은 날에는 다시 뜨지 않습니다.
- 문구는 `data/cheer.json` 만 고치면 됩니다. 자세한 형식은 그 파일의 `overrides` 주석을 보세요.

## 구조

```
index.html                 잠금 · 서가 · 리더 (한 페이지)
assets/style.css           화면 스타일
assets/crypto.js           비밀번호 확인(SHA-256) · 책 복호화(AES-256-GCM)
assets/store.js            글꼴 설정 · 읽던 자리 · 잠금 기억
assets/reader.js           리더 (쪽 나누기, 스와이프, 목차, 테마)
assets/app.js              잠금 화면과 서가
data/library.js            서가 목록 + 암호화 설정(salt, pinHash)
data/book-<id>.js          암호화된 책 본문
data/cheer.json            오늘의 한 마디 문구 (날짜별 지정 + 기본 4개)
assets/cheer.js            오늘의 한 마디 팝업 (오후 12시 · 하루 한 번)
tools/build_book.py        새 책을 암호화해서 서가에 넣는 도구
```

책 본문은 저장소에 평문으로 올라가지 않습니다. 비밀번호에서 PBKDF2-SHA256(150,000회)로
키를 만들고 AES-256-GCM으로 암호화한 뒤 Base64로 저장합니다. 브라우저에서 비밀번호를
넣으면 WebCrypto가 같은 방식으로 키를 만들어 그 자리에서 복호화합니다.

## 새 소설 넣기

1. 책 본문을 아래 형식의 JSON으로 준비합니다.

```json
{
  "title": "새 소설 제목",
  "range": "1화 ~ 30화",
  "intro": "한 줄 소개",
  "chapters": [
    { "title": "제1장 ...", "paragraphs": ["문단1", "문단2"] }
  ]
}
```

2. 암호화해서 서가에 등록합니다. (비밀번호는 저장소에 남지 않습니다.)

```bash
python3 tools/build_book.py --input 새책.json --id sae-soseol --spine sage --pin <비밀번호>
```

`--spine` 은 표지 색입니다: `rose`, `sage`, `night`, `cocoa`, `lilac`

3. `data/book-<id>.js` 와 `data/library.js` 를 커밋해서 올리면 서가에 새 책이 한 칸 생깁니다.
