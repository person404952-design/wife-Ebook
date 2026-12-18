#!/usr/bin/env python3
"""책 한 권을 암호화해서 data/ 에 넣고 data/library.js 목록에 등록합니다.

사용 예:
    python3 tools/build_book.py --input build/my-novel.json --id my-novel --spine sage
    WIFE_EBOOK_PASSWORD='<비밀번호>' python3 tools/build_book.py --input build/my-novel.json --id my-novel --spine sage

- 입력 JSON 형식: {"title": "...", "range": "1화 ~ 30화", "intro": "...", "chapters": [{"title": "...", "paragraphs": ["..."]}]}
- 비밀번호는 --pin 인자나 환경변수 WIFE_EBOOK_PASSWORD 로 넘깁니다. 저장소에는 남지 않습니다.
  사이트 index.html 과 똑같이 PBKDF2-SHA256(150,000회) + AES-256-GCM 으로 암호화합니다.
- data/library.js 의 salt / iterations / pinHash 를 그대로 사용하므로
  이미 배포된 사이트와 호환이 유지됩니다.
"""
import argparse
import base64
import hashlib
import json
import os
import re
import sys

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIBRARY = os.path.join(ROOT, "data", "library.js")
PIN_PREFIX = "wife-ebook:v1:"
MARK_START = "/*LIB*/"
MARK_END = "/*END*/"


def read_library():
    src = open(LIBRARY, encoding="utf-8").read()
    m = re.search(re.escape(MARK_START) + r"(.*?)" + re.escape(MARK_END), src, re.S)
    if not m:
        sys.exit("data/library.js 에서 /*LIB*/ ... /*END*/ 구간을 찾지 못했습니다.")
    return json.loads(m.group(1))


def write_library(lib):
    src = open(LIBRARY, encoding="utf-8").read()
    body = json.dumps(lib, ensure_ascii=False, indent=2)
    src = re.sub(
        re.escape(MARK_START) + r".*?" + re.escape(MARK_END),
        MARK_START + body + MARK_END,
        src,
        flags=re.S,
    )
    open(LIBRARY, "w", encoding="utf-8").write(src)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True, help="책 JSON 파일")
    ap.add_argument("--id", required=True, help="책 id (영문/숫자/하이픈)")
    ap.add_argument("--spine", default="rose", help="표지 팔레트 (rose/sage/night/cocoa/lilac/ink)")
    ap.add_argument("--category", help="카테고리 id (예: romance, mystery — data/library.js 의 categories)")
    ap.add_argument("--pin", help="비밀번호 (생략하면 환경변수 WIFE_EBOOK_PASSWORD)")
    args = ap.parse_args()
    pin = (args.pin or os.environ.get("WIFE_EBOOK_PASSWORD") or "").strip()

    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,40}", args.id):
        sys.exit("id 는 영문 소문자/숫자/하이픈만 쓸 수 있습니다.")

    lib = read_library()
    kdf = lib["kdf"]
    salt = base64.b64decode(kdf["salt"])
    iterations = int(kdf["iterations"])

    if pin:
        pin_hash = hashlib.sha256((PIN_PREFIX + pin).encode()).hexdigest()
        if lib.get("pinHash") and lib["pinHash"] != pin_hash:
            sys.exit("비밀번호가 서재 비밀번호(pinHash)와 다릅니다. 다른 비밀번호로 암호화하면 기존 책을 열 수 없으니 멈춥니다.")
        lib["pinHash"] = pin_hash
    if not lib.get("pinHash"):
        sys.exit("library.js 에 pinHash 가 없습니다. --pin 이나 환경변수 WIFE_EBOOK_PASSWORD 를 함께 넘겨주세요.")
    if not pin:
        sys.exit("암호화하려면 비밀번호가 필요합니다. --pin 이나 환경변수 WIFE_EBOOK_PASSWORD 로 넘겨주세요.")

    book = json.load(open(args.input, encoding="utf-8"))
    if not isinstance(book.get("chapters"), list) or not book["chapters"]:
        sys.exit("입력 JSON 에 chapters 배열이 없습니다.")

    payload = dict(book)
    payload["id"] = args.id
    payload.setdefault("title", args.id)
    payload.setdefault("intro", "")
    payload["chapterCount"] = len(payload["chapters"])

    plaintext = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
    key = PBKDF2HMAC(
        algorithm=hashes.SHA256(), length=32, salt=salt, iterations=iterations
    ).derive(pin.encode())

    iv = os.urandom(12)
    ct = AESGCM(key).encrypt(iv, plaintext, None)

    out_path = os.path.join(ROOT, "data", f"book-{args.id}.js")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write("window.WIFE_BOOKS = window.WIFE_BOOKS || {};\n")
        f.write(
            "window.WIFE_BOOKS[%s] = %s;\n"
            % (
                json.dumps(args.id),
                json.dumps(
                    {
                        "v": 1,
                        "iv": base64.b64encode(iv).decode(),
                        "ct": base64.b64encode(ct).decode(),
                    },
                    separators=(",", ":"),
                ),
            )
        )

    # 같은 id 를 다시 올릴 때는 기존 항목의 설정(title·preview·moreUrl 등)을 지우지 않고
    # 새 값만 덮어씁니다.
    old = next((b for b in lib["books"] if b.get("id") == args.id), None)
    entry = dict(old) if old else {}
    entry.update(
        {
            "id": args.id,
            "file": f"data/book-{args.id}.js",
            "spine": args.spine,
            "added": payload.get("added", "") or entry.get("added", ""),
        }
    )
    if args.category:
        entry["category"] = args.category
    books = [b for b in lib["books"] if b["id"] != args.id]
    books.append(entry)
    lib["books"] = books
    write_library(lib)

    print(f"OK  data/book-{args.id}.js  ({len(ct)} bytes, {len(payload['chapters'])} chapters)")
    print(f"    library.js 등록: {entry}")


if __name__ == "__main__":
    main()
