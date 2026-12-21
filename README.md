# 찡뀸이꺼 — 비밀 서재

비밀번호로 잠긴 개인용 전자책 서재입니다. GitHub Pages로 열립니다.

## 열기

- 주소: https://person404952-design.github.io/wife-Ebook/
- 잠금 화면에서 비밀번호를 입력하고 **열기**(또는 Enter)를 누르면 **홈 화면**(「찡찡이뀸만의 서재」)이 열립니다. 입력 칸 오른쪽 **보기** 로 비밀번호를 잠시 보이게 할 수도 있습니다.
- 홈 화면의 **서재 들어가기** 를 누르면 책장으로 들어가고, 왼쪽(모바일은 위쪽) 카테고리에서 `로맨스, 코미디` / `추리` 를 골라 책을 봅니다.
- 한 번 열면 그 브라우저에서는 잠금이 기억됩니다. **🔒 잠금** 을 누르면 다시 잠깁니다.
- 리더에서 `← 책장` 으로 책장으로 돌아가고, `☰ 회차` 로 회차를 고르고, `가` 로 글꼴·글자 크기·테마를 바꿉니다.
- 읽던 자리는 책마다·회차마다 자동으로 저장됩니다.

## 카테고리와 책 순서

- 카테고리와 각 책의 소속은 `data/library.js` 의 `categories` 와 책 항목의 `category` 에 적혀 있습니다.
- 책장은 **맛보기(`preview`: true)가 아닌 일반 소설을 먼저, 그다음에 맛보기** 순서로 그립니다(같은 무리는 등록 순서 유지).
- 새 책은 `tools/build_book.py ... --category romance` 처럼 카테고리를 넘겨 넣습니다. 카테고리를 정하지 않은 책이 있으면 `기타` 칸이 자동으로 생겨 숨지 않습니다.

## 오늘의 한 마디 (매일 오후 12시 응원 팝업)

- 잠금을 풀어 서재에 들어온 뒤, **한국 시간 오후 12시 이후** 하루 한 번 다정한 카드 팝업이 뜹니다.
- 닫으면 그날 날짜를 브라우저에 남겨 같은 날에는 다시 뜨지 않습니다.
- 문구도 책 본문과 똑같이 **비밀번호로 암호화되어** `data/cheer.js` 에 들어 있습니다. 평문 문구는 저장소 어디에도 없고, 잠금을 푼 뒤에만 그 자리에서 복호화됩니다(잠금 화면에서는 받지도 풀지도 않음).
- 책장 왼쪽 사이드바의 **💌 하루 한줄** 버튼을 누르면 지금까지 보냈던 날짜별 문구(`overrides`)를 최신순 카드로 모아 볼 수 있습니다. 오늘 날짜 문구는 낮 12시 전에도 보이며, 낮 12시 자동 팝업은 그대로 오후 12시 이후에 뜹니다. 잠그면 모아 둔 목록도 화면과 메모리에서 지워집니다.

### 그날 문구 넣기

문구 원본은 로컬의 `build/cheer.json` 에만 있습니다(`.gitignore` 등록 — 푸시되지 않음).
`overrides` 에 날짜(한국 시간)를 하나 넣으면 그날은 그 문구가 뜹니다.

```json
"overrides": {
  "2026-12-13": "오늘 아침에 적어 준 문구"
}
```

명령 한 줄로 넣고 암호화·커밋·푸시까지 합니다. (형식이 깨진 JSON 은 건드리지 않고 멈춥니다.)

```bash
python3 tools/set_cheer.py --text "오늘 아침에 적어 준 문구"          # 오늘 날짜
python3 tools/set_cheer.py --date 2026-12-13 --text "내일 문구"
python3 tools/set_cheer.py --text "..." --dry-run                   # 암호화까지만, 커밋 안 함
python3 tools/set_cheer.py --pin <비밀번호>                          # 문구는 두고 다시 암호화만
WIFE_EBOOK_PASSWORD='<비밀번호>' python3 tools/set_cheer.py --text "..."   # 비밀번호를 환경변수로
```

- 열쇠는 처음 한 번 `build/cheer.key` 에 만들어 두고 다시 씁니다(역시 푸시되지 않음). 비밀번호를 바꿨을 때만 `--pin`(또는 `WIFE_EBOOK_PASSWORD`)을 넘깁니다.
- 새 컴퓨터에서 처음 돌릴 때는 `--pin` 으로 열쇠를 만들면 `data/cheer.js` 를 풀어 `build/cheer.json` 을 새로 만듭니다.
- 그날 날짜 문구가 없으면 `defaults` 4개가 `anchor` 날짜부터 하루씩 돌아가며 뜹니다.
- 문구 암호문은 페이지를 열 때마다 `?v=시각` 으로 새로 받아 옵니다. 푸시 뒤 서재를 다시 열면 바로 반영됩니다.
- 시간 기준은 기기 시간대와 상관없이 항상 한국 시간(Asia/Seoul)입니다.

## 구조

```
index.html                 잠금 · 홈 · 책장(카테고리) · 리더 (한 페이지)
assets/style.css           화면 스타일
assets/crypto.js           비밀번호 확인(SHA-256) · 책 복호화(AES-256-GCM)
assets/store.js            글꼴 설정 · 읽던 자리 · 잠금 기억
assets/reader.js           리더 (쪽 나누기, 스와이프, 목차, 테마)
assets/app.js              잠금 화면, 홈, 책장과 카테고리
data/library.js            서가 목록 + 암호화 설정(salt, pinHash)
data/book-<id>.js          암호화된 책 본문
data/cheer.js              암호화된 「오늘의 한 마디」 문구 (날짜별 지정 + 기본 4개)
assets/cheer.js            오늘의 한 마디 팝업 + 하루 한줄 모아보기 (오후 12시 · 하루 한 번 · 잠금 푼 뒤 복호화)
tools/build_book.py        새 책을 암호화해서 서가에 넣는 도구
tools/set_cheer.py         오늘의 한 마디 문구를 암호화해서 넣고 커밋·푸시하는 도구
build/cheer.json           문구 평문 원본 (로컬 전용 · .gitignore)
```

책 본문과 응원 문구는 저장소에 평문으로 올라가지 않습니다. 비밀번호에서
PBKDF2-SHA256(150,000회)로 키를 만들고 AES-256-GCM으로 암호화한 뒤 Base64로 저장합니다.
브라우저에서 비밀번호를 넣으면 WebCrypto가 같은 방식으로 키를 만들어 그 자리에서
복호화합니다. 응원 팝업은 잠금을 푼 직후에 그 열쇠로 문구를 풀고, 잠그면 풀어 둔 문구를
메모리에서 버립니다.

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
# 또는: WIFE_EBOOK_PASSWORD='<비밀번호>' python3 tools/build_book.py --input 새책.json --id sae-soseol --spine sage
```

`--spine` 은 표지 색입니다: `rose`, `sage`, `night`, `cocoa`, `lilac`

3. `data/book-<id>.js` 와 `data/library.js` 를 커밋해서 올리면 서가에 새 책이 한 칸 생깁니다.

## 맛보기 책 표시 (표지 배지 · 더 읽고 싶어요)

완결작과 구분되는 맛보기 책은 `data/library.js` 의 책 항목에 아래 값을 넣으면,
`assets/preview.js` 가 서가 카드에 **표지 `맛보기` 배지**와 **"더 읽고 싶어요 ♡" 버튼**을 붙입니다.
(app.js 는 건드리지 않습니다. 책을 여러 권 동시에 추가해도 서로 겹치지 않습니다.)

```json
{
  "id": "dahaeng",
  "file": "data/book-dahaeng.js",
  "spine": "lilac",
  "title": "다행히 너를 만나서",
  "preview": true,
  "previewLabel": "맛보기",
  "moreUrl": "",
  "moreField": ""
}
```

- `title` 은 서가 카드를 찾는 데 씁니다(책 본문의 제목과 같게).
- `moreUrl` 에 Google Forms 응답 주소(`…/viewform`)를 넣고 `moreField` 에 그 폼의 문항 이름
  (예: `entry.123456789`)을 넣으면, 버튼을 눌렀을 때 책 제목이 그 폼으로 전송됩니다.
- `moreUrl` 이 비어 있으면 버튼은 "아직 준비 중" 안내를 보여 줍니다.
- 여러 맛보기 책이 같은 폼을 쓰려면 `library.js` 최상위에 `"preview": { "moreUrl": "…", "moreField": "…" }`
  를 한 번만 두면 됩니다(책 항목에 값이 있으면 그쪽이 우선).

