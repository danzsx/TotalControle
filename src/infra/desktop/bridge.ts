export interface DesktopBridge {
  isDesktop: boolean;
  loadDbBytes: () => Promise<{
    ok: boolean;
    source?: 'main' | 'backup' | 'none';
    bytes?: Uint8Array | number[] | null;
    error?: string;
  }>;
  saveDbBytes: (bytesArray: Uint8Array | number[]) => Promise<{ ok: boolean; error?: string }>;
  createDbSnapshot?: (label?: string) => Promise<{
    ok: boolean;
    snapshotPath?: string | null;
    error?: string;
  }>;
  quarantineDb: () => Promise<{
    ok: boolean;
    quarantinedPath?: string | null;
    backupBytes?: Uint8Array | number[] | null;
    error?: string;
  }>;
  getDbLocation: () => Promise<{
    dir: string;
    dbPath: string;
    backupPath: string;
    exists: boolean;
    sizeBytes: number;
  }>;
  revealDataFolder: () => Promise<boolean>;
  exportTextFile: (payload: {
    defaultName: string;
    content: string;
    filters?: Array<{ name: string; extensions: string[] }>;
  }) => Promise<{ canceled: boolean; filePath?: string; error?: string }>;
  exportSqliteFile: (payload: {
    defaultName: string;
    bytesArray: Uint8Array | number[];
  }) => Promise<{ canceled: boolean; filePath?: string; error?: string }>;
  exportPdfFromHtml?: (payload: {
    defaultName: string;
    html: string;
  }) => Promise<{ canceled: boolean; filePath?: string; error?: string }>;
}

declare global {
  interface Window {
    totalControleDesktop?: DesktopBridge;
  }
}

const IDB_NAME = 'totalcontrole_sqlite_store';
const IDB_STORE = 'db_files';
const IDB_KEY = 'main_sqlite';
const IDB_BACKUP_KEY = 'backup_sqlite';

let idbConnectionPromise: Promise<IDBDatabase> | null = null;

function openIdb(): Promise<IDBDatabase> {
  if (!idbConnectionPromise) {
    idbConnectionPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          idbConnectionPromise = null;
        };
        db.onclose = () => {
          idbConnectionPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        idbConnectionPromise = null;
        reject(req.error);
      };
    });
  }
  return idbConnectionPromise;
}

async function idbGetKey(key: string): Promise<Uint8Array | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => {
      const res = req.result;
      if (res instanceof Uint8Array) resolve(res);
      else if (res instanceof ArrayBuffer) resolve(new Uint8Array(res));
      else resolve(null);
    };
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(): Promise<Uint8Array | null> {
  const main = await idbGetKey(IDB_KEY);
  if (main) return main;
  return idbGetKey(IDB_BACKUP_KEY);
}

async function idbSetKey(key: string, bytes: Uint8Array): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const req = tx.objectStore(IDB_STORE).put(bytes, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(bytes: Uint8Array): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const previous = await idbGetKey(IDB_KEY).catch(() => null);
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    if (previous) {
      store.put(previous, IDB_BACKUP_KEY);
    }
    store.put(bytes, IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function toUint8Array(raw: Uint8Array | number[] | null | undefined): Uint8Array | null {
  if (!raw) return null;
  return raw instanceof Uint8Array ? raw : new Uint8Array(raw);
}

function triggerBrowserDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportReportTxtFile(
  defaultName: string,
  content: string,
): Promise<{ saved: boolean; filePath?: string }> {
  const desktop =
    typeof window !== 'undefined' ? window.totalControleDesktop : undefined;
  if (desktop?.isDesktop) {
    const res = await desktop.exportTextFile({
      defaultName,
      content,
      filters: [
        { name: 'Arquivo de Texto', extensions: ['txt'] },
        { name: 'Todos os arquivos', extensions: ['*'] },
      ],
    });
    if (res.error) throw new Error(res.error);
    return { saved: !res.canceled, filePath: res.filePath };
  }
  triggerBrowserDownload(
    defaultName,
    new Blob([content], { type: 'text/plain;charset=utf-8' }),
  );
  return { saved: true };
}

export async function exportReportPdfFile(
  defaultName: string,
  html: string,
): Promise<{ saved: boolean; method: 'desktop-pdf' | 'browser-print'; filePath?: string }> {
  const desktop =
    typeof window !== 'undefined' ? window.totalControleDesktop : undefined;
  if (desktop?.isDesktop && desktop.exportPdfFromHtml) {
    const res = await desktop.exportPdfFromHtml({ defaultName, html });
    if (res.error) throw new Error(res.error);
    return { saved: !res.canceled, method: 'desktop-pdf', filePath: res.filePath };
  }

  // Fallback para ambiente web: iframe oculto com diálogo nativo "Salvar como PDF"
  return new Promise((resolve, reject) => {
    try {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.setAttribute('aria-hidden', 'true');
      document.body.appendChild(iframe);

      const cleanup = () => {
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 1000);
      };

      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          cleanup();
          resolve({ saved: true, method: 'browser-print' });
        } catch (err) {
          cleanup();
          reject(err);
        }
      };

      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) {
        cleanup();
        reject(new Error('Não foi possível preparar a janela de impressão.'));
        return;
      }
      doc.open();
      doc.write(html);
      doc.close();
    } catch (err) {
      reject(err);
    }
  });
}

export interface StorageBackend {
  isDesktop: boolean;
  loadBytes(): Promise<Uint8Array | null>;
  saveBytes(bytes: Uint8Array): Promise<void>;
  createPreRestoreSnapshot?(
    currentBytes?: Uint8Array | null,
    label?: string,
  ): Promise<string | null>;
  quarantineCorrupt?(corruptBytes?: Uint8Array | null): Promise<{
    quarantinedPath?: string | null;
    backupBytes: Uint8Array | null;
  }>;
  getLocationLabel(): Promise<string>;
  revealFolder(): Promise<void>;
  exportText(defaultName: string, content: string): Promise<boolean>;
  exportBinary(defaultName: string, bytes: Uint8Array): Promise<boolean>;
}

export function createStorageBackend(): StorageBackend {
  const desktop =
    typeof window !== 'undefined' ? window.totalControleDesktop : undefined;

  if (desktop?.isDesktop) {
    return {
      isDesktop: true,
      async loadBytes() {
        const res = await desktop.loadDbBytes();
        if (res.ok && res.bytes) {
          return toUint8Array(res.bytes);
        }
        return null;
      },
      async saveBytes(bytes) {
        const res = await desktop.saveDbBytes(bytes);
        if (!res.ok) {
          throw new Error(res.error || 'Falha ao salvar banco SQLite em disco.');
        }
      },
      async createPreRestoreSnapshot(_currentBytes, label = 'pre-restore') {
        if (!desktop.createDbSnapshot) return null;
        const res = await desktop.createDbSnapshot(label);
        return res.ok ? (res.snapshotPath ?? null) : null;
      },
      async quarantineCorrupt() {
        const res = await desktop.quarantineDb();
        return {
          quarantinedPath: res.quarantinedPath ?? null,
          backupBytes: toUint8Array(res.backupBytes),
        };
      },
      async getLocationLabel() {
        const loc = await desktop.getDbLocation();
        return loc.dbPath;
      },
      async revealFolder() {
        await desktop.revealDataFolder();
      },
      async exportText(defaultName, content) {
        const res = await desktop.exportTextFile({ defaultName, content });
        if (res.error) throw new Error(res.error);
        return !res.canceled;
      },
      async exportBinary(defaultName, bytes) {
        const res = await desktop.exportSqliteFile({
          defaultName,
          bytesArray: bytes,
        });
        if (res.error) throw new Error(res.error);
        return !res.canceled;
      },
    };
  }

  return {
    isDesktop: false,
    async loadBytes() {
      return idbGet();
    },
    async saveBytes(bytes) {
      await idbSet(bytes);
    },
    async createPreRestoreSnapshot(currentBytes, label = 'pre-restore') {
      if (!currentBytes) return null;
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const key = `${label}_sqlite_${stamp}`;
      await idbSetKey(key, currentBytes);
      return `IndexedDB:${key}`;
    },
    async quarantineCorrupt(corruptBytes) {
      const backupBytes = await idbGetKey(IDB_BACKUP_KEY).catch(() => null);
      if (corruptBytes) {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const key = `corrupt_sqlite_${stamp}`;
        await idbSetKey(key, corruptBytes);
        return { quarantinedPath: `IndexedDB:${key}`, backupBytes };
      }
      return { quarantinedPath: null, backupBytes };
    },
    async getLocationLabel() {
      return 'IndexedDB local (navegador)';
    },
    async revealFolder() {
      // Sem pasta nativa no navegador
    },
    async exportText(defaultName, content) {
      triggerBrowserDownload(
        defaultName,
        new Blob([content], { type: 'text/plain;charset=utf-8' }),
      );
      return true;
    },
    async exportBinary(defaultName, bytes) {
      triggerBrowserDownload(
        defaultName,
        new Blob([bytes.buffer as ArrayBuffer], { type: 'application/x-sqlite3' }),
      );
      return true;
    },
  };
}

export class MemoryStorageBackend implements StorageBackend {
  isDesktop = false;
  private bytes: Uint8Array | null = null;
  public quarantinedCount = 0;
  public snapshots: Array<{ label: string; bytes: Uint8Array }> = [];

  async loadBytes(): Promise<Uint8Array | null> {
    return this.bytes ? new Uint8Array(this.bytes) : null;
  }

  async saveBytes(bytes: Uint8Array): Promise<void> {
    this.bytes = new Uint8Array(bytes);
  }

  async createPreRestoreSnapshot(
    currentBytes?: Uint8Array | null,
    label = 'pre-restore',
  ): Promise<string | null> {
    const src = currentBytes ?? this.bytes;
    if (!src) return null;
    this.snapshots.push({ label, bytes: new Uint8Array(src) });
    return `memory:${label}-${this.snapshots.length}`;
  }

  async quarantineCorrupt(): Promise<{
    quarantinedPath?: string | null;
    backupBytes: Uint8Array | null;
  }> {
    this.quarantinedCount++;
    return { quarantinedPath: `memory:corrupt-${this.quarantinedCount}`, backupBytes: null };
  }

  async getLocationLabel(): Promise<string> {
    return 'Memória (teste)';
  }

  async revealFolder(): Promise<void> {}
  async exportText(): Promise<boolean> {
    return true;
  }
  async exportBinary(): Promise<boolean> {
    return true;
  }
}

