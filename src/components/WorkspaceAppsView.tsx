import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  FolderOpen,
  Loader2,
  LogOut,
  Mail,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  initWorkspaceAuth,
  signInWithGoogleWorkspace,
  signOutWorkspace,
} from '../lib/workspaceAuth.ts';

type WorkspaceTab = 'gmail' | 'calendar' | 'drive';

interface GmailMessageSummary {
  id: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
}

interface CalendarEventSummary {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  htmlLink?: string;
}

interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

interface ConfirmActionState {
  title: string;
  description: string;
  details: string[];
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

interface WorkspaceAppsViewProps {
  onBack: () => void;
  onSendToChat: (prompt: string) => void;
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function getHeaderValue(headers: Array<{ name: string; value: string }> | undefined, name: string): string {
  const found = headers?.find((h) => h.name.toLowerCase() === name.toLowerCase());
  return found?.value || '';
}

export function WorkspaceAppsView({ onBack, onSendToChat }: WorkspaceAppsViewProps) {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<WorkspaceTab>('gmail');
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Real API data
  const [emails, setEmails] = useState<GmailMessageSummary[]>([]);
  const [events, setEvents] = useState<CalendarEventSummary[]>([]);
  const [files, setFiles] = useState<DriveFileSummary[]>([]);

  // Compose Email state
  const [showCompose, setShowCompose] = useState(false);
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');

  // Create Event state
  const [showNewEvent, setShowNewEvent] = useState(false);
  const [evSummary, setEvSummary] = useState('');
  const [evStart, setEvStart] = useState('');
  const [evEnd, setEvEnd] = useState('');
  const [evLocation, setEvLocation] = useState('');

  // Drive Search
  const [driveSearch, setDriveSearch] = useState('');

  // Mandatory explicit confirmation modal state
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    const unsubscribe = initWorkspaceAuth(
      (user, token) => {
        setGoogleUser(user);
        setAccessToken(token);
        setIsCheckingAuth(false);
      },
      () => {
        setGoogleUser(null);
        setAccessToken(null);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!confirmAction) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmBusy) setConfirmAction(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmAction, confirmBusy]);

  const handleAuthExpired = () => {
    setAccessToken(null);
    setGoogleUser(null);
    setAuthError('Your Google session expired. Please sign in again to reconnect.');
  };

  const loadGmail = useCallback(async (token: string) => {
    setLoading(true);
    setApiError(null);
    try {
      const listRes = await fetch(
        'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=12',
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (listRes.status === 401) {
        handleAuthExpired();
        return;
      }
      if (!listRes.ok) throw new Error(`Gmail request failed (${listRes.status}).`);
      const listData = (await listRes.json()) as { messages?: Array<{ id: string }> };
      const ids = (listData.messages || []).slice(0, 12);
      const details = await Promise.all(
        ids.map(async (item) => {
          const r = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(item.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          if (!r.ok) return null;
          const d = (await r.json()) as {
            id: string;
            snippet?: string;
            payload?: { headers?: Array<{ name: string; value: string }> };
          };
          return {
            id: d.id,
            subject: getHeaderValue(d.payload?.headers, 'Subject') || '(No subject)',
            from: getHeaderValue(d.payload?.headers, 'From') || 'Unknown sender',
            date: getHeaderValue(d.payload?.headers, 'Date'),
            snippet: d.snippet || '',
          } satisfies GmailMessageSummary;
        })
      );
      setEmails(details.filter(Boolean) as GmailMessageSummary[]);
    } catch (err) {
      setApiError((err as Error).message || 'Could not load Gmail messages.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadCalendar = useCallback(async (token: string) => {
    setLoading(true);
    setApiError(null);
    try {
      const nowIso = new Date().toISOString();
      const res = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(nowIso)}&maxResults=15&singleEvents=true&orderBy=startTime`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.status === 401) {
        handleAuthExpired();
        return;
      }
      if (!res.ok) throw new Error(`Calendar request failed (${res.status}).`);
      const data = (await res.json()) as {
        items?: Array<{
          id: string;
          summary?: string;
          location?: string;
          htmlLink?: string;
          start?: { dateTime?: string; date?: string };
          end?: { dateTime?: string; date?: string };
        }>;
      };
      setEvents(
        (data.items || []).map((ev) => ({
          id: ev.id,
          summary: ev.summary || '(Untitled event)',
          start: ev.start?.dateTime || ev.start?.date || '',
          end: ev.end?.dateTime || ev.end?.date || '',
          location: ev.location,
          htmlLink: ev.htmlLink,
        }))
      );
    } catch (err) {
      setApiError((err as Error).message || 'Could not load Google Calendar events.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDrive = useCallback(async (token: string, queryText = '') => {
    setLoading(true);
    setApiError(null);
    try {
      const qParts = ['trashed = false'];
      const cleaned = queryText.trim().replace(/'/g, '');
      if (cleaned) qParts.push(`name contains '${cleaned}'`);
      const url = `https://www.googleapis.com/drive/v3/files?pageSize=20&fields=files(id,name,mimeType,modifiedTime,webViewLink)&orderBy=modifiedTime%20desc&q=${encodeURIComponent(qParts.join(' and '))}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        handleAuthExpired();
        return;
      }
      if (!res.ok) throw new Error(`Google Drive request failed (${res.status}).`);
      const data = (await res.json()) as { files?: DriveFileSummary[] };
      setFiles(data.files || []);
    } catch (err) {
      setApiError((err as Error).message || 'Could not load Google Drive files.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    if (tab === 'gmail') loadGmail(accessToken);
    else if (tab === 'calendar') loadCalendar(accessToken);
    else loadDrive(accessToken, driveSearch);
  }, [accessToken, tab, loadGmail, loadCalendar, loadDrive]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await signInWithGoogleWorkspace();
      setGoogleUser(res.user);
      setAccessToken(res.accessToken);
    } catch (err) {
      setAuthError((err as Error).message || 'Google sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await signOutWorkspace();
    setGoogleUser(null);
    setAccessToken(null);
    setEmails([]);
    setEvents([]);
    setFiles([]);
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    try {
      await confirmAction.onConfirm();
      setConfirmAction(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const requestSendEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setConfirmAction({
      title: 'Send email via Gmail?',
      description: 'SV AI will send this email from your connected Google account.',
      details: [`To: ${emailTo}`, `Subject: ${emailSubject}`, emailBody.slice(0, 200)],
      confirmLabel: 'Confirm & send',
      onConfirm: async () => {
        const mime = [
          `To: ${emailTo.trim()}`,
          `Subject: ${emailSubject.trim()}`,
          'Content-Type: text/plain; charset="UTF-8"',
          '',
          emailBody,
        ].join('\r\n');
        const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ raw: encodeBase64Url(mime) }),
        });
        if (!res.ok) throw new Error(`Failed to send email (${res.status}).`);
        setNotice(`Email sent to ${emailTo}.`);
        setShowCompose(false);
        setEmailTo('');
        setEmailSubject('');
        setEmailBody('');
        loadGmail(accessToken);
      },
    });
  };

  const requestCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setConfirmAction({
      title: 'Create calendar event?',
      description: 'SV AI will add this event to your primary Google Calendar.',
      details: [
        `Title: ${evSummary}`,
        `Start: ${new Date(evStart).toLocaleString()}`,
        `End: ${new Date(evEnd).toLocaleString()}`,
        evLocation ? `Location: ${evLocation}` : '',
      ].filter(Boolean),
      confirmLabel: 'Create event',
      onConfirm: async () => {
        const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            summary: evSummary.trim(),
            location: evLocation.trim() || undefined,
            start: { dateTime: new Date(evStart).toISOString() },
            end: { dateTime: new Date(evEnd).toISOString() },
          }),
        });
        if (!res.ok) throw new Error(`Failed to create event (${res.status}).`);
        setNotice(`Created calendar event "${evSummary}".`);
        setShowNewEvent(false);
        setEvSummary('');
        setEvStart('');
        setEvEnd('');
        setEvLocation('');
        loadCalendar(accessToken);
      },
    });
  };

  const requestDeleteEvent = (ev: CalendarEventSummary) => {
    if (!accessToken) return;
    setConfirmAction({
      title: 'Delete calendar event?',
      description: 'This permanently removes the event from your primary Google Calendar.',
      details: [ev.summary, ev.start ? new Date(ev.start).toLocaleString() : ''],
      confirmLabel: 'Delete event',
      destructive: true,
      onConfirm: async () => {
        const res = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(ev.id)}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );
        if (!res.ok) throw new Error(`Failed to delete event (${res.status}).`);
        setNotice(`Deleted "${ev.summary}".`);
        loadCalendar(accessToken);
      },
    });
  };

  const handleAnalyzeDriveFile = async (file: DriveFileSummary) => {
    if (!accessToken) return;
    setLoading(true);
    setApiError(null);
    try {
      let url = '';
      if (file.mimeType === 'application/vnd.google-apps.document') {
        url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/plain`;
      } else if (file.mimeType === 'application/vnd.google-apps.spreadsheet') {
        url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/csv`;
      } else if (
        file.mimeType.startsWith('text/') ||
        file.mimeType === 'application/json'
      ) {
        url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`;
      } else {
        onSendToChat(`I found a file in my Google Drive named "${file.name}" (${file.mimeType}). ${file.webViewLink ? `Link: ${file.webViewLink}` : ''} Please explain what I can do with it.`);
        return;
      }

      const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
      if (!res.ok) throw new Error(`Could not read Drive file (${res.status}).`);
      const text = (await res.text()).slice(0, 18_000);
      onSendToChat(`Please summarize and analyze this Google Drive file named "${file.name}":\n\n\`\`\`\n${text}\n\`\`\``);
    } catch (err) {
      setApiError((err as Error).message || 'Unable to read this file.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sv-fade-in h-full overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-4xl space-y-6 pb-10">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div>
            <button
              type="button"
              onClick={onBack}
              className="mb-2 inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--accent-gold)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to chat
            </button>
            <h1 className="font-[var(--font-display)] text-2xl font-semibold tracking-wide text-[var(--text-primary)] sm:text-3xl">
              Connected Apps
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Connect Gmail, Google Calendar, and Google Drive with your permission. Every email or calendar change asks for confirmation first.
            </p>
          </div>

          {googleUser && accessToken && (
            <div className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
              <div className="min-w-0 text-right">
                <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                  {googleUser.displayName || 'Google Account'}
                </div>
                <div className="truncate text-[11px] text-[var(--text-muted)]">
                  {googleUser.email}
                </div>
              </div>
              <button
                type="button"
                onClick={handleGoogleSignOut}
                className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                title="Disconnect Google account"
                aria-label="Disconnect Google account"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Auth Loading / Connect Screen */}
        {isCheckingAuth ? (
          <div className="flex items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-16">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-gold)]" />
          </div>
        ) : !accessToken ? (
          <div className="rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center sm:p-12">
            <div className="mx-auto mb-5 flex items-center justify-center gap-5 text-[var(--accent-gold)]">
              <Mail className="h-7 w-7" />
              <Calendar className="h-7 w-7" />
              <FolderOpen className="h-7 w-7" />
            </div>
            <h2 className="font-[var(--font-display)] text-xl font-semibold text-[var(--text-primary)]">
              Connect Your Google Workspace
            </h2>
            <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-[var(--text-secondary)]">
              Sign in with Google to let SV AI read and send Gmail messages, view and manage Google Calendar events, and browse Google Drive files—strictly with your explicit permission.
            </p>

            {authError && (
              <div className="mx-auto mt-4 max-w-md rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-4 py-2.5 text-xs text-[var(--text-primary)]">
                {authError}
              </div>
            )}

            <div className="mt-7 flex justify-center">
              <button
                type="button"
                disabled={signingIn}
                onClick={handleGoogleSignIn}
                className="inline-flex cursor-pointer items-center gap-3 rounded-full border border-[#747775] bg-white px-6 py-3 text-sm font-medium text-[#1f1f1f] shadow-sm transition-shadow hover:shadow-md disabled:opacity-60"
              >
                {signingIn ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[#4285F4]" />
                ) : (
                  <svg className="h-5 w-5" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                )}
                <span>Sign in with Google</span>
              </button>
            </div>
            <p className="mt-4 text-[11px] text-[var(--text-muted)]">
              Access tokens are held strictly in memory for this session and cleared automatically when you disconnect.
            </p>
          </div>
        ) : (
          <>
            {/* Segmented Tab Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
                {(
                  [
                    { id: 'gmail', label: 'Gmail', icon: Mail },
                    { id: 'calendar', label: 'Calendar', icon: Calendar },
                    { id: 'drive', label: 'Drive', icon: FolderOpen },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTab(item.id);
                        setNotice(null);
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        tab === item.id
                          ? 'sv-gold-btn font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                {tab === 'gmail' && (
                  <button
                    type="button"
                    onClick={() => setShowCompose((prev) => !prev)}
                    className="sv-gold-btn inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Compose email
                  </button>
                )}
                {tab === 'calendar' && (
                  <button
                    type="button"
                    onClick={() => setShowNewEvent((prev) => !prev)}
                    className="sv-gold-btn inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New event
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (tab === 'gmail') loadGmail(accessToken);
                    else if (tab === 'calendar') loadCalendar(accessToken);
                    else loadDrive(accessToken, driveSearch);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
            </div>

            {notice && (
              <div className="flex items-center justify-between rounded-xl border border-[var(--border-strong)] bg-[var(--accent-gold-soft)] px-4 py-2.5 text-xs text-[var(--text-primary)]">
                <span>{notice}</span>
                <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {apiError && (
              <div className="rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-4 py-3 text-xs text-[var(--text-primary)]">
                {apiError}
              </div>
            )}

            {/* Gmail Tab */}
            {tab === 'gmail' && (
              <div className="space-y-4">
                {showCompose && (
                  <form
                    onSubmit={requestSendEmail}
                    className="space-y-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5"
                  >
                    <div className="text-sm font-semibold text-[var(--accent-gold)]">New Email</div>
                    <input
                      type="email"
                      required
                      value={emailTo}
                      onChange={(e) => setEmailTo(e.target.value)}
                      placeholder="Recipient email"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
                    />
                    <input
                      type="text"
                      required
                      value={emailSubject}
                      onChange={(e) => setEmailSubject(e.target.value)}
                      placeholder="Subject"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
                    />
                    <textarea
                      required
                      rows={4}
                      value={emailBody}
                      onChange={(e) => setEmailBody(e.target.value)}
                      placeholder="Write your message..."
                      className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowCompose(false)}
                        className="cursor-pointer rounded-xl px-3.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="sv-gold-btn inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Review &amp; send
                      </button>
                    </div>
                  </form>
                )}

                {loading && emails.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-xs text-[var(--text-muted)]">
                    Loading inbox...
                  </div>
                ) : emails.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-sm text-[var(--text-muted)]">
                    No recent emails found in your inbox.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    {emails.map((m) => (
                      <div key={m.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {m.subject}
                          </div>
                          <div className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                            {m.from}
                            {m.date ? ` · ${m.date}` : ''}
                          </div>
                          {m.snippet && (
                            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                              {m.snippet}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onSendToChat(
                              `Summarize this email and suggest a concise, polite reply:\n\nFrom: ${m.from}\nSubject: ${m.subject}\nPreview: ${m.snippet}`
                            )
                          }
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--accent-gold)] hover:border-[var(--border-strong)] hover:bg-[var(--accent-gold-soft)] whitespace-nowrap"
                        >
                          <MessageSquarePlus className="h-3.5 w-3.5" />
                          Ask SV AI
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Calendar Tab */}
            {tab === 'calendar' && (
              <div className="space-y-4">
                {showNewEvent && (
                  <form
                    onSubmit={requestCreateEvent}
                    className="space-y-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5"
                  >
                    <div className="text-sm font-semibold text-[var(--accent-gold)]">New Calendar Event</div>
                    <input
                      type="text"
                      required
                      value={evSummary}
                      onChange={(e) => setEvSummary(e.target.value)}
                      placeholder="Event title"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs text-[var(--text-muted)]">Start</label>
                        <input
                          type="datetime-local"
                          required
                          value={evStart}
                          onChange={(e) => setEvStart(e.target.value)}
                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[var(--text-muted)]">End</label>
                        <input
                          type="datetime-local"
                          required
                          value={evEnd}
                          onChange={(e) => setEvEnd(e.target.value)}
                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
                        />
                      </div>
                    </div>
                    <input
                      type="text"
                      value={evLocation}
                      onChange={(e) => setEvLocation(e.target.value)}
                      placeholder="Location (optional)"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowNewEvent(false)}
                        className="cursor-pointer rounded-xl px-3.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="sv-gold-btn cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold"
                      >
                        Review &amp; create
                      </button>
                    </div>
                  </form>
                )}

                {loading && events.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-xs text-[var(--text-muted)]">
                    Loading upcoming events...
                  </div>
                ) : events.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-sm text-[var(--text-muted)]">
                    No upcoming events scheduled on your primary calendar.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    {events.map((ev) => (
                      <div key={ev.id} className="flex flex-col gap-2.5 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {ev.summary}
                          </div>
                          <div className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                            {ev.start ? new Date(ev.start).toLocaleString() : 'TBD'}
                            {ev.location ? ` · ${ev.location}` : ''}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {ev.htmlLink && /^https?:\/\//i.test(ev.htmlLink) && (
                            <a
                              href={ev.htmlLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--accent-gold)]"
                              title="Open in Google Calendar"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => requestDeleteEvent(ev)}
                            className="cursor-pointer rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                            title="Delete event"
                            aria-label="Delete event"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Drive Tab */}
            {tab === 'drive' && (
              <div className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadDrive(accessToken, driveSearch);
                  }}
                  className="flex flex-wrap gap-2 sm:flex-nowrap"
                >
                  <input
                    type="text"
                    value={driveSearch}
                    onChange={(e) => setDriveSearch(e.target.value)}
                    placeholder="Search Google Drive files..."
                    className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="cursor-pointer rounded-xl border border-[var(--border-strong)] bg-[var(--accent-gold-soft)] px-4 py-2 text-xs font-medium text-[var(--accent-gold)] whitespace-nowrap"
                  >
                    Search
                  </button>
                </form>

                {loading && files.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-xs text-[var(--text-muted)]">
                    Loading Google Drive files...
                  </div>
                ) : files.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-sm text-[var(--text-muted)]">
                    No matching Google Drive files found.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    {files.map((f) => (
                      <div key={f.id} className="flex flex-col gap-2.5 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                            {f.name}
                          </div>
                          <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {f.mimeType.replace('application/vnd.google-apps.', 'Google ')}
                            {f.modifiedTime
                              ? ` · Updated ${new Date(f.modifiedTime).toLocaleDateString()}`
                              : ''}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleAnalyzeDriveFile(f)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--accent-gold)] hover:border-[var(--border-strong)] hover:bg-[var(--accent-gold-soft)] whitespace-nowrap"
                          >
                            <MessageSquarePlus className="h-3.5 w-3.5" />
                            Analyze
                          </button>
                          {f.webViewLink && /^https?:\/\//i.test(f.webViewLink) && (
                            <a
                              href={f.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--accent-gold)]"
                              title="Open in Google Drive"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Mandatory Confirmation Dialog for Mutating Workspace Actions */}
      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
        >
          <button
            type="button"
            onClick={() => !confirmBusy && setConfirmAction(null)}
            className="absolute inset-0 cursor-pointer bg-black/75 backdrop-blur-sm"
            aria-label="Close confirmation dialog"
          />
          <div className="sv-fade-in relative z-10 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 text-[var(--text-primary)] shadow-2xl sm:p-6">
            <h3 className="font-[var(--font-display)] text-lg font-semibold text-[var(--accent-gold)]">
              {confirmAction.title}
            </h3>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              {confirmAction.description}
            </p>
            <div className="mt-4 space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-xs text-[var(--text-primary)]">
              {confirmAction.details.map((line, i) => (
                <div key={i} className="break-words">{line}</div>
              ))}
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmAction(null)}
                className="cursor-pointer rounded-xl px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={executeConfirmedAction}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60 ${
                  confirmAction.destructive
                    ? 'bg-[var(--danger)] text-white'
                    : 'sv-gold-btn'
                }`}
              >
                {confirmBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {confirmAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
