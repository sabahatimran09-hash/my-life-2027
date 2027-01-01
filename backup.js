// Makes and reads backup files. Nothing is sent anywhere.
const Backup = (() => {
  const to64 = bytes => { let s = ''; for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b); return btoa(s); };
  const from64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

  async function keyFrom(pass, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  async function make(pass) {
    const body = { created: new Date().toISOString(), settings: await DB.all('settings'), entries: await DB.all('entries') };
    const file = { app: 'mylife', format: 1 };
    if (!pass) return JSON.stringify({ ...file, body });
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const secret = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(pass, salt),
      new TextEncoder().encode(JSON.stringify(body)));
    return JSON.stringify({ ...file, salt: to64(salt), iv: to64(iv), secret: to64(secret) });
  }

  async function read(text, pass) {
    let file;
    try { file = JSON.parse(text); } catch { throw new Error('This is not a My Life backup file.'); }
    if (!file || file.app !== 'mylife') throw new Error('This is not a My Life backup file.');
    if (file.format !== 1) throw new Error('This backup needs a newer version of the app.');
    let body = file.body;
    if (file.secret) {
      if (!pass) throw new Error('This backup is protected. Type its passphrase, then choose the file again.');
      try {
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: from64(file.iv) },
          await keyFrom(pass, from64(file.salt)), from64(file.secret));
        body = JSON.parse(new TextDecoder().decode(plain));
      } catch { throw new Error('Wrong passphrase, or the file is damaged.'); }
    }
    const good = (list, key) => Array.isArray(list) && list.every(x => x && typeof x[key] === 'string');
    if (!body || !good(body.settings, 'key') || !good(body.entries, 'id')) throw new Error('This backup is damaged.');
    return body;
  }

  function download(text) {
    const d = new Date(), two = n => String(n).padStart(2, '0');
    const name = `mylife-backup-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.json`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    return name;
  }
  return { make, read, download };
})();
