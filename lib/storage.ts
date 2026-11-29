// lib/storage.ts
const DB_NAME = "KindergartenAppDB_Unlimited";
const STORE_NAME = "app_data";
const MEDIA_STORE = "media_blobs";
const DB_VERSION = 1;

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

    if (data !== undefined) return data;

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

export async function saveMediaBlob(file: File | Blob): Promise<string> {
  let fileToSave: File | Blob = file;

  if (file.type.startsWith("image/")) {
    try {
      fileToSave = await new Promise<Blob>((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement("canvas");
            const maxDim = 1280;
            let w = img.width;
            let h = img.height;
            if (w > maxDim || h > maxDim) {
              if (w > h) {
                h = Math.round((h * maxDim) / w);
                w = maxDim;
              } else {
                w = Math.round((w * maxDim) / h);
                h = maxDim;
              }
            }
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d");
            ctx?.drawImage(img, 0, 0, w, h);
            canvas.toBlob(
              (blob) => resolve(blob || file),
              "image/jpeg",
              0.8
            );
          };
          img.onerror = () => resolve(file);
          img.src = e.target?.result as string;
        };
        reader.onerror = () => resolve(file);
        reader.readAsDataURL(file);
      });
    } catch (e) {
      fileToSave = file;
    }
  }

  const db = await openDB();
  const mediaId = `media_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE, "readwrite");
    const store = tx.objectStore(MEDIA_STORE);
    const request = store.put(fileToSave, mediaId);
    request.onsuccess = () => resolve(`idb://${mediaId}`);
    request.onerror = () => reject(request.error);
  });
}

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
    if (blob) return URL.createObjectURL(blob);
  } catch (e) {
    console.error("Медиа уншихад алдаа гарлаа:", e);
  }
  return "";
}

// =========================================================================
// БҮХ ӨГӨГДЛИЙГ ЗУРАГ, БИЧЛЭГТЭЙ НЬ ХАМТ НӨӨЦЛӨХ (BACKUP) БА СЭРГЭЭХ (RESTORE)
// =========================================================================

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function base64ToBlob(base64: string): Promise<Blob> {
  const res = await fetch(base64);
  return await res.blob();
}

// 1. Бүх өгөгдөл + медиа файлуудыг нэг объект болгон бэлтгэх
export async function exportFullBackup(): Promise<string> {
  const db = await openDB();

  const children = await getStorageData<any[]>("app_children", []);
  const observations = await getStorageData<any[]>("app_observations", []);
  const interviews = await getStorageData<any[]>("app_interviews", []);

  // IndexedDB доторх бүх зураг, бичлэгийн Blob-уудыг унших
  const mediaBlobs: Record<string, string> = {};
  const keys: IDBValidKey[] = await new Promise((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE, "readonly");
    const req = tx.objectStore(MEDIA_STORE).getAllKeys();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });

  for (const key of keys) {
    const k = String(key);
    const blob: Blob | undefined = await new Promise((resolve) => {
      const tx = db.transaction(MEDIA_STORE, "readonly");
      const req = tx.objectStore(MEDIA_STORE).get(k);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(undefined);
    });
    if (blob) {
      mediaBlobs[k] = await blobToBase64(blob);
    }
  }

  const backupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    app_children: children,
    app_observations: observations,
    app_interviews: interviews,
    media_blobs: mediaBlobs,
  };

  return JSON.stringify(backupPayload);
}

// 2. .json нөөц файлаас бүх өгөгдөл + зураг, бичлэгийг буцааж сэргээх
export async function importFullBackup(jsonText: string): Promise<{
  obsCount: number;
  intCount: number;
  childCount: number;
}> {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Буруу бүтэцтэй нөөц файл байна.");
  }

  const db = await openDB();

  // Медиа файлуудыг эхлээд IndexedDB рүү сэргээх
  if (parsed.media_blobs && typeof parsed.media_blobs === "object") {
    for (const [mediaId, base64Str] of Object.entries(parsed.media_blobs)) {
      if (typeof base64Str === "string" && base64Str.startsWith("data:")) {
        const blob = await base64ToBlob(base64Str);
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(MEDIA_STORE, "readwrite");
          const req = tx.objectStore(MEDIA_STORE).put(blob, mediaId);
          req.onsuccess = () => resolve();
          req.onerror = () => reject(req.error);
        });
      }
    }
  }

  // Суралцагчид, ажиглалт, ярилцлагын өгөгдлийг одоо байгаатай давхцуулахгүй нэгтгэх
  const existingChildren = await getStorageData<any[]>("app_children", []);
  const incomingChildren = Array.isArray(parsed.app_children) ? parsed.app_children : [];
  const childMap = new Map<string, any>();
  [...existingChildren, ...incomingChildren].forEach((c, idx) => {
    const key = c.id ? String(c.id) : `${c.name}_${c.group}_${idx}`;
    childMap.set(key, c);
  });
  const mergedChildren = Array.from(childMap.values());
  if (mergedChildren.length > 0) {
    await saveStorageData("app_children", mergedChildren);
  }

  const existingObs = await getStorageData<any[]>("app_observations", []);
  const incomingObs = Array.isArray(parsed.app_observations) ? parsed.app_observations : [];
  const obsMap = new Map<string, any>();
  [...existingObs, ...incomingObs].forEach((o, idx) => {
    const key = o.id ? String(o.id) : `${o.child}_${o.date}_${o.note}_${idx}`;
    obsMap.set(key, o);
  });
  const mergedObs = Array.from(obsMap.values());
  await saveStorageData("app_observations", mergedObs);

  const existingInt = await getStorageData<any[]>("app_interviews", []);
  const incomingInt = Array.isArray(parsed.app_interviews) ? parsed.app_interviews : [];
  const intMap = new Map<string, any>();
  [...existingInt, ...incomingInt].forEach((i, idx) => {
    const key = i.id ? String(i.id) : `${i.child}_${i.date}_${i.note}_${idx}`;
    intMap.set(key, i);
  });
  const mergedInt = Array.from(intMap.values());
  await saveStorageData("app_interviews", mergedInt);

  return {
    obsCount: mergedObs.length,
    intCount: mergedInt.length,
    childCount: mergedChildren.length,
  };
}