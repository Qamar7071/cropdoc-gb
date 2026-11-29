/* My Farm data: kept on this phone (IndexedDB) so it works without internet, and synced with the CropDoc
   server when the connection is back.

   Intuition: every change is saved on the phone at once and marked "not yet sent" (dirty). When the phone is
   online, the dirty records are sent and the server answers with anything changed elsewhere (for example on
   a second phone that uses the same recovery code). If two copies of a record differ, the one edited last
   wins. Nothing is guessed: the farmer enters or confirms every value. */

export type FarmKind = "profile" | "field" | "activity";
export type AreaUnit = "kanal" | "marla" | "acre" | "hectare";
export type ActivityType = "planting" | "irrigation" | "fertilizer" | "disease" | "photo" | "harvest" | "note";

export const FARM_CROPS = [
  "potato",
  "wheat",
  "maize",
  "apricot",
  "apple",
  "cherry",
  "tomato",
  "walnut",
  "mulberry",
  "barley",
  "vegetables",
  "other",
] as const;
export type FarmCrop = (typeof FARM_CROPS)[number];
export const AREA_UNITS: AreaUnit[] = ["kanal", "marla", "acre", "hectare"];
export const ACTIVITY_TYPES: ActivityType[] = ["planting", "irrigation", "fertilizer", "disease", "photo", "harvest", "note"];

export interface Profile {
  farmerName: string;
  village: string;
  district: string;
}

export interface FieldData {
  name: string;
  crop: FarmCrop;
  area: number | null;
  unit: AreaUnit;
  plantedOn: string | null; // YYYY-MM-DD
  notes: string;
}

export interface ActivityData {
  fieldId: string;
  type: ActivityType;
  date: string; // YYYY-MM-DD
  details: string;
  amount: string; // the farmer's own words, e.g. "2 hours" or "1 bag": never a recommendation
  scanId: string | null;
  photoId: string | null; // "local:<id>" until uploaded, then the server id
}

export interface FarmRecord<T = unknown> {
  id: string;
  kind: FarmKind;
  data: T;
  updated_at: string; // ISO time of the last edit
  deleted: boolean;
  dirty: boolean; // changed on this phone, not yet sent
}

export type SyncState = "synced" | "pending" | "offline" | "local-only" | "error" | "syncing";

const DB_NAME = "cropdoc-farm";
type StoreName = "records" | "meta" | "photos";

// ------------------------------------------------------------------------------------------------ IndexedDB
let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("records")) db.createObjectStore("records", { keyPath: "id" });
        if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
        if (!db.objectStoreNames.contains("photos")) db.createObjectStore("photos");
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return dbPromise;
}

async function tx<T>(store: StoreName, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = run(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export const allRecords = () => tx<FarmRecord[]>("records", "readonly", (s) => s.getAll() as IDBRequest<FarmRecord[]>);
const saveRecord = (record: FarmRecord) => tx("records", "readwrite", (s) => s.put(record));
const getMeta = <T>(key: string) => tx<T | undefined>("meta", "readonly", (s) => s.get(key) as IDBRequest<T | undefined>);
const setMeta = (key: string, value: unknown) => tx("meta", "readwrite", (s) => s.put(value, key));
export const getPhoto = (id: string) => tx<Blob | undefined>("photos", "readonly", (s) => s.get(id) as IDBRequest<Blob | undefined>);
const putPhoto = (id: string, blob: Blob) => tx("photos", "readwrite", (s) => s.put(blob, id));

// ------------------------------------------------------------------------------------------------ helpers
export function newId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return `${prefix}-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** A long random secret: the farm's identity on the server (only its fingerprint is stored there). */
export function makeFarmKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const isFarmKey = (text: string) => /^[A-Za-z0-9_-]{32,128}$/.test(text.trim());

export async function farmKey(): Promise<string> {
  const existing = await getMeta<string>("farmKey");
  if (existing) return existing;
  const key = makeFarmKey();
  await setMeta("farmKey", key);
  return key;
}

/** Use another phone's recovery code: this phone then syncs the same farm. */
export async function restoreFarmKey(code: string): Promise<void> {
  if (!isFarmKey(code)) throw new Error("invalid code");
  await setMeta("farmKey", code.trim());
  await setMeta("lastSync", null); // fetch everything for that farm
}

export const today = () => new Date().toISOString().slice(0, 10);

export async function putRecord<T>(kind: FarmKind, data: T, id?: string): Promise<FarmRecord<T>> {
  const record: FarmRecord<T> = { id: id ?? newId(kind), kind, data, updated_at: new Date().toISOString(), deleted: false, dirty: true };
  await saveRecord(record);
  return record;
}

export async function deleteRecord(record: FarmRecord): Promise<void> {
  await saveRecord({ ...record, deleted: true, dirty: true, updated_at: new Date().toISOString() });
}

/** Keep a crop photo on the phone (made smaller first); it is uploaded at the next sync. */
export async function addLocalPhoto(blob: Blob): Promise<string> {
  const id = newId("photo");
  await putPhoto(id, blob);
  return `local:${id}`;
}

/** Newest edit wins; a record changed on this phone and not yet sent is never overwritten by an older copy. */
export function mergeRecords(local: FarmRecord[], incoming: Omit<FarmRecord, "dirty">[]): FarmRecord[] {
  const byId = new Map(local.map((r) => [r.id, r]));
  const changed: FarmRecord[] = [];
  for (const remote of incoming) {
    const mine = byId.get(remote.id);
    if (!mine || Date.parse(remote.updated_at) > Date.parse(mine.updated_at)) {
      const next = { ...remote, dirty: false };
      byId.set(remote.id, next);
      changed.push(next);
    }
  }
  return changed;
}

// ------------------------------------------------------------------------------------------------ sync
async function uploadLocalPhotos(key: string, records: FarmRecord[]): Promise<void> {
  for (const record of records) {
    const data = record.data as Partial<ActivityData>;
    if (record.kind !== "activity" || !data.photoId?.startsWith("local:")) continue;
    const blob = await getPhoto(data.photoId.slice(6));
    if (!blob) continue;
    const form = new FormData();
    form.append("image", new File([blob], "crop.jpg", { type: blob.type || "image/jpeg" }));
    const response = await fetch("/api/farm/photos", { method: "POST", body: form, headers: { "X-Farm-Key": key } });
    if (!response.ok) throw new Error(`photo ${response.status}`);
    const { id } = (await response.json()) as { id: string };
    await putPhoto(id, blob); // keep the picture for offline viewing under its server id
    await saveRecord({ ...record, data: { ...data, photoId: id }, updated_at: new Date().toISOString(), dirty: true });
  }
}

let inFlight: Promise<SyncState> | null = null;

/** Send changed records, receive changes from the server. Never throws: returns the resulting state. */
export function syncNow(): Promise<SyncState> {
  // several screens may ask at once: share one sync instead of sending the same records twice
  inFlight ??= runSync().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function runSync(): Promise<SyncState> {
  if (!navigator.onLine) return "offline";
  try {
    const key = await farmKey();
    await uploadLocalPhotos(key, (await allRecords()).filter((r) => r.dirty));
    const local = await allRecords();
    const outgoing = local.filter((r) => r.dirty);
    const since = (await getMeta<string | null>("lastSync")) ?? null;
    const response = await fetch("/api/farm/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Farm-Key": key },
      body: JSON.stringify({ since, records: outgoing.map(({ dirty: _dirty, ...rest }) => rest) }),
    });
    if (response.status === 409) return "local-only"; // the server keeps data only temporarily
    if (!response.ok) return "error";
    const body = (await response.json()) as { records: Omit<FarmRecord, "dirty">[]; server_time: string };
    // what we sent is on the server now, unless it was edited again meanwhile
    const current = new Map((await allRecords()).map((r) => [r.id, r]));
    for (const sent of outgoing) {
      const now = current.get(sent.id);
      if (now && now.updated_at === sent.updated_at) await saveRecord({ ...now, dirty: false });
    }
    for (const record of mergeRecords([...current.values()], body.records)) await saveRecord(record);
    await setMeta("lastSync", body.server_time);
    return (await allRecords()).some((r) => r.dirty) ? "pending" : "synced";
  } catch {
    return navigator.onLine ? "error" : "offline";
  }
}

/** Read a farm photo for display: from the phone if kept, otherwise from the server (then kept). */
export async function photoUrl(photoId: string): Promise<string | null> {
  const localId = photoId.startsWith("local:") ? photoId.slice(6) : photoId;
  const kept = await getPhoto(localId);
  if (kept) return URL.createObjectURL(kept);
  try {
    const response = await fetch(`/api/farm/photos/${encodeURIComponent(photoId)}`, { headers: { "X-Farm-Key": await farmKey() } });
    if (!response.ok) return null;
    const blob = await response.blob();
    await putPhoto(photoId, blob);
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
