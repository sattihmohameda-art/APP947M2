(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MyTydsCrypto = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAGIC_PREFIX = 'MYTYDS-LOCKED-V1:';
  const APP_KEY_SEED = 'MyTyds::EncryptedArchive::v1::84b9d1c2-5e3a-47f0-a912-2026';

  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  function utf8Encode(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(String(str));
    const bin = unescape(encodeURIComponent(String(str)));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function utf8Decode(bytes) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(bin));
  }

  function concatBytes(...arrays) {
    let total = 0;
    for (const a of arrays) total += a.length;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const a of arrays) {
      out.set(a, offset);
      offset += a.length;
    }
    return out;
  }

  function sha256Bytes(msg) {
    const len = msg.length;
    const bitLenHi = Math.floor((len * 8) / 0x100000000);
    const bitLenLo = (len * 8) >>> 0;
    const paddedLen = Math.ceil((len + 9) / 64) * 64;
    const buf = new Uint8Array(paddedLen);
    buf.set(msg, 0);
    buf[len] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(paddedLen - 8, bitLenHi, false);
    dv.setUint32(paddedLen - 4, bitLenLo, false);

    let h0 = 0x6a09e667;
    let h1 = 0xbb67ae85;
    let h2 = 0x3c6ef372;
    let h3 = 0xa54ff53a;
    let h4 = 0x510e527f;
    let h5 = 0x9b05688c;
    let h6 = 0x1f83d9ab;
    let h7 = 0x5be0cd19;
    const w = new Uint32Array(64);
    const rotr = (v, n) => (v >>> n) | (v << (32 - n));

    for (let off = 0; off < paddedLen; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let a = h0; let b = h1; let c = h2; let d = h3;
      let e = h4; let f = h5; let g = h6; let h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[i] + w[i]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }

    const out = new Uint8Array(32);
    const outDv = new DataView(out.buffer);
    [h0, h1, h2, h3, h4, h5, h6, h7].forEach((val, idx) => outDv.setUint32(idx * 4, val >>> 0, false));
    return out;
  }

  function hmacSha256(key, data) {
    let k = key;
    if (k.length > 64) k = sha256Bytes(k);
    const ipad = new Uint8Array(64);
    const opad = new Uint8Array(64);
    for (let i = 0; i < 64; i++) {
      const kb = i < k.length ? k[i] : 0;
      ipad[i] = kb ^ 0x36;
      opad[i] = kb ^ 0x5c;
    }
    const inner = sha256Bytes(concatBytes(ipad, data));
    return sha256Bytes(concatBytes(opad, inner));
  }

  function randomBytes(len) {
    const out = new Uint8Array(len);
    const gCrypto = typeof globalThis !== 'undefined' && globalThis.crypto;
    if (gCrypto && typeof gCrypto.getRandomValues === 'function') {
      gCrypto.getRandomValues(out);
      return out;
    }
    try {
      // Node.js fallback
      const nodeCrypto = require('crypto');
      return new Uint8Array(nodeCrypto.randomBytes(len));
    } catch {
      for (let i = 0; i < len; i++) out[i] = Math.floor(Math.random() * 256);
      return out;
    }
  }

  function bytesToBase64(bytes) {
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const clean = String(b64).replace(/\s+/g, '');
    if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(clean, 'base64'));
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function deriveKeys(salt, passphrase) {
    const seed = utf8Encode(`${APP_KEY_SEED}::${String(passphrase || '')}`);
    let state = hmacSha256(seed, salt);
    const rounds = 1500;
    for (let i = 0; i < rounds; i++) {
      state = sha256Bytes(concatBytes(state, salt, seed));
    }
    const encKey = hmacSha256(state, utf8Encode('enc'));
    const macKey = hmacSha256(state, utf8Encode('mac'));
    return { encKey, macKey };
  }

  function ctrCrypt(encKey, nonce, input) {
    const out = new Uint8Array(input.length);
    const ctrBuf = new Uint8Array(4);
    const ctrDv = new DataView(ctrBuf.buffer);
    let blockIdx = 0;
    for (let off = 0; off < input.length; off += 32) {
      ctrDv.setUint32(0, blockIdx++, false);
      const ks = sha256Bytes(concatBytes(encKey, nonce, ctrBuf));
      const limit = Math.min(32, input.length - off);
      for (let j = 0; j < limit; j++) {
        out[off + j] = input[off + j] ^ ks[j];
      }
    }
    return out;
  }

  function encryptBackup(dataObj, passphrase = '') {
    const cleanPass = typeof passphrase === 'string' ? passphrase.trim() : '';
    const salt = randomBytes(16);
    const nonce = randomBytes(16);
    const flags = new Uint8Array([cleanPass ? 1 : 0]);
    const plain = utf8Encode(JSON.stringify(dataObj));
    const { encKey, macKey } = deriveKeys(salt, cleanPass);
    const cipher = ctrCrypt(encKey, nonce, plain);
    const bodyWithoutMac = concatBytes(flags, salt, nonce, cipher);
    const mac = hmacSha256(macKey, concatBytes(utf8Encode(MAGIC_PREFIX), bodyWithoutMac));
    const packed = concatBytes(bodyWithoutMac, mac);
    return `${MAGIC_PREFIX}${bytesToBase64(packed)}`;
  }

  function decryptBackup(rawText, passphrase = '') {
    const trimmed = String(rawText || '').trim();
    if (!trimmed.startsWith(MAGIC_PREFIX)) {
      const err = new Error('Format de sauvegarde MyTyds non reconnu.');
      err.code = 'INVALID_FORMAT';
      throw err;
    }

    let packed;
    try {
      packed = base64ToBytes(trimmed.slice(MAGIC_PREFIX.length));
    } catch {
      const err = new Error('Fichier de sauvegarde chiffré corrompu.');
      err.code = 'CORRUPT';
      throw err;
    }

    if (packed.length < 1 + 16 + 16 + 32 + 2) {
      const err = new Error('Fichier de sauvegarde chiffré incomplet.');
      err.code = 'CORRUPT';
      throw err;
    }

    const flags = packed[0];
    const hasPass = (flags & 1) === 1;
    const cleanPass = typeof passphrase === 'string' ? passphrase.trim() : '';
    if (hasPass && !cleanPass) {
      const err = new Error('Cette sauvegarde est protégée par un mot de passe.');
      err.code = 'PASSPHRASE_REQUIRED';
      throw err;
    }

    const salt = packed.subarray(1, 17);
    const nonce = packed.subarray(17, 33);
    const cipher = packed.subarray(33, packed.length - 32);
    const tag = packed.subarray(packed.length - 32);

    const { encKey, macKey } = deriveKeys(salt, cleanPass);
    const expectedTag = hmacSha256(
      macKey,
      concatBytes(utf8Encode(MAGIC_PREFIX), packed.subarray(0, packed.length - 32))
    );

    let diff = 0;
    for (let i = 0; i < 32; i++) diff |= tag[i] ^ expectedTag[i];
    if (diff !== 0) {
      const err = new Error(
        hasPass
          ? 'Mot de passe incorrect ou fichier altéré.'
          : 'Impossible de déchiffrer ce fichier (fichier altéré ou non généré par MyTyds).'
      );
      err.code = hasPass ? 'WRONG_PASSPHRASE' : 'BAD_MAC';
      throw err;
    }

    const plain = ctrCrypt(encKey, nonce, cipher);
    const parsed = JSON.parse(utf8Decode(plain));
    return parsed;
  }

  function isEncryptedBackupText(rawText) {
    return typeof rawText === 'string' && rawText.trim().startsWith(MAGIC_PREFIX);
  }

  return {
    MAGIC_PREFIX,
    encryptBackup,
    decryptBackup,
    isEncryptedBackupText,
  };
}));