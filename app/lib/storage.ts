// lib/storage.ts
const DB_NAME = "KindergartenAppDB_V2";
const STORE_NAME = "app_data";
const MEDIA_STORE = "media_blobs";
const DB_VERSION = 2;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      if (!db.objectStoreNames.contains(MEDIA_STORE)) {
        db.createObjectStore(MEDIA_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// 1. Ерөнхий өгөгдөл хадгалах (IndexedDB)
export async function saveStorageData(key: string, value: any): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const request = store.put(value, key);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

// 2. Ерөнхий өгөгдөл унших (Хуучин санамжаас автоматаар татна)
export async function getStorageData<T>(key: string, defaultValue: T): Promise<T> {
  try {
    const db = await openDB();
    const data: T | undefined = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const request = store.get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    if (data !== undefined) {
      return data;
    }

    const localData = localStorage.getItem(key);
    if (localData) {
      const parsed = JSON.parse(localData);
      await saveStorageData(key, parsed);
      try {
        localStorage.removeItem(key);
      } catch (e) {}
      return parsed;
    }
  } catch (e) {
    console.error("Санамж уншихад алдаа гарлаа:", e);
  }
  return defaultValue;
}

// 3. Зураг, бичлэг, PDF-ийг бодит Blob хэлбэрээр хязгааргүй хадгалах
export async function saveMediaBlob(file: File | Blob): Promise<string> {
  const db = await openDB();
  const mediaId = `media_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE, "readwrite");
    const store = tx.objectStore(MEDIA_STORE);
    const request = store.put(file, mediaId);
    request.onsuccess = () => resolve(`idb://${mediaId}`);
    request.onerror = () => reject(request.error);
  });
}

// 4. Хадгалсан Blob файлыг дэлгэц дээр харуулах URL болгох
export async function resolveMediaUrl(url: string): Promise<string> {
  if (!url || !url.startsWith("idb://")) return url;
  const mediaId = url.replace("idb://", "");
  try {
    const db = await openDB();
    const blob: Blob | undefined = await new Promise((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, "readonly");
      const store = tx.objectStore(MEDIA_STORE);
      const request = store.get(mediaId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (blob) {
      return URL.createObjectURL(blob);
    }
  } catch (e) {
    console.error("Медиа уншихад алдаа гарлаа:", e);
  }
  return "";
}