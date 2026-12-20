import { useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Globe,
  Pencil,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ChatMessage } from '../types.ts';
import { BrandMark } from './BrandMark.tsx';
import { MarkdownRenderer } from './MarkdownRenderer.tsx';

interface ChatMessageItemProps {
  message: ChatMessage;
  isStreaming: boolean;
  isLastAssistant: boolean;
  isSpeaking: boolean;
  ttsSupported: boolean;
  showTimestamps?: boolean;
  onCopy: (text: string) => void;
  onSpeak: (messageId: string, text: string) => void;
  onRegenerate: (messageId: string) => void;
  onEditResend: (messageId: string, newContent: string) => void;
  onSaveMemory: (content: string) => void;
  onRunPython: (code: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function formatMessageTime(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function ChatMessageItem({
  message,
  isStreaming,
  isLastAssistant,
  isSpeaking,
  ttsSupported,
  showTimestamps = true,
  onCopy,
  onSpeak,
  onRegenerate,
  onEditResend,
  onSaveMemory,
  onRunPython,
}: ChatMessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);

  const handleCopy = () => {
    onCopy(message.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (message.role === 'user') {
    return (
      <div className="sv-fade-in flex justify-end">
        <div className="group max-w-[90%] sm:max-w-[78%]">
          {message.attachments && message.attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap justify-end gap-2">
              {message.attachments.map((att) =>
                att.kind === 'image' && att.dataBase64 ? (
                  <div
                    key={att.id}
                    className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  >
                    <img
                      src={`data:${att.mimeType};base64,${att.dataBase64}`}
                      alt={att.name}
                      className="max-h-48 w-full max-w-[min(240px,70vw)] object-cover"
                    />
                    <div className="max-w-[min(240px,70vw)] truncate px-2.5 py-1 text-[11px] text-[var(--text-muted)]">
                      {att.name}
                    </div>
                  </div>
                ) : (
                  <div
                    key={att.id}
                    className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-secondary)]"
                  >
                    {att.name.endsWith('.xlsx') || att.name.endsWith('.xls') || att.name.endsWith('.csv') ? (
                      <FileSpreadsheet className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" />
                    ) : (
                      <FileText className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" />
                    )}
                    <div className="min-w-0">
                      <div className="max-w-[180px] truncate font-medium text-[var(--text-primary)]">
                        {att.name}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        {formatBytes(att.size)}
                        {att.pageCountHint ? ` · ${att.pageCountHint}` : ''}
                      </div>
                    </div>
                  </div>
                )
              )}
            </div>
          )}

          {isEditing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (draft.trim()) {
                  onEditResend(message.id, draft.trim());
                  setIsEditing(false);
                }
              }}
              className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3"
            >
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={3}
                autoFocus
                className="w-full resize-none bg-transparent text-sm text-[var(--text-primary)] focus:outline-none"
              />
              <div className="mt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraft(message.content);
                    setIsEditing(false);
                  }}
                  className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="sv-gold-btn cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold"
                >
                  Save &amp; resend
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="rounded-2xl rounded-tr-sm border border-[var(--border-subtle)] bg-[var(--bg-user-bubble)] px-4.5 py-3 text-[0.95rem] leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap break-words">
                {message.content}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-end gap-1.5">
                <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                  <button
                    type="button"
                    onClick={() => onSaveMemory(message.content)}
                    title="Save to SV AI memory"
                    className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--accent-gold)]"
                  >
                    <BookmarkPlus className="h-3 w-3" />
                    Remember
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(message.content);
                      setIsEditing(true);
                    }}
                    className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                  >
                    {copied ? <Check className="h-3 w-3 text-[var(--accent-gold)]" /> : <Copy className="h-3 w-3" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                {showTimestamps && formatMessageTime(message.createdAt) && (
                  <time
                    dateTime={message.createdAt}
                    className="text-[11px] text-[var(--text-muted)] tabular-nums"
                  >
                    {formatMessageTime(message.createdAt)}
                  </time>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  const timeLabel = formatMessageTime(message.createdAt);
  const modeLabel =
    message.reasoningMode === 'deep'
      ? 'Deep reasoning'
      : message.reasoningMode === 'forecast'
        ? 'Forecast analysis'
        : message.reasoningMode === 'balanced'
          ? 'Balanced'
          : '';
  const streamingLabel =
    message.reasoningMode === 'deep'
      ? 'Reasoning deeply...'
      : message.reasoningMode === 'forecast'
        ? 'Analyzing scenarios...'
        : 'Thinking...';

  return (
    <div className="sv-fade-in flex items-start gap-3.5">
      <div className="mt-0.5 shrink-0">
        <BrandMark size="sm" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
          <span className="font-semibold tracking-wide text-[var(--accent-gold)]">SV AI</span>
          {modeLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[var(--text-secondary)]">{modeLabel}</span>
            </>
          )}
          {message.usedWebSearch && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                <Globe className="h-3 w-3" />
                Web grounded
              </span>
            </>
          )}
          {showTimestamps && timeLabel && (
            <>
              <span aria-hidden="true">·</span>
              <time dateTime={message.createdAt} className="tabular-nums">
                {timeLabel}
              </time>
            </>
          )}
        </div>

        {/* Error state */}
        {message.error && (
          <div className="mb-2 flex items-start gap-2.5 rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--text-primary)]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" />
            <div className="flex-1 leading-relaxed">{message.error}</div>
          </div>
        )}

        {/* Content / Typing indicator */}
        {message.content ? (
          <MarkdownRenderer content={message.content} onRunPython={onRunPython} />
        ) : isStreaming ? (
          <div className="flex items-center gap-2.5 py-2" aria-label={streamingLabel}>
            <div className="flex items-center gap-1.5">
              <span className="sv-typing-dot h-2 w-2 rounded-full bg-[var(--accent-gold)]" style={{ animationDelay: '0ms' }} />
              <span className="sv-typing-dot h-2 w-2 rounded-full bg-[var(--accent-gold)]" style={{ animationDelay: '180ms' }} />
              <span className="sv-typing-dot h-2 w-2 rounded-full bg-[var(--accent-gold)]" style={{ animationDelay: '360ms' }} />
            </div>
            <span className="text-xs text-[var(--text-muted)]">{streamingLabel}</span>
          </div>
        ) : null}

        {/* Grounded Web Citations */}
        {message.sources && message.sources.length > 0 && (
          <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
            <div className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
              Sources ({message.sources.length})
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {message.sources
                .filter((src) => /^https?:\/\//i.test(src.url))
                .map((src, idx) => (
                <a
                  key={`${src.url}-${idx}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs transition-colors hover:border-[var(--border-strong)] hover:text-[var(--accent-gold)]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[var(--text-primary)]">
                      {src.title || getHostname(src.url)}
                    </div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">
                      {getHostname(src.url)}
                    </div>
                  </div>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Action Toolbar */}
        {!isStreaming && (message.content || message.error) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1">
            {message.content && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] whitespace-nowrap"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[var(--accent-gold)]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            )}

            {ttsSupported && message.content && (
              <button
                type="button"
                onClick={() => onSpeak(message.id, message.content)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                  isSpeaking
                    ? 'bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isSpeaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                {isSpeaking ? 'Stop' : 'Listen'}
              </button>
            )}

            {isLastAssistant && (
              <button
                type="button"
                onClick={() => onRegenerate(message.id)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Regenerate
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
