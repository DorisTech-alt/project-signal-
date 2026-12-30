// Small, user-scoped IndexedDB cache for offline-first reads and delta sync.
// Every operation is best-effort: browsers with disabled storage simply fall
// back to network reads instead of failing the surrounding screen.

export type CacheScope =
  | 'threads'
  | 'messages'
  | 'communities'
  | 'memberships'
  | 'occupation'
  | 'blocked'
  | 'group-posts'
  | 'sync'
  | 'search'
  | 'search-recent';

export type SyncMeta = {
  last_synced_at?: string | null;
  last_message_id?: string | null;
  last_message_at?: string | null;
  last_post_id?: string | null;
  last_post_at?: string | null;
  blocked_peer_ids?: string[];
};

export type CachedItem<T> = { itemId: string; value: T; updatedAt: number };
type CacheRecord<T = unknown> = {
  key: string;
  userId: string;
  scope: CacheScope;
  itemId: string;
  value: T;
  updatedAt: number;
  expiresAt: number | null;
};

const DB_NAME = 'project-signal-offline';
const STORE = 'cache';
const DB_VERSION = 1;

export const MESSAGE_CACHE_LIMIT = 250;
export const GROUP_POST_CACHE_LIMIT = 100;
export const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise(resolve => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'key' });
          store.createIndex('userScope', ['userId', 'scope'], { unique: false });
          store.createIndex('user', 'userId', { unique: false });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { try { db.close(); } catch { /* Already closed. */ } dbPromise = null; };
        resolve(db);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function recordKey(userId: string, scope: CacheScope, itemId: string) {
  return `${userId}:${scope}:${encodeURIComponent(itemId)}`;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function isExpired(record: CacheRecord) {
  return typeof record.expiresAt === 'number' && record.expiresAt > 0 && record.expiresAt <= Date.now();
}

export async function cacheGet<T>(userId: string | null | undefined, scope: CacheScope, itemId: string): Promise<T | null> {
  if (!userId) return null;
  try {
    const db = await openDb();
    if (!db) return null;
    const tx = db.transaction(STORE, 'readonly');
    const record = await requestResult(tx.objectStore(STORE).get(recordKey(userId, scope, itemId))) as CacheRecord<T> | undefined;
    if (!record) return null;
    if (isExpired(record)) {
      void cacheDelete(userId, scope, itemId);
      return null;
    }
    return record.value;
  } catch {
    return null;
  }
}

export async function cacheSet<T>(
  userId: string | null | undefined,
  scope: CacheScope,
  itemId: string,
  value: T,
  ttlMs?: number,
): Promise<void> {
  if (!userId) return;
  try {
    const db = await openDb();
    if (!db) return;
    const now = Date.now();
    const record: CacheRecord<T> = {
      key: recordKey(userId, scope, itemId),
      userId,
      scope,
      itemId,
      value,
      updatedAt: now,
      expiresAt: typeof ttlMs === 'number' && ttlMs > 0 ? now + ttlMs : null,
    };
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record);
    await transactionDone(tx);
  } catch {
    /* Cache writes must never break a screen. */
  }
}

export async function cacheDelete(userId: string | null | undefined, scope: CacheScope, itemId: string): Promise<void> {
  if (!userId) return;
  try {
    const db = await openDb();
    if (!db) return;
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(recordKey(userId, scope, itemId));
    await transactionDone(tx);
  } catch {
    /* Cache cleanup is best-effort. */
  }
}

export async function cacheList<T>(userId: string | null | undefined, scope: CacheScope): Promise<CachedItem<T>[]> {
  if (!userId) return [];
  try {
    const db = await openDb();
    if (!db) return [];
    const tx = db.transaction(STORE, 'readonly');
    const records = await requestResult(tx.objectStore(STORE).index('userScope').getAll(IDBKeyRange.only([userId, scope]))) as CacheRecord<T>[];
    const live = records.filter(record => !isExpired(record));
    for (const expired of records.filter(isExpired)) void cacheDelete(userId, scope, expired.itemId);
    return live
      .map(record => ({ itemId: record.itemId, value: record.value, updatedAt: record.updatedAt }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function cacheDeleteScope(userId: string | null | undefined, scope: CacheScope): Promise<void> {
  if (!userId) return;
  try {
    const db = await openDb();
    if (!db) return;
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const index = store.index('userScope');
    const cursorRequest = index.openKeyCursor(IDBKeyRange.only([userId, scope]));
    await new Promise<void>((resolve, reject) => {
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) { resolve(); return; }
        store.delete(cursor.primaryKey);
        cursor.continue();
      };
      cursorRequest.onerror = () => reject(cursorRequest.error);
    });
    await transactionDone(tx);
  } catch {
    /* Cache cleanup is best-effort. */
  }
}

export async function clearUserCache(userId: string | null | undefined): Promise<void> {
  if (!userId) return;
  try {
    const db = await openDb();
    if (!db) return;
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const index = store.index('user');
    const cursorRequest = index.openKeyCursor(IDBKeyRange.only(userId));
    await new Promise<void>((resolve, reject) => {
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) { resolve(); return; }
        store.delete(cursor.primaryKey);
        cursor.continue();
      };
      cursorRequest.onerror = () => reject(cursorRequest.error);
    });
    await transactionDone(tx);
  } catch {
    /* Cache cleanup is best-effort. */
  }
}

export async function clearAllOfflineCache(): Promise<void> {
  try {
    const db = await openDb();
    if (!db) return;
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).clear();
    await transactionDone(tx);
  } catch {
    /* Cache cleanup is best-effort. */
  }
}

export async function getSyncMeta(userId: string | null | undefined, itemId: string): Promise<SyncMeta | null> {
  return cacheGet<SyncMeta>(userId, 'sync', itemId);
}

export async function patchSyncMeta(userId: string | null | undefined, itemId: string, patch: Partial<SyncMeta>): Promise<void> {
  if (!userId) return;
  const current = await getSyncMeta(userId, itemId);
  const defined = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
  await cacheSet(userId, 'sync', itemId, { ...(current ?? {}), ...defined });
}

function timeValue(value?: string | null) {
  const parsed = Date.parse(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

function compareNewestFirst(a: { id: string; created_at?: string | null }, b: { id: string; created_at?: string | null }) {
  const timeDiff = timeValue(b.created_at) - timeValue(a.created_at);
  if (timeDiff !== 0) return timeDiff;
  return b.id.localeCompare(a.id);
}

/** Merge newest-first records by id (incoming wins), sort newest-first and cap. */
export function mergeNewestFirst<T extends { id: string; created_at?: string | null }>(existing: T[], incoming: T[], cap?: number): T[] {
  const byId = new Map<string, T>();
  for (const item of existing) if (item?.id) byId.set(item.id, item);
  for (const item of incoming) if (item?.id) byId.set(item.id, item);
  const merged = Array.from(byId.values()).sort(compareNewestFirst);
  return typeof cap === 'number' ? merged.slice(0, Math.max(0, cap)) : merged;
}

export function mergeThreads<T extends { id: string; updated_at?: string; last_message_at?: string | null }>(existing: T[], incoming: T[]): T[] {
  const byId = new Map<string, T>();
  for (const thread of existing) if (thread?.id) byId.set(thread.id, thread);
  for (const thread of incoming) if (thread?.id) byId.set(thread.id, thread);
  const activity = (thread: T) => Math.max(timeValue(thread.last_message_at), timeValue(thread.updated_at));
  return Array.from(byId.values()).sort((a, b) => {
    const diff = activity(b) - activity(a);
    return diff !== 0 ? diff : b.id.localeCompare(a.id);
  });
}
