/* Isolated WebAssembly Python execution worker (Pyodide).
 * Runs entirely in the browser sandbox with zero access to the application server or local OS.
 */

let pyodideInstance = null;
let initPromise = null;

async function ensurePyodide() {
  if (pyodideInstance) return pyodideInstance;
  if (!initPromise) {
    initPromise = (async () => {
      self.postMessage({ type: 'status', message: 'Loading isolated Python WebAssembly runtime...' });
      importScripts('https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js');
      const py = await loadPyodide({
        indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/',
      });
      py.FS.mkdirTree('/data');
      py.FS.mkdirTree('/outputs');
      pyodideInstance = py;
      self.postMessage({ type: 'ready' });
      return py;
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

function guessMimeType(filename) {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.html')) return 'text/html';
  return 'text/plain';
}

function toBase64(uint8) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < uint8.length; i += chunk) {
    binary += String.fromCharCode.apply(null, uint8.subarray(i, i + chunk));
  }
  return btoa(binary);
}

self.onmessage = async (event) => {
  const msg = event.data;
  if (!msg || msg.type !== 'run') return;

  const { runId, code, files } = msg;
  const startedAt = Date.now();

  try {
    const py = await ensurePyodide();

    // Clear previous /outputs entries
    try {
      const existingOut = py.FS.readdir('/outputs');
      for (const name of existingOut) {
        if (name === '.' || name === '..') continue;
        try {
          py.FS.unlink('/outputs/' + name);
        } catch {
          // ignore directories
        }
      }
    } catch {
      py.FS.mkdirTree('/outputs');
    }

    // Write attached dataset files into /data/
    if (Array.isArray(files)) {
      for (const file of files) {
        const safeName = String(file.name || 'dataset.txt').replace(/[^\w.\-]/g, '_');
        const fullPath = '/data/' + safeName;
        if (file.bytes instanceof Uint8Array) {
          py.FS.writeFile(fullPath, file.bytes);
        } else if (typeof file.text === 'string') {
          py.FS.writeFile(fullPath, file.text, { encoding: 'utf8' });
        }
      }
    }

    // Auto-load packages imported in the script (e.g. numpy, pandas, matplotlib, scipy)
    if (py.loadPackagesFromImports) {
      self.postMessage({ type: 'status', message: 'Checking Python packages...' });
      await py.loadPackagesFromImports(code);
    }

    let stdout = '';
    let stderr = '';
    py.setStdout({
      batched: (line) => {
        stdout += line + '\n';
        self.postMessage({ type: 'stdout', runId, text: line + '\n' });
      },
    });
    py.setStderr({
      batched: (line) => {
        stderr += line + '\n';
        self.postMessage({ type: 'stderr', runId, text: line + '\n' });
      },
    });

    self.postMessage({ type: 'status', message: 'Running code in WebAssembly sandbox...' });
    const result = await py.runPythonAsync(code);
    const resultText =
      result !== undefined && result !== null ? String(result) : '';

    // Collect downloadable files written to /outputs/
    const outputs = [];
    try {
      const entries = py.FS.readdir('/outputs');
      for (const name of entries) {
        if (name === '.' || name === '..') continue;
        const fullPath = '/outputs/' + name;
        try {
          const stat = py.FS.stat(fullPath);
          if (stat && (stat.mode & 0o170000) === 0o100000) {
            const bytes = py.FS.readFile(fullPath);
            outputs.push({
              name,
              mimeType: guessMimeType(name),
              size: bytes.byteLength,
              dataBase64: toBase64(bytes),
            });
          }
        } catch {
          // ignore unreadable entries
        }
      }
    } catch {
      // no outputs directory
    }

    self.postMessage({
      type: 'done',
      runId,
      stdout,
      stderr,
      resultText,
      outputs,
      durationMs: Date.now() - startedAt,
    });
  } catch (err) {
    self.postMessage({
      type: 'error',
      runId,
      error: err && err.message ? String(err.message) : String(err),
      durationMs: Date.now() - startedAt,
    });
  }
};
