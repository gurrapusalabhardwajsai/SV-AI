import { useState } from 'react';
import {
  Accessibility,
  ArrowLeft,
  ArrowRight,
  Bell,
  Bookmark,
  Check,
  Download,
  Globe,
  HelpCircle,
  Info,
  Keyboard,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
  Palette,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  User,
  Volume2,
} from 'lucide-react';
import { changePasswordApi, logoutAllDevicesApi, updateProfileApi } from '../lib/api.ts';
import type {
  AppLanguage,
  AppPreferences,
  ChatWidthPref,
  Conversation,
  FontSizePref,
  ReasoningMode,
  ResponseStyle,
  ThemeMode,
  UserProfile,
  VoiceSettings,
} from '../types.ts';
import { DEFAULT_APP_PREFERENCES } from '../types.ts';
import { BrandMark } from './BrandMark.tsx';
import { MobileQrCard } from './MobileQrModal.tsx';

type SettingsSectionId =
  | 'appearance'
  | 'language'
  | 'personalization'
  | 'memory'
  | 'privacy'
  | 'notifications'
  | 'chat'
  | 'accessibility'
  | 'account'
  | 'security'
  | 'help'
  | 'about';

interface SettingsViewProps {
  user: UserProfile | null;
  guestName: string;
  theme: ThemeMode;
  preferences: AppPreferences;
  voiceSettings: VoiceSettings;
  availableVoices: SpeechSynthesisVoice[];
  ttsSupported: boolean;
  conversations: Conversation[];
  memoriesCount: number;
  defaultReasoningMode: ReasoningMode;
  sidebarCollapsed: boolean;
  onBack: () => void;
  onOpenMemory: () => void;
  onOpenAbout: () => void;
  onThemeChange: (theme: ThemeMode) => void;
  onPreferencesChange: (next: AppPreferences) => void;
  onVoiceSettingsChange: (next: VoiceSettings) => void;
  onDefaultReasoningModeChange: (mode: ReasoningMode) => void;
  onSidebarCollapsedChange: (collapsed: boolean) => void;
  onUserUpdated: (user: UserProfile) => void;
  onGuestNameChange: (name: string) => void;
  onClearHistory: () => Promise<void>;
  onClearMemories: () => Promise<void>;
  onResetLocalData: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onTestVoice: () => void;
  onNotify: (text: string, kind?: 'info' | 'err') => void;
}

const NAV_ITEMS: Array<{ id: SettingsSectionId; label: string; icon: typeof Palette }> = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'language', label: 'Language', icon: Globe },
  { id: 'personalization', label: 'Personalization', icon: SlidersHorizontal },
  { id: 'memory', label: 'Memory', icon: Bookmark },
  { id: 'privacy', label: 'Privacy', icon: Shield },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'chat', label: 'Chat & Voice', icon: MessageSquare },
  { id: 'accessibility', label: 'Accessibility', icon: Accessibility },
  { id: 'account', label: 'Account', icon: User },
  { id: 'security', label: 'Security', icon: Lock },
  { id: 'help', label: 'Help & Support', icon: HelpCircle },
  { id: 'about', label: 'About SV AI', icon: Info },
];

const THEME_OPTIONS: Array<{ id: ThemeMode; label: string; desc: string; swatch: string }> = [
  {
    id: 'obsidian',
    label: 'Obsidian Gold',
    desc: 'Official SV AI matte black (#080808) with metallic gold (#D4AF37)',
    swatch: 'bg-[#080808] border-[#d4af37]',
  },
  {
    id: 'royal',
    label: 'Royal Carbon',
    desc: 'Pure black canvas with champagne gold highlights',
    swatch: 'bg-[#050505] border-[#e5c65c]',
  },
  {
    id: 'ivory',
    label: 'Ivory Light',
    desc: 'Warm parchment canvas with antique gold accents',
    swatch: 'bg-[#faf8f3] border-[#9a7414]',
  },
];

const LANGUAGE_OPTIONS: Array<{ id: AppLanguage; label: string; native: string; micLang: string }> = [
  { id: 'en', label: 'English', native: 'English', micLang: 'en-US' },
  { id: 'te', label: 'Telugu', native: 'తెలుగు', micLang: 'te-IN' },
  { id: 'hi', label: 'Hindi', native: 'हिन्दी', micLang: 'hi-IN' },
  { id: 'ta', label: 'Tamil', native: 'தமிழ்', micLang: 'ta-IN' },
  { id: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ', micLang: 'kn-IN' },
  { id: 'es', label: 'Spanish', native: 'Español', micLang: 'en-US' },
  { id: 'fr', label: 'French', native: 'Français', micLang: 'en-US' },
];

const RESPONSE_STYLES: Array<{ id: ResponseStyle; label: string; desc: string }> = [
  { id: 'balanced', label: 'Balanced', desc: 'Clear, well-structured everyday answers' },
  { id: 'concise', label: 'Concise', desc: 'Direct and scannable with minimal fluff' },
  { id: 'detailed', label: 'Detailed', desc: 'Deep explanations, context, and examples' },
  { id: 'tutor', label: 'Patient Tutor', desc: 'Step-by-step teaching with simple analogies' },
  { id: 'professional', label: 'Professional', desc: 'Crisp executive clarity for work & reports' },
];

const DEFAULT_MODES: Array<{ id: ReasoningMode; label: string; desc: string }> = [
  { id: 'fast', label: 'Fast', desc: 'Quick everyday responses' },
  { id: 'balanced', label: 'Balanced', desc: 'Speed and clarity' },
  { id: 'deep', label: 'Deep', desc: 'Detailed multi-step reasoning' },
  { id: 'forecast', label: 'Forecast', desc: 'Scenario & risk analysis' },
];

const FONT_SIZES: Array<{ id: FontSizePref; label: string; sample: string }> = [
  { id: 'small', label: 'Compact', sample: '14.5px base' },
  { id: 'normal', label: 'Standard', sample: '16px base' },
  { id: 'large', label: 'Large', sample: '17.5px base' },
];

const CHAT_WIDTHS: Array<{ id: ChatWidthPref; label: string; desc: string }> = [
  { id: 'compact', label: 'Focused', desc: 'Tight reading line (672px)' },
  { id: 'comfortable', label: 'Comfortable', desc: 'Balanced width (768px)' },
  { id: 'wide', label: 'Wide', desc: 'Extra room for code & tables (928px)' },
];

const RECOGNITION_LANGS = [
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-IN', label: 'English (India)' },
  { value: 'te-IN', label: 'Telugu (India)' },
  { value: 'hi-IN', label: 'Hindi (India)' },
  { value: 'ta-IN', label: 'Tamil (India)' },
  { value: 'kn-IN', label: 'Kannada (India)' },
];

function ToggleRow({
  id,
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 sm:items-center">
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <div className="text-sm font-medium text-[var(--text-primary)]">{label}</div>
        <div className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">{description}</div>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        disabled={disabled}
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:mt-0 ${
          checked
            ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 rounded-full transition-transform ${
            checked
              ? 'translate-x-6 bg-[var(--accent-gold-text)]'
              : 'translate-x-1 bg-[var(--text-muted)]'
          }`}
        />
      </button>
    </div>
  );
}

function PanelHeader({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Palette;
  title: string;
  description: string;
}) {
  return (
    <div className="border-b border-[var(--border-subtle)] pb-4">
      <h2 className="flex items-center gap-2.5 text-lg font-semibold text-[var(--accent-gold)] sm:text-xl">
        <Icon className="h-5 w-5 shrink-0" />
        <span>{title}</span>
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
        {description}
      </p>
    </div>
  );
}

export function SettingsView({
  user,
  guestName,
  theme,
  preferences,
  voiceSettings,
  availableVoices,
  ttsSupported,
  conversations,
  memoriesCount,
  defaultReasoningMode,
  sidebarCollapsed,
  onBack,
  onOpenMemory,
  onOpenAbout,
  onThemeChange,
  onPreferencesChange,
  onVoiceSettingsChange,
  onDefaultReasoningModeChange,
  onSidebarCollapsedChange,
  onUserUpdated,
  onGuestNameChange,
  onClearHistory,
  onClearMemories,
  onResetLocalData,
  onOpenAuth,
  onLogout,
  onTestVoice,
  onNotify,
}: SettingsViewProps) {
  const [activeSection, setActiveSection] = useState<SettingsSectionId>('appearance');

  const [nameInput, setNameInput] = useState(user?.name || guestName);
  const [bioInput, setBioInput] = useState(user?.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatus, setProfileStatus] = useState<string | null>(null);

  const [customInput, setCustomInput] = useState(preferences.customInstructions);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);
  const [pwdStatus, setPwdStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  const [confirmClearChats, setConfirmClearChats] = useState(false);
  const [confirmClearMems, setConfirmClearMems] = useState(false);
  const [confirmResetLocal, setConfirmResetLocal] = useState(false);
  const [clearing, setClearing] = useState(false);

  const messageCount = conversations.reduce((sum, c) => sum + c.messages.length, 0);
  const browserNotifSupported = typeof window !== 'undefined' && 'Notification' in window;
  const browserNotifPermission = browserNotifSupported ? Notification.permission : 'denied';

  const updatePref = <K extends keyof AppPreferences>(key: K, value: AppPreferences[K]) => {
    onPreferencesChange({ ...preferences, [key]: value });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileStatus(null);
    if (!user) {
      onGuestNameChange(nameInput);
      setProfileStatus('Display name saved in this browser.');
      onNotify('Display name saved.');
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await updateProfileApi({
        name: nameInput.trim(),
        bio: bioInput.trim(),
      });
      onUserUpdated(updated);
      setProfileStatus('Profile updated.');
      onNotify('Profile saved to your account.');
    } catch (err) {
      setProfileStatus((err as Error).message || 'Could not save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveCustomInstructions = () => {
    updatePref('customInstructions', customInput.trim().slice(0, 600));
    onNotify('Response preferences saved.');
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdStatus(null);
    if (newPassword !== confirmNewPassword) {
      setPwdStatus({ kind: 'err', text: 'New passwords do not match.' });
      return;
    }
    setChangingPwd(true);
    try {
      await changePasswordApi({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwdStatus({ kind: 'ok', text: 'Password updated and older sessions signed out.' });
      onNotify('Password updated.');
    } catch (err) {
      setPwdStatus({
        kind: 'err',
        text: (err as Error).message || 'Unable to update password.',
      });
    } finally {
      setChangingPwd(false);
    }
  };

  const handleLogoutAllDevices = async () => {
    setLoggingOutAll(true);
    try {
      await logoutAllDevicesApi();
      onLogout();
      onNotify('Signed out from all active sessions.');
    } catch {
      onNotify('Could not sign out all sessions.', 'err');
    } finally {
      setLoggingOutAll(false);
    }
  };

  const handleToggleBrowserNotifications = async (next: boolean) => {
    if (!next) {
      updatePref('browserNotifications', false);
      return;
    }
    if (!browserNotifSupported) {
      onNotify('Browser notifications are not supported on this device.', 'err');
      return;
    }
    if (Notification.permission === 'granted') {
      updatePref('browserNotifications', true);
      onNotify('Browser notifications enabled.');
      return;
    }
    if (Notification.permission === 'denied') {
      onNotify('Notifications are blocked in your browser site settings.', 'err');
      return;
    }
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      updatePref('browserNotifications', true);
      onNotify('Browser notifications enabled.');
    } else {
      updatePref('browserNotifications', false);
      onNotify('Notification permission was not granted.', 'err');
    }
  };

  const handleExportChats = () => {
    const payload = JSON.stringify(
      {
        platform: 'SV AI (Sri Venkateswara Artificial Intelligence)',
        exportedAt: new Date().toISOString(),
        conversations: conversations.map((c) => ({
          id: c.id,
          title: c.title,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
          messages: c.messages.map((m) => ({
            role: m.role,
            content: m.content,
            createdAt: m.createdAt,
            sources: m.sources,
            attachments: m.attachments?.map((a) => ({
              name: a.name,
              mimeType: a.mimeType,
              size: a.size,
            })),
          })),
        })),
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sv-ai-chats-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Conversation export downloaded.');
  };

  const handleConfirmClearChats = async () => {
    setClearing(true);
    try {
      await onClearHistory();
      setConfirmClearChats(false);
    } finally {
      setClearing(false);
    }
  };

  const handleConfirmClearMemories = async () => {
    setClearing(true);
    try {
      await onClearMemories();
      setConfirmClearMems(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="sv-fade-in h-full w-full overflow-y-auto bg-[var(--bg-canvas)]">
      <div className="mx-auto max-w-6xl px-4 py-5 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-7 lg:px-8">
        {/* Top Header */}
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4 sm:mb-6">
          <div className="min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="mb-2 inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg pr-2 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--accent-gold)]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to chat
            </button>
            <h1 className="font-[var(--font-display)] text-2xl font-semibold tracking-wide text-[var(--text-primary)] sm:text-3xl">
              Settings
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)] sm:text-sm">
              Manage appearance, language, personalization, privacy, accessibility, and account preferences.
            </p>
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            {user ? 'Synced to your account' : 'Saved in this browser'}
          </div>
        </div>

        {/* Mobile / Tablet horizontal scrollable category nav */}
        <div
          role="tablist"
          aria-label="Settings sections"
          className="mb-5 flex gap-1.5 overflow-x-auto pb-1.5 lg:hidden"
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSection(id)}
                className={`inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] font-semibold'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {label}
              </button>
            );
          })}
        </div>

        {/* Desktop Dashboard Layout: Sticky Sidebar + Content Card */}
        <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
          <nav
            aria-label="Settings categories"
            className="hidden lg:sticky lg:top-6 lg:block lg:rounded-2xl lg:border lg:border-[var(--border-subtle)] lg:bg-[var(--bg-sidebar)] lg:p-2"
          >
            <div className="space-y-0.5">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = activeSection === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setActiveSection(id)}
                    className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                      active
                        ? 'border-[var(--border-strong)] bg-[var(--accent-gold-soft)] font-semibold text-[var(--accent-gold)]'
                        : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Active Panel */}
          <div className="min-w-0 space-y-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6 lg:p-7">
            {activeSection === 'appearance' && (
              <div className="space-y-6">
                <PanelHeader
                  icon={Palette}
                  title="Appearance"
                  description="Choose your SV AI color theme, desktop sidebar behavior, and reading width."
                />

                <div>
                  <div className="mb-3 text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                    Theme
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {THEME_OPTIONS.map((opt) => {
                      const active = theme === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onThemeChange(opt.id)}
                          className={`sv-card-hover flex cursor-pointer flex-col items-start gap-2.5 rounded-2xl border p-4 text-left ${
                            active
                              ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between">
                            <span className={`h-7 w-7 rounded-full border-2 ${opt.swatch}`} />
                            {active && <Check className="h-4 w-4 text-[var(--accent-gold)]" />}
                          </div>
                          <div>
                            <div className="text-sm font-semibold text-[var(--text-primary)]">
                              {opt.label}
                            </div>
                            <div className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                              {opt.desc}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-5">
                  <div className="mb-3 text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                    Conversation width
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    {CHAT_WIDTHS.map((w) => {
                      const active = preferences.chatWidth === w.id;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updatePref('chatWidth', w.id)}
                          className={`cursor-pointer rounded-xl border px-3.5 py-3 text-left transition-colors ${
                            active
                              ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <div
                            className={`text-sm font-semibold ${
                              active ? 'text-[var(--accent-gold)]' : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {w.label}
                          </div>
                          <div className="mt-0.5 text-xs text-[var(--text-muted)]">{w.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-5">
                  <ToggleRow
                    id="toggle-compact-sidebar"
                    label="Collapse desktop sidebar"
                    description="Keep the left navigation rail compact on laptops and desktops for a wider conversation canvas."
                    checked={sidebarCollapsed}
                    onChange={onSidebarCollapsedChange}
                  />
                </div>
              </div>
            )}

            {activeSection === 'language' && (
              <div className="space-y-6">
                <PanelHeader
                  icon={Globe}
                  title="Language"
                  description="Choose the default language SV AI replies in and configure speech input recognition."
                />

                <div>
                  <div className="mb-3 text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                    Preferred AI response language
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {LANGUAGE_OPTIONS.map((lang) => {
                      const active = preferences.language === lang.id;
                      return (
                        <button
                          key={lang.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            updatePref('language', lang.id);
                            onVoiceSettingsChange({
                              ...voiceSettings,
                              recognitionLang: lang.micLang,
                            });
                            onNotify(`Response language set to ${lang.label}.`);
                          }}
                          className={`flex min-h-[56px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                            active
                              ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <div>
                            <div
                              className={`text-sm font-semibold ${
                                active ? 'text-[var(--accent-gold)]' : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {lang.label}
                            </div>
                            <div className="text-xs text-[var(--text-muted)]">{lang.native}</div>
                          </div>
                          {active && <Check className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-5">
                  <label
                    htmlFor="lang-mic-select"
                    className="mb-2 block text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase"
                  >
                    Voice microphone language
                  </label>
                  <select
                    id="lang-mic-select"
                    value={voiceSettings.recognitionLang}
                    onChange={(e) =>
                      onVoiceSettingsChange({ ...voiceSettings, recognitionLang: e.target.value })
                    }
                    className="min-h-[44px] w-full max-w-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
                  >
                    {RECOGNITION_LANGS.map((lang) => (
                      <option key={lang.value} value={lang.value}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {activeSection === 'personalization' && (
              <div className="space-y-6">
                <PanelHeader
                  icon={SlidersHorizontal}
                  title="Personalization"
                  description="Tailor how SV AI writes, explains, and addresses you across conversations."
                />

                <div>
                  <div className="mb-3 text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                    Response style
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {RESPONSE_STYLES.map((st) => {
                      const active = preferences.responseStyle === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            updatePref('responseStyle', st.id);
                            onNotify(`Response style set to ${st.label}.`);
                          }}
                          className={`cursor-pointer rounded-xl border px-3.5 py-3 text-left transition-colors ${
                            active
                              ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <div
                            className={`text-sm font-semibold ${
                              active ? 'text-[var(--accent-gold)]' : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {st.label}
                          </div>
                          <div className="mt-0.5 text-xs text-[var(--text-muted)]">{st.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
                  <label
                    htmlFor="settings-custom-instructions"
                    className="block text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase"
                  >
                    Custom instructions for SV AI
                  </label>
                  <textarea
                    id="settings-custom-instructions"
                    rows={3}
                    maxLength={600}
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder="Example: Always show Python examples before theory, explain like a mentor, and highlight key exam points."
                    className="w-full resize-y rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-gold)] focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-[var(--text-muted)] tabular-nums">
                      {customInput.length} / 600 characters
                    </span>
                    <button
                      type="button"
                      onClick={handleSaveCustomInstructions}
                      className="sv-gold-btn inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
                    >
                      Save preferences
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'memory' && (
              <div className="space-y-6">
                <PanelHeader
                  icon={Bookmark}
                  title="Memory"
                  description="Control whether SV AI uses your saved notes and facts to personalize replies."
                />

                <ToggleRow
                  id="toggle-memory-enabled"
                  label="Use saved memories in chat"
                  description="When enabled, SV AI quietly references the facts and preferences you saved in Memory. Turn off anytime for fresh, unpersonalized replies."
                  checked={preferences.memoryEnabled}
                  onChange={(val) => {
                    updatePref('memoryEnabled', val);
                    onNotify(val ? 'Memory enabled.' : 'Memory paused.');
                  }}
                />

                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                  <div className="text-sm text-[var(--text-secondary)]">
                    <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                      {memoriesCount}
                    </span>{' '}
                    saved memor{memoriesCount === 1 ? 'y' : 'ies'} stored{' '}
                    {user ? 'in your private account' : 'in this browser'}.
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onOpenMemory}
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--accent-gold)] transition-colors hover:bg-[var(--accent-gold-soft)]"
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                      Manage memories
                    </button>

                    {confirmClearMems ? (
                      <div className="flex items-center gap-1.5 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-2 py-1">
                        <button
                          type="button"
                          disabled={clearing}
                          onClick={handleConfirmClearMemories}
                          className="min-h-[34px] cursor-pointer rounded-lg bg-[var(--danger)] px-2.5 py-1 text-xs font-semibold text-white"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearMems(false)}
                          className="min-h-[34px] cursor-pointer px-2 text-xs text-[var(--text-secondary)]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={memoriesCount === 0}
                        onClick={() => setConfirmClearMems(true)}
                        className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--danger)]/40 px-3.5 py-2 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Clear all
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'privacy' && (
              <div className="space-y-6">
                <PanelHeader
                  icon={Shield}
                  title="Privacy"
                  description="Review how your data is stored and manage exports or deletion anytime."
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      Server-side AI keys
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                      API credentials stay strictly on the server and are never exposed to the browser.
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      Scoped account storage
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                      Signed-in chats, Future Mirror decisions, and memories are isolated per user ID.
                    </p>
                  </div>
                </div>

                <div className="space-y-4 border-t border-[var(--border-subtle)] pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-[var(--text-primary)]">
                        Export conversation history
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        Download all {conversations.length} conversations ({messageCount} messages) as JSON.
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={conversations.length === 0}
                      onClick={handleExportChats}
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--accent-gold)] hover:bg-[var(--accent-gold-soft)] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export JSON
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                    <div>
                      <div className="text-sm font-medium text-[var(--text-primary)]">
                        Delete all Normal Chat history
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        Permanently removes your {conversations.length} saved Normal Chat threads.
                      </div>
                    </div>
                    {confirmClearChats ? (
                      <div className="flex items-center gap-1.5 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-2 py-1">
                        <button
                          type="button"
                          disabled={clearing}
                          onClick={handleConfirmClearChats}
                          className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg bg-[var(--danger)] px-2.5 py-1 text-xs font-semibold text-white"
                        >
                          {clearing && <Loader2 className="h-3 w-3 animate-spin" />}
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearChats(false)}
                          className="min-h-[34px] cursor-pointer px-2 text-xs text-[var(--text-secondary)]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={conversations.length === 0}
                        onClick={() => setConfirmClearChats(true)}
                        className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--danger)]/40 px-3.5 py-2 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Clear chats
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                    <div>
                      <div className="text-sm font-medium text-[var(--text-primary)]">
                        Reset local browser data &amp; preferences
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        Clears guest chats, local memories, and resets preferences on this device to defaults.
                      </div>
                    </div>
                    {confirmResetLocal ? (
                      <div className="flex items-center gap-1.5 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-2 py-1">
                        <button
                          type="button"
                          onClick={() => {
                            onResetLocalData();
                            setCustomInput(DEFAULT_APP_PREFERENCES.customInstructions);
                            setConfirmResetLocal(false);
                          }}
                          className="min-h-[34px] cursor-pointer rounded-lg bg-[var(--danger)] px-2.5 py-1 text-xs font-semibold text-white"
                        >
                          Reset now
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetLocal(false)}
                          className="min-h-[34px] cursor-pointer px-2 text-xs text-[var(--text-secondary)]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmResetLocal(true)}
                        className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--danger)]/40 hover:text-[var(--danger)]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset local data
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'notifications' && (
              <div className="space-y-6">
                <PanelHeader
                  icon={Bell}
                  title="Notifications"
                  description="Choose how SV AI lets you know about errors, completed responses, and updates."
                />

                <div className="space-y-5">
                  <ToggleRow
                    id="toggle-in-app-alerts"
                    label="In-app feedback alerts"
                    description="Show brief confirmation and error messages inside the workspace."
                    checked={preferences.notificationsEnabled}
                    onChange={(val) => updatePref('notificationsEnabled', val)}
                  />

                  <div className="border-t border-[var(--border-subtle)] pt-5">
                    <ToggleRow
                      id="toggle-sound-complete"
                      label="Subtle chime when AI finishes"
                      description="Play a gentle tone when a long response finishes generating."
                      checked={preferences.soundOnComplete}
                      onChange={(val) => updatePref('soundOnComplete', val)}
                    />
                  </div>

                  <div className="border-t border-[var(--border-subtle)] pt-5">
                    <ToggleRow
                      id="toggle-browser-notif"
                      label="Browser desktop notifications"
                      description={
                        !browserNotifSupported
                          ? 'Your current browser does not support desktop notifications.'
                          : browserNotifPermission === 'denied'
                            ? 'Blocked in browser site settings. Allow notifications for this site to enable.'
                            : 'Notify you when a response finishes while this tab is in the background.'
                      }
                      checked={preferences.browserNotifications && browserNotifPermission === 'granted'}
                      disabled={!browserNotifSupported || browserNotifPermission === 'denied'}
                      onChange={(val) => void handleToggleBrowserNotifications(val)}
                    />
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'chat' && (
              <div className="space-y-6">
                <PanelHeader
                  icon={MessageSquare}
                  title="Chat & Voice"
                  description="Configure sending shortcuts, message timestamps, default reasoning mode, and voice controls."
                />

                <div className="space-y-5">
                  <ToggleRow
                    id="toggle-enter-to-send"
                    label="Enter key sends message"
                    description="When off, pressing Enter inserts a new line and Ctrl/Cmd + Enter (or the Send button) sends."
                    checked={preferences.enterToSend}
                    onChange={(val) => updatePref('enterToSend', val)}
                  />

                  <div className="border-t border-[var(--border-subtle)] pt-5">
                    <ToggleRow
                      id="toggle-show-timestamps"
                      label="Show message timestamps"
                      description="Display the local time next to messages inside conversations."
                      checked={preferences.showTimestamps}
                      onChange={(val) => updatePref('showTimestamps', val)}
                    />
                  </div>

                  <div className="border-t border-[var(--border-subtle)] pt-5">
                    <div className="mb-3 text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                      Default AI reasoning mode
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                      {DEFAULT_MODES.map((m) => {
                        const active = defaultReasoningMode === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onDefaultReasoningModeChange(m.id)}
                            className={`cursor-pointer rounded-xl border px-3 py-2.5 text-left transition-colors ${
                              active
                                ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            <div
                              className={`text-xs font-semibold ${
                                active ? 'text-[var(--accent-gold)]' : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {m.label}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{m.desc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-4 border-t border-[var(--border-subtle)] pt-5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-gold)]">
                      <Volume2 className="h-4 w-4" />
                      Voice playback &amp; speech input
                    </div>

                    <ToggleRow
                      id="toggle-auto-speak"
                      label="Auto-speak AI responses"
                      description="Automatically read finished answers aloud using browser text-to-speech."
                      checked={voiceSettings.autoSpeak}
                      onChange={(val) =>
                        onVoiceSettingsChange({ ...voiceSettings, autoSpeak: val })
                      }
                    />

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="voice-select"
                          className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                        >
                          Spoken voice
                        </label>
                        <select
                          id="voice-select"
                          disabled={!ttsSupported}
                          value={voiceSettings.voiceURI}
                          onChange={(e) =>
                            onVoiceSettingsChange({ ...voiceSettings, voiceURI: e.target.value })
                          }
                          className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none disabled:opacity-50"
                        >
                          <option value="">System default voice</option>
                          {availableVoices.map((v) => (
                            <option key={v.voiceURI} value={v.voiceURI}>
                              {v.name} ({v.lang})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <div className="mb-1.5 flex items-center justify-between text-xs">
                            <label htmlFor="voice-rate" className="text-[var(--text-secondary)]">
                              Speed
                            </label>
                            <span className="font-mono text-[var(--text-muted)] tabular-nums">
                              {voiceSettings.rate.toFixed(1)}×
                            </span>
                          </div>
                          <input
                            id="voice-rate"
                            type="range"
                            min={0.6}
                            max={1.8}
                            step={0.1}
                            value={voiceSettings.rate}
                            onChange={(e) =>
                              onVoiceSettingsChange({
                                ...voiceSettings,
                                rate: Number(e.target.value),
                              })
                            }
                            className="w-full accent-[var(--accent-gold)]"
                          />
                        </div>

                        <div>
                          <div className="mb-1.5 flex items-center justify-between text-xs">
                            <label htmlFor="voice-pitch" className="text-[var(--text-secondary)]">
                              Pitch
                            </label>
                            <span className="font-mono text-[var(--text-muted)] tabular-nums">
                              {voiceSettings.pitch.toFixed(1)}
                            </span>
                          </div>
                          <input
                            id="voice-pitch"
                            type="range"
                            min={0.7}
                            max={1.4}
                            step={0.1}
                            value={voiceSettings.pitch}
                            onChange={(e) =>
                              onVoiceSettingsChange({
                                ...voiceSettings,
                                pitch: Number(e.target.value),
                              })
                            }
                            className="w-full accent-[var(--accent-gold)]"
                          />
                        </div>
                      </div>
                    </div>

                    {ttsSupported && (
                      <button
                        type="button"
                        onClick={onTestVoice}
                        className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--accent-gold)] hover:bg-[var(--accent-gold-soft)]"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        Test voice output
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'accessibility' && (
              <div className="space-y-6">
                <PanelHeader
                  icon={Accessibility}
                  title="Accessibility"
                  description="Adjust text scaling, contrast, and motion for comfortable reading on every screen."
                />

                <div>
                  <div className="mb-3 text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                    Text size
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    {FONT_SIZES.map((sz) => {
                      const active = preferences.fontSize === sz.id;
                      return (
                        <button
                          key={sz.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updatePref('fontSize', sz.id)}
                          className={`cursor-pointer rounded-xl border px-4 py-3 text-left transition-colors ${
                            active
                              ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <div
                            className={`font-semibold ${
                              sz.id === 'small' ? 'text-xs' : sz.id === 'large' ? 'text-base' : 'text-sm'
                            } ${active ? 'text-[var(--accent-gold)]' : 'text-[var(--text-primary)]'}`}
                          >
                            {sz.label}
                          </div>
                          <div className="mt-0.5 text-xs text-[var(--text-muted)]">{sz.sample}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-5 border-t border-[var(--border-subtle)] pt-5">
                  <ToggleRow
                    id="toggle-high-contrast"
                    label="Enhanced contrast"
                    description="Strengthen border visibility and secondary text contrast for easier reading."
                    checked={preferences.highContrast}
                    onChange={(val) => updatePref('highContrast', val)}
                  />
                  <div className="border-t border-[var(--border-subtle)] pt-5">
                    <ToggleRow
                      id="toggle-reduce-motion"
                      label="Reduce motion"
                      description="Minimize animations and transitions across drawers, dialogs, and messages."
                      checked={preferences.reduceMotion}
                      onChange={(val) => updatePref('reduceMotion', val)}
                    />
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'account' && (
              <div className="space-y-6">
                <PanelHeader
                  icon={User}
                  title="Account"
                  description="Manage your profile details, session status, and mobile device pairing."
                />

                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="settings-name"
                        className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Display name
                      </label>
                      <input
                        id="settings-name"
                        type="text"
                        required
                        minLength={2}
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">
                        Email
                      </div>
                      <div className="flex min-h-[44px] items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-muted)]">
                        <span className="truncate">{user ? user.email : 'Guest mode (not signed in)'}</span>
                      </div>
                    </div>
                  </div>

                  {user && (
                    <div>
                      <label
                        htmlFor="settings-bio"
                        className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Bio / focus area
                      </label>
                      <textarea
                        id="settings-bio"
                        rows={2}
                        maxLength={280}
                        value={bioInput}
                        onChange={(e) => setBioInput(e.target.value)}
                        placeholder="Optional note about your studies, work, or goals..."
                        className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-gold)] focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-[var(--accent-gold)]">{profileStatus}</div>
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="sv-gold-btn inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60"
                    >
                      {savingProfile && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Save profile
                    </button>
                  </div>
                </form>

                <div className="border-t border-[var(--border-subtle)] pt-5">
                  {user ? (
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-medium text-[var(--text-primary)]">
                          Signed in on this device
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          Your chats, memories, and preferences sync to your SV AI account.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onLogout}
                        className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--danger)]/40 px-4 py-2 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                      >
                        <LogOut className="h-4 w-4" />
                        Log out
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-medium text-[var(--text-primary)]">
                          You are using Guest mode
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          Sign in or create an account to keep your history and settings synced across devices.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="sv-gold-btn inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                      >
                        <LogIn className="h-4 w-4" />
                        Sign in / Sign up
                      </button>
                    </div>
                  )}
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-5">
                  <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--accent-gold)]">
                    <Smartphone className="h-4 w-4" />
                    Open SV AI on mobile
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                    <MobileQrCard />
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'security' && (
              <div className="space-y-6">
                <PanelHeader
                  icon={Lock}
                  title="Security"
                  description="Manage your password, active sessions, and account protection settings."
                />

                {user ? (
                  <>
                    <form onSubmit={handlePasswordChange} className="space-y-4">
                      <div className="text-sm font-semibold text-[var(--text-primary)]">
                        Change password
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <input
                          type="password"
                          required
                          autoComplete="current-password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder="Current password"
                          aria-label="Current password"
                          className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-gold)] focus:outline-none"
                        />
                        <input
                          type="password"
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="New password (min 8 chars)"
                          aria-label="New password"
                          className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-gold)] focus:outline-none"
                        />
                        <input
                          type="password"
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          placeholder="Confirm new password"
                          aria-label="Confirm new password"
                          className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-gold)] focus:outline-none sm:col-span-2 lg:col-span-1"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs">
                          {pwdStatus && (
                            <span
                              className={
                                pwdStatus.kind === 'ok'
                                  ? 'text-[var(--accent-gold)]'
                                  : 'text-[var(--danger)]'
                              }
                            >
                              {pwdStatus.text}
                            </span>
                          )}
                        </div>
                        <button
                          type="submit"
                          disabled={changingPwd}
                          className="sv-gold-btn inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60"
                        >
                          {changingPwd && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          Update password
                        </button>
                      </div>
                    </form>

                    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-5">
                      <div>
                        <div className="text-sm font-medium text-[var(--text-primary)]">
                          Sign out of all devices
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          Revokes every active session token associated with your account immediately.
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={loggingOutAll}
                        onClick={handleLogoutAllDevices}
                        className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--danger)]/40 px-4 py-2 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] disabled:opacity-60"
                      >
                        {loggingOutAll ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <LogOut className="h-3.5 w-3.5" />
                        )}
                        Sign out everywhere
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5">
                    <div className="text-sm font-medium text-[var(--text-primary)]">
                      Sign in to manage password &amp; sessions
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                      Accounts are protected with salted scrypt password hashing, signed httpOnly session cookies, and rate limiting.
                    </p>
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="sv-gold-btn mt-4 inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                    >
                      <LogIn className="h-4 w-4" />
                      Sign in / Sign up
                    </button>
                  </div>
                )}

                <ul className="space-y-2 border-t border-[var(--border-subtle)] pt-5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <li>
                    <strong className="text-[var(--text-primary)]">Password hashing:</strong> Node scrypt with unique per-user random salt.
                  </li>
                  <li>
                    <strong className="text-[var(--text-primary)]">Sessions:</strong> HttpOnly cookie + SHA-256 hashed server-side session tokens.
                  </li>
                  <li>
                    <strong className="text-[var(--text-primary)]">Connected Google Apps:</strong> OAuth tokens stay strictly in memory and clear on sign-out.
                  </li>
                </ul>
              </div>
            )}

            {activeSection === 'help' && (
              <div className="space-y-6">
                <PanelHeader
                  icon={HelpCircle}
                  title="Help & Support"
                  description="Quick answers, keyboard shortcuts, and guidance for getting the most out of SV AI."
                />

                <div>
                  <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                    <Keyboard className="h-3.5 w-3.5" />
                    Keyboard shortcuts
                  </div>
                  <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)]">
                    <table className="w-full text-left text-xs">
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        <tr className="bg-[var(--bg-canvas)]">
                          <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">Send message</td>
                          <td className="px-4 py-2.5 text-right font-mono text-[var(--accent-gold)]">
                            {preferences.enterToSend ? 'Enter' : 'Ctrl / Cmd + Enter'}
                          </td>
                        </tr>
                        <tr className="bg-[var(--bg-canvas)]">
                          <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">New line in composer</td>
                          <td className="px-4 py-2.5 text-right font-mono text-[var(--accent-gold)]">
                            {preferences.enterToSend ? 'Shift + Enter' : 'Enter'}
                          </td>
                        </tr>
                        <tr className="bg-[var(--bg-canvas)]">
                          <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">Close menu / modal</td>
                          <td className="px-4 py-2.5 text-right font-mono text-[var(--accent-gold)]">
                            Esc
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                    <div className="text-sm font-medium text-[var(--text-primary)]">
                      Why are my guest chats not on another device?
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                      Guest mode stores history strictly in your current browser. Sign in to sync Normal Chat, SV Future Mirror, Memory, and Settings to your private account.
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                    <div className="text-sm font-medium text-[var(--text-primary)]">
                      What files can I attach in Normal Chat?
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                      PDF, Word (DOC/DOCX), Excel/CSV spreadsheets, plain text, code files, and images (PNG/JPG/WEBP/GIF) up to 15 MB for reading and analysis.
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                    <div className="text-sm font-medium text-[var(--text-primary)]">
                      What is SV Future Mirror?
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                      A separate workspace dedicated to exploring future scenarios (Best / Most Likely / Risk), comparing decisions, building action plans, and tracking progress.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'about' && (
              <div className="space-y-6">
                <PanelHeader
                  icon={Info}
                  title="About SV AI"
                  description="Sri Venkateswara Artificial Intelligence — created by GURRAPUSALA BHARADWAJ SAI."
                />

                <div className="flex flex-col items-start gap-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-5 sm:flex-row sm:items-center">
                  <BrandMark size="lg" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h3 className="font-[var(--font-display)] text-lg font-semibold tracking-wider text-[var(--accent-gold)]">
                      SV AI
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                      An intelligent AI platform bringing everyday learning, coding, document analysis, voice assistance, and SV Future Mirror decision planning together in one calm black-and-gold workspace.
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Founder &amp; Creator:{' '}
                      <span className="font-semibold text-[var(--text-primary)]">
                        GURRAPUSALA BHARADWAJ SAI
                      </span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenAbout}
                  className="sv-gold-btn inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold tracking-wide"
                >
                  Open full About SV AI page
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
