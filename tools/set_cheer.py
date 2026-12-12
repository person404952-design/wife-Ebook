#!/usr/bin/env python3
"""찡뀸이꺼 — 오늘의 한 마디 문구를 data/cheer.json 에 넣고 배포합니다.

사용 예
    python3 tools/set_cheer.py --text "오늘 아침에 적어 준 문구"
    python3 tools/set_cheer.py --date 2026-12-13 --text "내일 문구"
    python3 tools/set_cheer.py --text "..." --dry-run     # 파일만 고치고 커밋은 하지 않음
    python3 tools/set_cheer.py --text "..." --no-push     # 커밋만 하고 푸시는 하지 않음

- 날짜를 생략하면 한국 시간 기준 오늘입니다.
- 문구는 그날 오후 12시 이후 서재에 들어왔을 때 한 번 뜹니다.
- JSON 형식이 깨져 있으면 아무것도 건드리지 않고 멈춥니다.
  (형식이 깨지면 사이트는 기본 문구로 조용히 넘어가므로, 그 전에 잡는 것이 목적입니다.)
"""
import argparse
import json
import os
import subprocess
import sys
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data', 'cheer.json')
KST = timezone(timedelta(hours=9))


def today_kst():
    return datetime.now(KST).strftime('%Y-%m-%d')


def load():
    try:
        with open(DATA, encoding='utf-8') as f:
            data = json.load(f)
    except json.JSONDecodeError as e:
        raise SystemExit('data/cheer.json 형식이 깨져 있습니다 (%s). 고치기 전에는 아무것도 바꾸지 않습니다.' % e)
    if not isinstance(data.get('defaults'), list) or not data['defaults']:
        raise SystemExit('data/cheer.json 에 defaults 문구가 없습니다. 파일을 확인해 주세요.')
    data.setdefault('overrides', {})
    if not isinstance(data['overrides'], dict):
        raise SystemExit('data/cheer.json 의 overrides 가 객체가 아닙니다.')
    return data


def save(data):
    tmp = DATA + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write('\n')
    # 다시 읽어 형식이 유지되는지 확인한 뒤 바꿔 넣습니다.
    with open(tmp, encoding='utf-8') as f:
        json.load(f)
    os.replace(tmp, DATA)


def git(*args):
    return subprocess.run(['git', '-C', ROOT] + list(args), capture_output=True, text=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--date', default=today_kst(), help='YYYY-MM-DD (기본: 한국 시간 오늘)')
    ap.add_argument('--text', required=True, help='그날 띄울 문구')
    ap.add_argument('--dry-run', action='store_true', help='파일만 고치고 커밋하지 않음')
    ap.add_argument('--no-push', action='store_true', help='커밋만 하고 푸시하지 않음')
    args = ap.parse_args()

    when = args.date.strip()
    try:
        datetime.strptime(when, '%Y-%m-%d')
    except ValueError:
        raise SystemExit('날짜는 YYYY-MM-DD 형식이어야 합니다: ' + when)

    text = ' '.join(args.text.split())
    if not text:
        raise SystemExit('문구가 비어 있습니다.')

    data = load()
    data['overrides'][when] = text
    save(data)

    print('저장: data/cheer.json overrides["%s"]' % when)
    print('문구: %s' % text)

    if args.dry_run:
        print('(--dry-run: 커밋하지 않았습니다)')
        return 0

    st = git('status', '--porcelain', 'data/cheer.json')
    if not st.stdout.strip():
        print('바뀐 내용이 없습니다.')
        return 0

    c = git('add', 'data/cheer.json')
    if c.returncode:
        print(c.stderr, file=sys.stderr)
        return 1
    msg = '오늘의 한 마디 %s: %s' % (when, text)
    c = git('commit', '-m', msg)
    if c.returncode:
        print(c.stderr, file=sys.stderr)
        return 1
    print('커밋: ' + msg)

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
