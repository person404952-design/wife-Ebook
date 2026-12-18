#!/usr/bin/env python3
"""찡뀸이꺼 — 오늘의 한 마디 문구를 암호화해서 data/cheer.js 에 넣고 배포합니다.

문구는 책 본문(data/book-*.js)과 똑같이 PIN → PBKDF2-SHA256(150,000회) → AES-256-GCM
으로 암호화되어 저장소에는 알아볼 수 없는 문자열만 남습니다. 평문은 로컬의
build/cheer.json (git 에 올라가지 않음)에만 있습니다.

사용 예
    WIFE_EBOOK_PASSWORD='<비밀번호>' python3 tools/set_cheer.py --text "오늘 아침에 적어 준 문구"
    python3 tools/set_cheer.py --text "오늘 아침에 적어 준 문구" --pin <비밀번호>
    python3 tools/set_cheer.py --date 2026-12-13 --text "내일 문구"
    python3 tools/set_cheer.py --text "..." --dry-run     # 파일만 고치고 커밋은 하지 않음
    python3 tools/set_cheer.py --text "..." --no-push     # 커밋만 하고 푸시는 하지 않음
    python3 tools/set_cheer.py                            # 문구는 그대로 두고 다시 암호화만
    python3 tools/set_cheer.py --import                   # 옛 평문 data/cheer.json 을 build/ 로 옮겨 옴

- 날짜를 생략하면 한국 시간 기준 오늘입니다.
- 문구는 그날 오후 12시 이후 서재에 들어왔을 때 한 번 뜹니다.
- 열쇠는 build/cheer.key 에 한 번만 만들어 두고 다시 씁니다(둘 다 git 에 올라가지 않음).
  PIN 이 바뀌어 열쇠가 맞지 않으면 --pin 을 넘겨 새로 만듭니다.
- 형식이 깨진 JSON 은 건드리지 않고 멈춥니다.
"""
import argparse
import base64
import hashlib
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timedelta, timezone

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIBRARY = os.path.join(ROOT, 'data', 'library.js')
PLAIN = os.path.join(ROOT, 'build', 'cheer.json')        # gitignore 대상 (평문 원본)
OLD_PLAIN = os.path.join(ROOT, 'data', 'cheer.json')     # 옛 평문 (저장소에서 지웁니다)
DATA = os.path.join(ROOT, 'data', 'cheer.js')            # 암호문 (배포본)
KEYFILE = os.path.join(ROOT, 'build', 'cheer.key')       # 열쇠 캐시 (gitignore 대상)
PIN_PREFIX = 'wife-ebook:v1:'
KST = timezone(timedelta(hours=9))
MARK_START = '/*LIB*/'
MARK_END = '/*END*/'


def today_kst():
    return datetime.now(KST).strftime('%Y-%m-%d')


def die(msg):
    raise SystemExit(msg)


def read_library():
    src = open(LIBRARY, encoding='utf-8').read()
    m = re.search(re.escape(MARK_START) + r'(.*?)' + re.escape(MARK_END), src, re.S)
    if not m:
        die('data/library.js 에서 /*LIB*/ ... /*END*/ 구간을 찾지 못했습니다.')
    lib = json.loads(m.group(1))
    if not lib.get('kdf') or not lib.get('pinHash'):
        die('data/library.js 에 kdf / pinHash 가 없습니다.')
    return lib


def derive_key(pin, kdf):
    salt = base64.b64decode(kdf['salt'])
    rounds = int(kdf.get('iterations') or 150000)
    return PBKDF2HMAC(
        algorithm=hashes.SHA256(), length=32, salt=salt, iterations=rounds
    ).derive(pin.encode())


def get_key(lib, pin):
    """PIN 이 있으면 열쇠를 만들고, 없으면 build/cheer.key 에 둔 열쇠를 씁니다."""
    kdf = lib['kdf']
    want = {
        'salt': kdf['salt'],
        'iterations': int(kdf.get('iterations') or 150000),
        'pinHash': lib['pinHash'],
    }

    if pin:
        if hashlib.sha256((PIN_PREFIX + pin).encode()).hexdigest() != lib['pinHash']:
            die('PIN 이 서재 비밀번호와 다릅니다. 암호를 맞춰야 기존 문구를 풀고 새로 넣을 수 있습니다.')
        key = derive_key(pin, kdf)
        saved = dict(want, key=base64.b64encode(key).decode())
        os.makedirs(os.path.dirname(KEYFILE), exist_ok=True)
        with open(KEYFILE, 'w', encoding='utf-8') as f:
            json.dump(saved, f, indent=2)
            f.write('\n')
        return key

    try:
        with open(KEYFILE, encoding='utf-8') as f:
            saved = json.load(f)
    except FileNotFoundError:
        die('열쇠(build/cheer.key)가 없습니다. --pin <서재 비밀번호> 를 함께 넘겨 주세요.')
    if {k: saved.get(k) for k in want} != want:
        die('서재 비밀번호가 바뀐 것 같습니다(열쇠가 맞지 않음). --pin <새 비밀번호> 로 다시 만들어 주세요.')
    return base64.b64decode(saved['key'])


def decrypt(blob, key):
    plain = AESGCM(key).decrypt(
        base64.b64decode(blob['iv']), base64.b64decode(blob['ct']), None
    )
    return json.loads(plain.decode())


def read_encrypted(key):
    if not os.path.exists(DATA):
        return None
    src = open(DATA, encoding='utf-8').read()
    m = re.search(r'window\.WIFE_CHEER\s*=\s*(\{.*\})\s*;', src, re.S)
    if not m:
        die('data/cheer.js 를 읽지 못했습니다(형식이 다릅니다).')
    return decrypt(json.loads(m.group(1)), key)


def validate(data):
    if not isinstance(data.get('defaults'), list) or not data['defaults']:
        die('defaults 문구가 없습니다. build/cheer.json 을 확인해 주세요.')
    if not all(isinstance(t, str) and t.strip() for t in data['defaults']):
        die('defaults 안에 빈 문구가 있습니다.')
    if not isinstance(data.get('overrides', {}), dict):
        die('overrides 가 객체가 아닙니다.')
    for k, v in data.get('overrides', {}).items():
        if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', k or ''):
            die('overrides 의 날짜는 YYYY-MM-DD 형식이어야 합니다: %r' % k)
        if not isinstance(v, str) or not v.strip():
            die('overrides[%s] 문구가 비어 있습니다.' % k)
    if 'anchor' in data and not re.fullmatch(r'\d{4}-\d{2}-\d{2}', data['anchor'] or ''):
        die('anchor 는 YYYY-MM-DD 형식이어야 합니다: %r' % data['anchor'])
    return data


def load_plain(key, import_old=False):
    if import_old or not os.path.exists(PLAIN):
        if os.path.exists(OLD_PLAIN):
            with open(OLD_PLAIN, encoding='utf-8') as f:
                data = json.load(f)
            save_plain(data)
            print('옛 평문 data/cheer.json 을 build/cheer.json 으로 옮겼습니다.')
            return validate(data)
    try:
        with open(PLAIN, encoding='utf-8') as f:
            return validate(json.load(f))
    except FileNotFoundError:
        pass
    except json.JSONDecodeError as e:
        die('build/cheer.json 형식이 깨져 있습니다 (%s). 고치기 전에는 아무것도 바꾸지 않습니다.' % e)

    data = read_encrypted(key)
    if data is None:
        die('문구 원본이 없습니다. build/cheer.json 이 없고 data/cheer.js 도 없습니다.')
    save_plain(data)
    print('data/cheer.js 를 풀어 build/cheer.json 에 두었습니다.')
    return validate(data)


def save_plain(data):
    os.makedirs(os.path.dirname(PLAIN), exist_ok=True)
    tmp = PLAIN + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write('\n')
    with open(tmp, encoding='utf-8') as f:
        json.load(f)
    os.replace(tmp, PLAIN)


def write_encrypted(data, key):
    payload = {k: v for k, v in data.items() if not str(k).startswith('_')}
    plaintext = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode()
    iv = os.urandom(12)
    ct = AESGCM(key).encrypt(iv, plaintext, None)
    blob = {
        'v': 1,
        'iv': base64.b64encode(iv).decode(),
        'ct': base64.b64encode(ct).decode(),
    }
    # 쓴 암호문을 다시 풀어 내용이 그대로인지 확인한 뒤에 저장합니다.
    if decrypt(blob, key) != payload:
        die('암호화 확인에 실패했습니다. 아무것도 저장하지 않았습니다.')
    tmp = DATA + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        f.write('window.WIFE_CHEER = %s;\n' % json.dumps(blob, separators=(',', ':')))
    os.replace(tmp, DATA)
    return len(ct)


def git(*args):
    return subprocess.run(['git', '-C', ROOT] + list(args), capture_output=True, text=True)


def check_no_plaintext(data):
    """배포될 파일(작업 폴더의 추적 파일)에 평문 문구가 남아 있지 않은지 확인합니다."""
    phrases = list(data.get('defaults') or []) + list((data.get('overrides') or {}).values())
    phrases = [p.strip() for p in phrases if p and p.strip()]
    if not phrases:
        return []
    args = ['grep', '-I', '-n', '-F']
    for p in phrases:
        args += ['-e', p]
    args += ['--']
    r = git(*args)
    if r.returncode not in (0, 1):
        return ['평문 검사에 실패했습니다: ' + (r.stderr or r.stdout).strip()]
    hits = [ln for ln in r.stdout.splitlines() if ln.strip()]
    return hits


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--date', default=today_kst(), help='YYYY-MM-DD (기본: 한국 시간 오늘)')
    ap.add_argument('--text', help='그날 띄울 문구 (생략하면 다시 암호화만)')
    ap.add_argument('--pin', help='서재 비밀번호 (생략하면 환경변수 WIFE_EBOOK_PASSWORD)')
    ap.add_argument('--import', dest='do_import', action='store_true',
                    help='옛 평문 data/cheer.json 을 build/cheer.json 으로 옮겨 옴')
    ap.add_argument('--dry-run', action='store_true', help='파일만 고치고 커밋하지 않음')
    ap.add_argument('--no-push', action='store_true', help='커밋만 하고 푸시하지 않음')
    args = ap.parse_args()

    lib = read_library()
    pin = (args.pin or os.environ.get('WIFE_EBOOK_PASSWORD') or '').strip() or None
    key = get_key(lib, pin)

    when = (args.date or '').strip()
    try:
        datetime.strptime(when, '%Y-%m-%d')
    except ValueError:
        die('날짜는 YYYY-MM-DD 형식이어야 합니다: ' + when)

    data = load_plain(key, args.do_import)

    if args.text is not None:
        text = ' '.join(args.text.split())
        if not text:
            die('문구가 비어 있습니다.')
        data.setdefault('overrides', {})[when] = text
    else:
        text = ''
    validate(data)
    save_plain(data)

    size = write_encrypted(data, key)
    if args.text is not None:
        print('저장: data/cheer.js (암호화) overrides["%s"]' % when)
        print('문구: %s' % text)
    else:
        print('저장: data/cheer.js (암호화) — 문구는 그대로')
    print('암호문 %d bytes · 기본 문구 %d개 · 날짜별 문구 %d개'
          % (size, len(data['defaults']), len(data.get('overrides') or {})))

    if args.dry_run:
        print('(--dry-run: 옛 평문을 지우지 않고, 커밋도 하지 않았습니다)')
        return 0

    removed = False
    if os.path.exists(OLD_PLAIN):
        os.remove(OLD_PLAIN)
        removed = True

    paths = ['data/cheer.js', 'data/cheer.json'] if removed else ['data/cheer.js']
    c = git('add', *paths)
    if c.returncode:
        print(c.stderr, file=sys.stderr)
        return 1

    hits = check_no_plaintext(data)
    if hits:
        print('평문이 저장소 파일에 남아 있어 멈췄습니다:', file=sys.stderr)
        for h in hits:
            print('  ' + h, file=sys.stderr)
        return 1

    st = git('diff', '--cached', '--name-only')
    if not st.stdout.strip():
        print('바뀐 내용이 없습니다.')
        return 0

    msg = ('오늘의 한 마디 %s: %s (암호화 저장)' % (when, text)) if text else '오늘의 한 마디 문구 암호화 저장'
    c = git('commit', '-m', msg)
    if c.returncode:
        print(c.stderr, file=sys.stderr)
        return 1
    print('커밋: ' + msg)
    if removed:
        print('옛 평문 data/cheer.json 은 저장소에서 지웠습니다.')

    if args.no_push:
        print('(--no-push: 푸시하지 않았습니다)')
        return 0

    p = git('push', 'origin', 'HEAD:main')
    if p.returncode:
        print(p.stderr or p.stdout, file=sys.stderr)
        print('푸시에 실패했습니다. 커밋은 남아 있으니 직접 push 해 주세요.', file=sys.stderr)
        return 1
    print('푸시 완료 — 1~2분 뒤 GitHub Pages 에 반영되고, 다음에 서재를 열 때 새 문구가 뜹니다.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
