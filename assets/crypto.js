/* ══════════════════════════════════════════════════════════
   WECrypto — 비밀번호 확인 + 책 복호화
   · 비밀번호는 SHA-256 해시로만 비교합니다.
   · 책 본문은 PBKDF2-SHA256(150,000회) → AES-256-GCM 으로
     암호화되어 있어 저장소에는 알아볼 수 없는 문자열만 남습니다.
   ══════════════════════════════════════════════════════════ */
window.WECrypto = (function () {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const PIN_PREFIX = 'wife-ebook:v1:';

  function available() {
    return !!(window.crypto && window.crypto.subtle && window.crypto.subtle.digest);
  }

  function b64ToBytes(b64) {
    const bin = atob(String(b64).replace(/[\s\r\n]/g, ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function bytesToB64(bytes) {
    const arr = new Uint8Array(bytes);
    let s = '';
    const CH = 0x8000;
    for (let i = 0; i < arr.length; i += CH) {
      s += String.fromCharCode.apply(null, arr.subarray(i, i + CH));
    }
    return btoa(s);
  }

  function toHex(buf) {
    return Array.prototype.map
      .call(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  async function sha256Hex(text) {
    const digest = await crypto.subtle.digest('SHA-256', enc.encode(text));
    return toHex(digest);
  }

  /** 비밀번호가 맞는지 (해시 비교) */
  async function checkPin(pin, pinHash) {
    const hex = await sha256Hex(PIN_PREFIX + pin);
    // 길이를 맞춰 비교해 타이밍 차이를 줄입니다.
    if (hex.length !== pinHash.length) return false;
    let diff = 0;
    for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ pinHash.charCodeAt(i);
    return diff === 0;
  }

  /** 비밀번호 → AES-GCM 키 */
  async function deriveKey(pin, kdf) {
    const baseKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(pin),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: b64ToBytes(kdf.salt),
        iterations: Number(kdf.iterations) || 150000,
        hash: 'SHA-256'
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      true,
      ['decrypt']
    );
  }

  async function exportKey(key) {
    return bytesToB64(await crypto.subtle.exportKey('raw', key));
  }

  async function importKey(b64) {
    return crypto.subtle.importKey('raw', b64ToBytes(b64), { name: 'AES-GCM' }, true, ['decrypt']);
  }

  /** 암호문 하나 풀기 → JSON (책 본문·응원 문구 공통) */
  async function decryptJSON(key, blob) {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64ToBytes(blob.iv), tagLength: 128 },
      key,
      b64ToBytes(blob.ct)
    );
    return JSON.parse(dec.decode(plain));
  }

  /** 암호문 한 권 풀기 → 책 JSON */
  async function decryptBook(key, blob) {
    return decryptJSON(key, blob);
  }

  return {
    available,
    b64ToBytes,
    bytesToB64,
    sha256Hex,
    checkPin,
    deriveKey,
    exportKey,
    importKey,
    decryptJSON,
    decryptBook
  };
})();
