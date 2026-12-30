/**
 * Offline IndexedDB library & reading-position store for the Zero-Chrome PDF Reader.
 *
 * Stores recently opened PDF blobs + reading state (`lastPage`, `zoom`, `theme`,
 * `viewMode`, `rotation`, `bookmarks`) locally on the user's device so reopening a
 * textbook or opening a PDF via PWA File Handling API picks up on the exact page.
 */

export type ReadingTheme = 'original' | 'night' | 'sepia' | 'contrast';
export type ReaderViewMode = 'continuous' | 'single';

export interface StoredPdfRecord {
  id: string;
  name: string;
  size: number;
  pageCount: number;
  lastPage: number;
  zoom: number;
  theme: ReadingTheme;
  viewMode: ReaderViewMode;
  rotation: number;
  bookmarks: number[];
  openedAt: number;
  blob: Blob;
}

export type StoredPdfSummary = Omit<StoredPdfRecord, 'blob'>;

const DB_NAME = 'ar-pdf-reader-db';
const DB_VERSION = 1;
const STORE_NAME = 'pdfs';
const MAX_STORED_PDFS = 12;
const MAX_PERSIST_BYTES = 50 * 1024 * 1024; // 50MB per PDF cap to protect mobile storage

export function clampPageNumber(page: number, totalPages: number): number {
  if (!Number.isFinite(page) || totalPages <= 0) return 1;
  return Math.min(Math.max(1, Math.round(page)), totalPages);
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(Math.max(0.5, Math.round(zoom * 100) / 100), 3.5);
}

export function getReadingThemeFilter(theme: ReadingTheme): string {
  switch (theme) {
    case 'night':
      return 'invert(0.92) hue-rotate(180deg) contrast(0.95)';
    case 'sepia':
      return 'sepia(0.32) brightness(0.96) contrast(0.96)';
    case 'contrast':
      return 'contrast(1.22)';
    case 'original':
    default:
      return 'none';
  }
}

export function getReadingBackdropClass(theme: ReadingTheme): string {
  switch (theme) {
    case 'night':
      return 'bg-[#0b0e14]';
    case 'sepia':
      return 'bg-[#1c1812]';
    case 'contrast':
      return 'bg-black';
    case 'original':
    default:
      return 'bg-[#14171f]';
  }
}

function openPdfDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('openedAt', 'openedAt', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function makePdfRecordId(name: string, size: number): string {
  return `${name.toLowerCase()}::${size}`;
}

export async function listRecentPdfs(): Promise<StoredPdfSummary[]> {
  const db = await openPdfDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const records = (req.result as StoredPdfRecord[]) ?? [];
        const summaries: StoredPdfSummary[] = records
          .map(({ blob: _blob, ...rest }) => rest)
          .sort((a, b) => b.openedAt - a.openedAt);
        resolve(summaries);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function getStoredPdf(id: string): Promise<StoredPdfRecord | null> {
  const db = await openPdfDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as StoredPdfRecord | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePdfToLibrary(
  file: File | Blob,
  name: string,
  pageCount: number,
  initialState?: Partial<Pick<StoredPdfRecord, 'lastPage' | 'zoom' | 'theme' | 'viewMode' | 'rotation' | 'bookmarks'>>
): Promise<StoredPdfSummary | null> {
  const id = makePdfRecordId(name, file.size);
  const existing = await getStoredPdf(id);

  const summary: StoredPdfSummary = {
    id,
    name,
    size: file.size,
    pageCount,
    lastPage: initialState?.lastPage ?? existing?.lastPage ?? 1,
    zoom: initialState?.zoom ?? existing?.zoom ?? 1,
    theme: initialState?.theme ?? existing?.theme ?? 'original',
    viewMode: initialState?.viewMode ?? existing?.viewMode ?? 'continuous',
    rotation: initialState?.rotation ?? existing?.rotation ?? 0,
    bookmarks: initialState?.bookmarks ?? existing?.bookmarks ?? [],
    openedAt: Date.now(),
  };

  if (file.size > MAX_PERSIST_BYTES) {
    return summary;
  }

  const db = await openPdfDb();
  if (!db) return summary;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredPdfRecord = { ...summary, blob: file };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve(); // quota-exceeded aborts without oncomplete
    } catch {
      resolve();
    }
  });

  // Evict oldest PDFs beyond MAX_STORED_PDFS so storage stays lean on mobile.
  const all = await listRecentPdfs();
  if (all.length > MAX_STORED_PDFS) {
    const toDelete = all.slice(MAX_STORED_PDFS);
    await Promise.all(toDelete.map((item) => deleteStoredPdf(item.id)));
  }

  return summary;
}

export async function updatePdfReadingState(
  id: string,
  patch: Partial<Pick<StoredPdfRecord, 'lastPage' | 'zoom' | 'theme' | 'viewMode' | 'rotation' | 'bookmarks' | 'pageCount'>>
): Promise<void> {
  const existing = await getStoredPdf(id);
  if (!existing) return;
  const db = await openPdfDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        ...existing,
        ...patch,
        openedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve(); // quota-exceeded aborts without oncomplete
    } catch {
      resolve();
    }
  });
}

export async function deleteStoredPdf(id: string): Promise<void> {
  const db = await openPdfDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve(); // quota-exceeded aborts without oncomplete
    } catch {
      resolve();
    }
  });
}

/**
 * Pending file handoff bus between global PWA `window.launchQueue` and `PdfReaderPage`.
 */
let pendingLaunchedFile: File | null = null;
const launchListeners = new Set<(file: File) => void>();

export function setPendingLaunchedPdf(file: File): void {
  pendingLaunchedFile = file;
  launchListeners.forEach((fn) => fn(file));
}

export function consumePendingLaunchedPdf(): File | null {
  const file = pendingLaunchedFile;
  pendingLaunchedFile = null;
  return file;
}

export function hasPendingLaunchedPdf(): boolean {
  return pendingLaunchedFile !== null;
}

export function subscribeLaunchedPdf(listener: (file: File) => void): () => void {
  launchListeners.add(listener);
  return () => {
    launchListeners.delete(listener);
  };
}
