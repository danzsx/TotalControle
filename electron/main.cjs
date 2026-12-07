const { app, BrowserWindow, ipcMain, dialog, shell, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'tc-card',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
    },
  },
]);

const DB_FILENAME = 'totalcontrole.sqlite';
const DB_BACKUP_FILENAME = 'totalcontrole.bak.sqlite';
const ALLOWED_CARD_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

let writeQueue = Promise.resolve();

function getDataDir() {
  return process.env.TOTALCONTROLE_DATA_DIR || app.getPath('userData');
}

function getDbPaths() {
  const dir = getDataDir();
  return {
    dir,
    main: path.join(dir, DB_FILENAME),
    backup: path.join(dir, DB_BACKUP_FILENAME),
  };
}

function isPathInsideRoot(rootDir, targetPath) {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(targetPath);
  const rel = path.relative(resolvedRoot, resolvedTarget);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

async function writeAtomicBinaryAsync(buffer) {
  const paths = getDbPaths();
  await fs.promises.mkdir(paths.dir, { recursive: true });
  const tempPath = path.join(
    paths.dir,
    `totalcontrole.sqlite.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`,
  );
  await fs.promises.writeFile(tempPath, buffer);
  if (fs.existsSync(paths.main)) {
    try {
      await fs.promises.copyFile(paths.main, paths.backup);
    } catch {
      // Ignora falha transitória ao atualizar backup para não bloquear escrita principal
    }
  }
  let lastErr = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      await fs.promises.rename(tempPath, paths.main);
      return;
    } catch (err) {
      lastErr = err;
      if (err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES')) {
        // Fallback em Windows quando antivírus/OneDrive segura o handle do arquivo principal
        try {
          await fs.promises.copyFile(tempPath, paths.main);
          try {
            await fs.promises.unlink(tempPath);
          } catch {
            // ok
          }
          return;
        } catch (copyErr) {
          lastErr = copyErr;
        }
      } else {
        try {
          await fs.promises.unlink(tempPath);
        } catch {
          // ok
        }
        throw err;
      }
    }
  }
  try {
    await fs.promises.unlink(tempPath);
  } catch {
    // ok
  }
  throw lastErr;
}

function enqueueAtomicWrite(buffer) {
  const op = writeQueue
    .catch(() => undefined)
    .then(() => writeAtomicBinaryAsync(buffer));
  writeQueue = op.catch(() => undefined);
  return op;
}

async function createPreRestoreSnapshot(label = 'pre-restore') {
  const paths = getDbPaths();
  if (!fs.existsSync(paths.main)) return null;
  await fs.promises.mkdir(paths.dir, { recursive: true });
  const safeLabel = String(label || 'pre-restore').replace(/[^a-zA-Z0-9_-]/g, '');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const snapshotPath = path.join(paths.dir, `totalcontrole.${safeLabel}-${stamp}.sqlite`);
  await fs.promises.copyFile(paths.main, snapshotPath);
  return snapshotPath;
}

function readDbBinary() {
  const paths = getDbPaths();
  if (fs.existsSync(paths.main)) {
    return { source: 'main', bytes: new Uint8Array(fs.readFileSync(paths.main)) };
  }
  if (fs.existsSync(paths.backup)) {
    return { source: 'backup', bytes: new Uint8Array(fs.readFileSync(paths.backup)) };
  }
  return { source: 'none', bytes: null };
}

function quarantineCorruptDb() {
  const paths = getDbPaths();
  let quarantinedPath = null;
  if (fs.existsSync(paths.main)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    quarantinedPath = path.join(paths.dir, `totalcontrole.corrupt-${stamp}.sqlite`);
    fs.renameSync(paths.main, quarantinedPath);
  }
  if (fs.existsSync(paths.backup)) {
    return {
      quarantinedPath,
      backupBytes: new Uint8Array(fs.readFileSync(paths.backup)),
    };
  }
  return { quarantinedPath, backupBytes: null };
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1420,
    height: 900,
    minWidth: 760,
    minHeight: 620,
    backgroundColor: '#F6F6F3',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'),
    title: 'TotalControle — Gestão Integrada da Aprendizagem',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    const isDevLocal =
      !app.isPackaged &&
      (targetUrl.startsWith('http://127.0.0.1:5173') ||
        targetUrl.startsWith('http://localhost:5173'));
    const isBundledFile =
      targetUrl.startsWith('file://') &&
      targetUrl.toLowerCase().endsWith('/dist/index.html');
    if (!isDevLocal && !isBundledFile) {
      event.preventDefault();
      if (targetUrl.startsWith('http://') || targetUrl.startsWith('https://')) {
        shell.openExternal(targetUrl);
      }
    }
  });

  if (!app.isPackaged && process.env.VITE_DEV !== '0') {
    const devUrl = 'http://127.0.0.1:5173';
    win.loadURL(devUrl).catch(() => {
      win.loadFile(path.join(__dirname, '../dist/index.html'));
    });
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

function getBundledCardsDir() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'cards');
  }
  return path.join(__dirname, '../public/cards');
}

function getUserCardsDir() {
  return path.join(getDataDir(), 'cards');
}

function syncMissingCardImages(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      syncMissingCardImages(srcPath, destPath);
    } else if (!fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

app.whenReady().then(() => {
  syncMissingCardImages(getBundledCardsDir(), getUserCardsDir());

  protocol.handle('tc-card', (request) => {
    try {
      const url = new URL(request.url);
      const relPath = decodeURIComponent(url.pathname).replace(/^\/+/, '');
      if (!relPath || relPath.includes('\0')) {
        return new Response('Bad Request', { status: 400 });
      }
      const ext = path.extname(relPath).toLowerCase();
      if (!ALLOWED_CARD_EXTENSIONS.has(ext)) {
        return new Response('Forbidden', { status: 403 });
      }

      const userRoot = getUserCardsDir();
      const targetPath = path.resolve(userRoot, relPath);
      if (!isPathInsideRoot(userRoot, targetPath)) {
        return new Response('Forbidden', { status: 403 });
      }
      if (fs.existsSync(targetPath)) {
        return net.fetch(pathToFileURL(targetPath).toString());
      }

      const bundledRoot = getBundledCardsDir();
      const bundledPath = path.resolve(bundledRoot, relPath);
      if (!isPathInsideRoot(bundledRoot, bundledPath)) {
        return new Response('Forbidden', { status: 403 });
      }
      if (fs.existsSync(bundledPath)) {
        return net.fetch(pathToFileURL(bundledPath).toString());
      }
      return new Response('Not Found', { status: 404 });
    } catch {
      return new Response('Bad Request', { status: 400 });
    }
  });
  ipcMain.handle('db:load', () => {
    try {
      return { ok: true, ...readDbBinary() };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('db:save', async (_event, bytesInput) => {
    try {
      const buf = Buffer.isBuffer(bytesInput)
        ? bytesInput
        : bytesInput instanceof Uint8Array
          ? Buffer.from(bytesInput.buffer, bytesInput.byteOffset, bytesInput.byteLength)
          : Buffer.from(bytesInput);
      await enqueueAtomicWrite(buf);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('db:snapshot', async (_event, label) => {
    try {
      const snapshotPath = await createPreRestoreSnapshot(label);
      return { ok: true, snapshotPath };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('db:quarantine', () => {
    try {
      return { ok: true, ...quarantineCorruptDb() };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('db:location', () => {
    const paths = getDbPaths();
    return {
      dir: paths.dir,
      dbPath: paths.main,
      backupPath: paths.backup,
      exists: fs.existsSync(paths.main),
      sizeBytes: fs.existsSync(paths.main) ? fs.statSync(paths.main).size : 0,
    };
  });

  ipcMain.handle('db:reveal-folder', async () => {
    try {
      const paths = getDbPaths();
      fs.mkdirSync(paths.dir, { recursive: true });
      await shell.openPath(paths.dir);
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('files:export', async (_event, { defaultName, content, filters }) => {
    try {
      const { canceled, filePath } = await dialog.showSaveDialog({
        defaultPath: defaultName,
        filters: filters || [
          { name: 'JSON Backup', extensions: ['json'] },
          { name: 'Todos os arquivos', extensions: ['*'] },
        ],
      });
      if (canceled || !filePath) return { canceled: true };
      fs.writeFileSync(filePath, content, 'utf-8');
      return { canceled: false, filePath };
    } catch (err) {
      return { canceled: true, error: err.message };
    }
  });

  ipcMain.handle('files:export-sqlite', async (_event, { defaultName, bytesArray }) => {
    try {
      const { canceled, filePath } = await dialog.showSaveDialog({
        defaultPath: defaultName,
        filters: [{ name: 'SQLite Database', extensions: ['sqlite', 'db'] }],
      });
      if (canceled || !filePath) return { canceled: true };
      const buf =
        bytesArray instanceof Uint8Array
          ? Buffer.from(bytesArray.buffer, bytesArray.byteOffset, bytesArray.byteLength)
          : Buffer.from(bytesArray);
      fs.writeFileSync(filePath, buf);
      return { canceled: false, filePath };
    } catch (err) {
      return { canceled: true, error: err.message };
    }
  });

  ipcMain.handle('files:export-pdf', async (_event, { defaultName, html }) => {
    let printWin = null;
    let tempHtmlPath = null;
    try {
      const { canceled, filePath } = await dialog.showSaveDialog({
        defaultPath: defaultName || 'relatorio-estudos.pdf',
        filters: [{ name: 'Documento PDF', extensions: ['pdf'] }],
      });
      if (canceled || !filePath) return { canceled: true };

      tempHtmlPath = path.join(
        os.tmpdir(),
        `totalcontrole-report-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.html`,
      );
      await fs.promises.writeFile(tempHtmlPath, String(html || ''), 'utf-8');

      printWin = new BrowserWindow({
        show: false,
        width: 900,
        height: 1200,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });

      await printWin.loadFile(tempHtmlPath);
      const pdfBuffer = await printWin.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        margins: {
          top: 0.4,
          bottom: 0.4,
          left: 0.4,
          right: 0.4,
        },
      });
      await fs.promises.writeFile(filePath, pdfBuffer);
      return { canceled: false, filePath };
    } catch (err) {
      return { canceled: true, error: err.message };
    } finally {
      if (printWin && !printWin.isDestroyed()) {
        printWin.destroy();
      }
      if (tempHtmlPath) {
        fs.promises.unlink(tempHtmlPath).catch(() => undefined);
      }
    }
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

