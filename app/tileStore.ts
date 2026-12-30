// Only public satellite JPEGs are stored. Keys identify map areas, so expose
// a clear action and bound both retention time and total entry count.
let database: Promise<IDBDatabase>;
async function db() {
  return (database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("wayframe-satellite", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("tiles").createIndex("saved", "saved");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
}
export async function cachedTile(key: string): Promise<Blob | undefined> {
  try {
    const store = (await db()).transaction("tiles").objectStore("tiles");
    return await new Promise<Blob | undefined>((resolve, reject) => {
      const r = store.get(key);
      r.onsuccess = () =>
        resolve(
          r.result?.saved > Date.now() - 7 * 86400000
            ? r.result.blob
            : undefined,
        );
      r.onerror = () => reject(r.error);
    });
  } catch {
    return undefined;
  }
}
export async function saveTile(key: string, blob: Blob) {
  try {
    (await db())
      .transaction("tiles", "readwrite")
      .objectStore("tiles")
      .put({ saved: Date.now(), blob }, key);
  } catch {
    /* Storage is optional. */
  }
}
export async function pruneTiles(clear = false) {
  const tx = (await db()).transaction("tiles", "readwrite");
  const store = tx.objectStore("tiles");
  if (clear) store.clear();
  else {
    const cursor = store.index("saved").openKeyCursor(null, "prev");
    let n = 0;
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (row) {
        if (++n > 3000 || Number(row.key) < Date.now() - 7 * 86400000)
          store.delete(row.primaryKey);
        row.continue();
      }
    };
  }
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
