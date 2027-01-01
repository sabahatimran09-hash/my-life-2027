// All personal data lives in this database, on this phone only.
const DB = (() => {
  const NAME = 'mylife', VERSION = 1, STORES = ['settings', 'entries'];
  let opening;
  function open() {
    return opening ||= new Promise((ok, fail) => {
      const r = indexedDB.open(NAME, VERSION);
      // Future upgrades add "if (e.oldVersion < 2) {...}" and never delete existing stores.
      r.onupgradeneeded = e => {
        if (e.oldVersion < 1) {
          r.result.createObjectStore('settings', { keyPath: 'key' });
          r.result.createObjectStore('entries', { keyPath: 'id' }).createIndex('type', 'type');
        }
      };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); location.reload(); }; ok(r.result); };
      r.onerror = () => fail(r.error);
    });
  }
  // Runs one all-or-nothing transaction.
  async function run(stores, mode, work) {
    const db = await open();
    return new Promise((ok, fail) => {
      const t = db.transaction(stores, mode);
      const request = work(t);
      t.oncomplete = () => ok(request && request.result);
      t.onabort = t.onerror = () => fail(t.error);
    });
  }
  return {
    all: store => run([store], 'readonly', t => t.objectStore(store).getAll()),
    put: (store, value) => run([store], 'readwrite', t => t.objectStore(store).put(value)),
    remove: (store, key) => run([store], 'readwrite', t => t.objectStore(store).delete(key)),
    replaceAll: data => run(STORES, 'readwrite', t => {
      for (const s of STORES) {
        const store = t.objectStore(s);
        store.clear();
        (data[s] || []).forEach(v => store.put(v));
      }
    })
  };
})();
