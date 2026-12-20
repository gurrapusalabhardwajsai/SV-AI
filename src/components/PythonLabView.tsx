import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  FileText,
  Loader2,
  Play,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';

interface PythonOutputFile {
  name: string;
  mimeType: string;
  size: number;
  dataBase64: string;
}

interface StagedDataset {
  id: string;
  name: string;
  size: number;
  bytes: Uint8Array;
}

interface PythonLabViewProps {
  initialCode: string;
  onBack: () => void;
}

const PRESETS: Array<{ label: string; code: string }> = [
  {
    label: 'Forecasting',
    code: `# Linear Trend Forecast with Uncertainty Range
import math, json

years = [2020, 2021, 2022, 2023, 2024, 2025]
values = [120, 138, 151, 174, 198, 224]

n = len(years)
mx = sum(years) / n
my = sum(values) / n
slope = sum((x - mx) * (y - my) for x, y in zip(years, values)) / sum((x - mx) ** 2 for x in years)
intercept = my - slope * mx

residuals = [y - (slope * x + intercept) for x, y in zip(years, values)]
std_err = math.sqrt(sum(r ** 2 for r in residuals) / max(n - 2, 1))

print(f"Linear Trend: y = {slope:.2f}x + {intercept:.2f}")
print(f"Residual Std Error: ±{std_err:.2f}\\n")

rows = ["year,forecast,low_95,high_95"]
for y in [2026, 2027, 2028]:
    pred = slope * y + intercept
    low, high = pred - 1.96 * std_err, pred + 1.96 * std_err
    print(f"{y}: {pred:.1f}  (95% band: {low:.1f} to {high:.1f})")
    rows.append(f"{y},{pred:.2f},{low:.2f},{high:.2f}")

with open("/outputs/forecast_2026_2028.csv", "w") as f:
    f.write("\\n".join(rows))

print("\\nSaved downloadable file: /outputs/forecast_2026_2028.csv")
`,
  },
  {
    label: 'Data Analysis',
    code: `# Inspect uploaded files in /data/ or run sample statistics
import os, statistics

files = [f for f in os.listdir("/data") if not f.startswith(".")]
if files:
    print("Uploaded datasets in /data:", files)
    path = os.path.join("/data", files[0])
    with open(path, "r", encoding="utf-8", errors="ignore") as f:
        lines = f.read().splitlines()
    print(f"Total lines in {files[0]}: {len(lines)}")
    for line in lines[:10]:
        print(" ", line)
else:
    scores = [78, 85, 92, 88, 74, 96, 81, 90]
    print("No dataset uploaded yet — running sample analysis:")
    print(f"Count: {len(scores)}")
    print(f"Mean:  {statistics.mean(scores):.2f}")
    print(f"Median:{statistics.median(scores):.2f}")
    print(f"Stdev: {statistics.stdev(scores):.2f}")
`,
  },
  {
    label: 'Math & Primes',
    code: `# Number theory & quick calculations
def primes_up_to(limit):
    sieve = [True] * (limit + 1)
    sieve[0:2] = [False, False]
    for i in range(2, int(limit ** 0.5) + 1):
        if sieve[i]:
            sieve[i*i:limit+1:i] = [False] * len(range(i*i, limit + 1, i))
    return [i for i, p in enumerate(sieve) if p]

primes = primes_up_to(100)
print(f"Found {len(primes)} primes <= 100:")
print(primes)
`,
  },
  {
    label: 'CSV Export',
    code: `# Generate a clean downloadable CSV report in /outputs/
import csv

data = [
    ["Subject", "Score", "Grade"],
    ["Mathematics", 96, "A+"],
    ["Physics", 91, "A"],
    ["Computer Science", 98, "A+"],
    ["Chemistry", 88, "A"],
]

with open("/outputs/study_report.csv", "w", newline="") as f:
    csv.writer(f).writerows(data)

print("Generated /outputs/study_report.csv with", len(data) - 1, "records.")
`,
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function PythonLabView({ initialCode, onBack }: PythonLabViewProps) {
  const [code, setCode] = useState(initialCode || PRESETS[0].code);
  const [datasets, setDatasets] = useState<StagedDataset[]>([]);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [stdout, setStdout] = useState('');
  const [stderr, setStderr] = useState('');
  const [resultText, setResultText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [outputs, setOutputs] = useState<PythonOutputFile[]>([]);

  const workerRef = useRef<Worker | null>(null);
  const runIdRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialCode) {
      setCode(initialCode);
    }
  }, [initialCode]);

  const terminateWorker = () => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
  };

  useEffect(() => {
    return () => terminateWorker();
  }, []);

  const ensureWorker = (): Worker => {
    if (!workerRef.current) {
      const worker = new Worker('/pyodide-worker.js');
      worker.onmessage = (event) => {
        const msg = event.data;
        if (!msg) return;
        if (msg.type === 'status') {
          setStatus(msg.message);
        } else if (msg.type === 'ready') {
          setStatus('Python WebAssembly sandbox ready');
        } else if (msg.type === 'stdout' && msg.runId === runIdRef.current) {
          setStdout((prev) => prev + msg.text);
        } else if (msg.type === 'stderr' && msg.runId === runIdRef.current) {
          setStderr((prev) => prev + msg.text);
        } else if (msg.type === 'done' && msg.runId === runIdRef.current) {
          setRunning(false);
          setStatus(null);
          setResultText(msg.resultText || '');
          setOutputs(Array.isArray(msg.outputs) ? msg.outputs : []);
          setDurationMs(typeof msg.durationMs === 'number' ? msg.durationMs : null);
        } else if (msg.type === 'error' && msg.runId === runIdRef.current) {
          setRunning(false);
          setStatus(null);
          setError(msg.error || 'Execution error.');
          setDurationMs(typeof msg.durationMs === 'number' ? msg.durationMs : null);
        }
      };
      worker.onerror = (ev) => {
        setRunning(false);
        setStatus(null);
        setError(ev.message || 'Sandbox worker error.');
      };
      workerRef.current = worker;
    }
    return workerRef.current;
  };

  const handleRun = () => {
    setStdout('');
    setStderr('');
    setResultText('');
    setError(null);
    setOutputs([]);
    setDurationMs(null);
    setRunning(true);
    setStatus('Initializing isolated Python sandbox...');
    const runId = ++runIdRef.current;
    const worker = ensureWorker();
    worker.postMessage({
      type: 'run',
      runId,
      code,
      files: datasets.map((d) => ({ name: d.name, bytes: d.bytes })),
    });
  };

  const handleStop = () => {
    terminateWorker();
    setRunning(false);
    setStatus('Execution stopped. Sandbox reset.');
  };

  const handleUploadDataset = async (files: FileList | null) => {
    if (!files) return;
    const added: StagedDataset[] = [];
    for (const file of Array.from(files).slice(0, 5)) {
      if (file.size > 10 * 1024 * 1024) continue;
      const buffer = await file.arrayBuffer();
      added.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        size: file.size,
        bytes: new Uint8Array(buffer),
      });
    }
    setDatasets((prev) => [...prev, ...added]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDownloadOutput = (out: PythonOutputFile) => {
    const a = document.createElement('a');
    a.href = `data:${out.mimeType};base64,${out.dataBase64}`;
    a.download = out.name;
    a.click();
  };

  return (
    <div className="sv-fade-in flex h-full flex-col overflow-hidden px-4 py-5 sm:px-8 sm:py-6">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col min-h-0 space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <button
              type="button"
              onClick={onBack}
              className="mb-1.5 inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--accent-gold)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to chat
            </button>
            <h1 className="font-[var(--font-display)] text-2xl font-semibold tracking-wide text-[var(--text-primary)] sm:text-3xl">
              Python Code Lab
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Isolated WebAssembly sandbox running inside a browser Web Worker — zero server or host OS access. Save files to <code className="font-mono text-[var(--accent-gold)]">/outputs/</code> to download.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".csv,.txt,.json,.tsv,.md"
              onChange={(e) => handleUploadDataset(e.target.files)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              Add dataset
            </button>
            {running ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--danger)] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRun}
                className="sv-gold-btn inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Run Python
              </button>
            )}
          </div>
        </div>

        {/* Presets & Staged Files */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setCode(p.code)}
                className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--accent-gold)] whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
          </div>

          {datasets.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {datasets.map((d) => (
                <div
                  key={d.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[var(--text-secondary)]"
                >
                  <FileText className="h-3 w-3 text-[var(--accent-gold)]" />
                  <span className="max-w-[120px] truncate">/data/{d.name}</span>
                  <button
                    type="button"
                    onClick={() => setDatasets((prev) => prev.filter((item) => item.id !== d.id))}
                    className="cursor-pointer text-[var(--text-muted)] hover:text-[var(--danger)]"
                    aria-label={`Remove ${d.name}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Split Editor & Output */}
        <div className="grid flex-1 min-h-0 gap-4 lg:grid-cols-2">
          <div className="flex min-h-[240px] flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--code-bg)]">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs text-neutral-400">
              <span className="font-mono">script.py</span>
              <span className="tabular-nums">{code.split('\n').length} lines</span>
            </div>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              className="flex-1 resize-none bg-transparent p-4 font-mono text-[0.84rem] leading-relaxed text-[var(--code-text)] focus:outline-none"
            />
          </div>

          <div className="flex min-h-[240px] flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2 text-xs text-[var(--text-muted)]">
              <span>Output Console</span>
              <div className="flex items-center gap-2">
                {running && <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-gold)]" />}
                {durationMs !== null && (
                  <span className="font-mono tabular-nums">{durationMs} ms</span>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 font-mono text-xs leading-relaxed">
              {status && (
                <div className="mb-2 text-[var(--accent-gold)]">{status}</div>
              )}
              {stdout && (
                <pre className="whitespace-pre-wrap text-[var(--text-primary)]">{stdout}</pre>
              )}
              {stderr && (
                <pre className="mt-2 whitespace-pre-wrap text-[var(--danger)]">{stderr}</pre>
              )}
              {resultText && (
                <pre className="mt-2 whitespace-pre-wrap border-t border-[var(--border-subtle)] pt-2 text-[var(--accent-gold)]">
                  Return: {resultText}
                </pre>
              )}
              {error && (
                <pre className="mt-2 whitespace-pre-wrap rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] p-3 text-[var(--danger)]">
                  {error}
                </pre>
              )}
              {!running && !stdout && !stderr && !resultText && !error && !status && (
                <p className="font-sans text-xs text-[var(--text-muted)]">
                  Click <strong>Run Python</strong> to execute code inside the isolated WebAssembly runtime. First run downloads Pyodide once into browser cache.
                </p>
              )}
            </div>

            {outputs.length > 0 && (
              <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 space-y-2">
                <div className="text-xs font-medium text-[var(--accent-gold)]">
                  Generated Downloads ({outputs.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {outputs.map((out) => (
                    <button
                      key={out.name}
                      type="button"
                      onClick={() => handleDownloadOutput(out)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--accent-gold-soft)]"
                    >
                      <Download className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                      <span>{out.name}</span>
                      <span className="text-[var(--text-muted)] tabular-nums">
                        ({formatBytes(out.size)})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
