"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowsClockwise, Check, CheckCircle, Copy, CreditCard, DeviceMobile, Key, Lock, Password, Plus, Question, TerminalWindow, X } from "@phosphor-icons/react";
import { workspacePath } from "@/lib/dashboard/cluster-config";
import { getServerThemeSnapshot, readThemeSnapshot, setThemePreference, subscribeTheme, type ThemePreference } from "@/lib/dashboard/theme";
import { useDashboard } from "./dashboard-shell";
import { workspaceNavigation } from "./workspace-navigation";
import NavigationIcon from "./navigation-icon";
import workspaceStyles from "./cluster-workspace.module.css";
import motion from "./navigation-motion.module.css";
import styles from "./account-settings.module.css";

type AccountTab = "preferences" | "security" | "tokens" | "notifications" | "billing" | "activity";
type PaymentMethodType = "card" | "paypal" | "gcash" | "gpay";
const VALID_TABS: AccountTab[] = ["preferences", "security", "tokens", "notifications", "billing", "activity"];

function PaymentLogo({ type }: { type: PaymentMethodType }) {
  if (type === "card") {
    return (
      <svg width="38" height="16" viewBox="0 0 38 16" fill="none" aria-hidden="true">
        <rect x="0.5" y="1" width="18" height="14" rx="2" fill="#1A1F71" />
        <text x="9.5" y="10.2" textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontSize="6" fontWeight="800" fontStyle="italic" letterSpacing="-0.2" fill="#FFFFFF">VISA</text>
        <circle cx="25.5" cy="8" r="5" fill="#EB001B" />
        <circle cx="31.5" cy="8" r="5" fill="#F79E1B" fillOpacity="0.9" />
      </svg>
    );
  }
  if (type === "paypal") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M7.8 4h6.4c2.8 0 4.4 1.4 4 4.2-.4 3-2.6 4.8-5.6 4.8H10.3l-.9 5.6H6.2L7.8 4z" fill="#003087" />
        <path d="M10.4 8.2h5.2c2.3 0 3.7 1.2 3.3 3.6-.4 2.5-2.2 4.2-4.8 4.2h-2.1l-.8 4.8H8.4l2-12.6z" fill="#0070BA" fillOpacity="0.92" />
      </svg>
    );
  }
  if (type === "gcash") {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="1" y="1" width="22" height="22" rx="6" fill="#007DFE" />
        <path d="M13.3 11.4H9.9v1.7h1.6c-.3.9-1 1.5-2 1.5-1.3 0-2.3-1-2.3-2.6s1-2.6 2.3-2.6c.8 0 1.4.3 1.8.8l1.2-1.2C11.8 8.2 10.7 7.8 9.5 7.8c-2.3 0-4 1.8-4 4.2s1.7 4.2 4 4.2c2.2 0 3.8-1.5 3.8-4v-.8z" fill="#FFFFFF" />
        <path d="M15.2 9.4a3.6 3.6 0 0 1 0 5.2" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M17.3 7.8a5.8 5.8 0 0 1 0 8.4" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="28" height="16" viewBox="0 0 28 16" fill="none" aria-hidden="true">
      <path d="M11.2 8.2c0-.4 0-.8-.1-1.1H6.8v2h2.5c-.1.6-.5 1.1-1 1.4v1.2h1.6c.9-.9 1.3-2.1 1.3-3.5z" fill="#4285F4" />
      <path d="M6.8 12.7c1.3 0 2.3-.4 3.1-1.1l-1.6-1.2c-.4.3-.9.4-1.5.4-1.1 0-2.1-.8-2.4-1.8H2.8v1.2c.8 1.5 2.3 2.5 4 2.5z" fill="#34A853" />
      <path d="M4.4 9c-.1-.3-.1-.7-.1-1s0-.7.1-1V5.8H2.8c-.3.7-.5 1.4-.5 2.2s.2 1.5.5 2.2L4.4 9z" fill="#FBBC05" />
      <path d="M6.8 5.2c.7 0 1.3.2 1.8.7l1.3-1.3C9.1 3.8 8 3.3 6.8 3.3c-1.7 0-3.2 1-4 2.5L4.4 7c.3-1 1.3-1.8 2.4-1.8z" fill="#EA4335" />
      <text x="13" y="10.8" fontFamily="Inter, sans-serif" fontSize="6.5" fontWeight="600" fill="#5F6368">Pay</text>
    </svg>
  );
}

const SHORTCUTS = [
  { id: "cmd", label: "Open command menu", keys: "Ctrl K" },
  { id: "inspector", label: "Toggle topology inspector", keys: "Ctrl I" },
  { id: "sql", label: "Toggle inline SQL workspace", keys: "Ctrl E" },
  { id: "md", label: "Copy results as Markdown", keys: "Ctrl ⇧ M" },
  { id: "json", label: "Copy results as JSON", keys: "Ctrl ⇧ J" },
  { id: "csv-copy", label: "Copy results as CSV", keys: "Ctrl ⇧ C" },
  { id: "csv-dl", label: "Download results as CSV", keys: "Ctrl ⇧ D" },
  { id: "connect", label: "Connect database", keys: "⇧ D" },
  { id: "new-cluster", label: "New cluster", keys: "⇧ N" },
  { id: "policy", label: "Create orchestration policy", keys: "⇧ P" },
  { id: "logs", label: "Refresh audit logs", keys: "⇧ R" },
];

export default function AccountSettingsPage({ userId }: { userId: string }) {
  const { drafts } = useDashboard();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") as AccountTab | null;
  const tab: AccountTab = rawTab && VALID_TABS.includes(rawTab) ? rawTab : "preferences";
  const addingPayment = tab === "billing" && searchParams.get("action") === "add-payment";
  const [sidebarExpanded, setSidebarExpanded] = useState(false);

  function selectTab(next: AccountTab, extra?: string) {
    router.replace(`/dashboard/${userId}/account?tab=${next}${extra ? `&${extra}` : ""}`, { scroll: false });
  }
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [primaryEmail, setPrimaryEmail] = useState("");
  const [username, setUsername] = useState(userId);
  const [profileSaved, setProfileSaved] = useState(false);

  const [tint, setTint] = useState(0);
  const [contrast, setContrast] = useState(23);
  const [brightness, setBrightness] = useState(100);
  const [layerContrast, setLayerContrast] = useState(100);
  const [sidebarBehavior, setSidebarBehavior] = useState("Expand on hover");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [requireMfaDestructive, setRequireMfaDestructive] = useState(true);
  const [sessionTimeout, setSessionTimeout] = useState("7 days");
  const [sessionsRevoked, setSessionsRevoked] = useState(false);

  const tokenModal = useRef<HTMLDialogElement>(null);
  const [cliCopied, setCliCopied] = useState(false);
  const [tokens, setTokens] = useState<{ name: string; prefix: string; scopes: string[]; lastUsed: string; expires: string }[]>([]);
  const [tokenName, setTokenName] = useState("");
  const [tokenExpiration, setTokenExpiration] = useState("30 days");
  const [scopeRead, setScopeRead] = useState(true);
  const [scopeWrite, setScopeWrite] = useState(false);

  const [notifPrimaryEmail, setNotifPrimaryEmail] = useState("");
  const [notifBackupEmail, setNotifBackupEmail] = useState("");
  const [notifSaved, setNotifSaved] = useState(false);
  const [digestCadence, setDigestCadence] = useState("Weekly on Monday");
  const [quietHours, setQuietHours] = useState(false);
  const [alertPrefs, setAlertPrefs] = useState({
    failoverEmail: true,
    failoverInApp: true,
    securityEmail: true,
    securityInApp: true,
    migrationEmail: false,
    migrationInApp: true,
    billingEmail: true,
    billingInApp: true,
  });

  const [billingEmail, setBillingEmail] = useState("");
  const [billingEntity, setBillingEntity] = useState("");
  const [billingCountry, setBillingCountry] = useState("United States");
  const [billingSaved, setBillingSaved] = useState(false);
  const [githubConnected, setGithubConnected] = useState(false);
  const [activityFilter, setActivityFilter] = useState("All events");

  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvc, setCardCvc] = useState("");
  const [paypalEmail, setPaypalEmail] = useState("");
  const [gcashNumber, setGcashNumber] = useState("");
  const [gcashName, setGcashName] = useState("");
  const [gpayEmail, setGpayEmail] = useState("");
  const [isBusinessPurchase, setIsBusinessPurchase] = useState(true);
  const [orgName, setOrgName] = useState("");
  const [billingRegion, setBillingRegion] = useState("Philippines");
  const [billingAddress, setBillingAddress] = useState("");
  const [taxIdType, setTaxIdType] = useState("Philippines - PH TIN");
  const [taxIdNumber, setTaxIdNumber] = useState("");
  const [setDefaultPayment, setSetDefaultPayment] = useState(true);
  const [useOrgPrimaryAddress, setUseOrgPrimaryAddress] = useState(true);
  const [savedPaymentLabel, setSavedPaymentLabel] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>("card");

  const cardDigits = cardNumber.replace(/\D/g, "");
  const detectedBrand = /^4/.test(cardDigits)
    ? "visa"
    : /^(5[1-5]|2(2[2-9]|[3-6]|7[01]|720))/.test(cardDigits)
    ? "mastercard"
    : "unknown";

  const PAYMENT_OPTIONS: { id: PaymentMethodType; title: string; subtitle: string }[] = [
    { id: "card", title: "Card", subtitle: "Visa / Mastercard" },
    { id: "paypal", title: "PayPal", subtitle: "PayPal account" },
    { id: "gcash", title: "GCash", subtitle: "PH e-wallet" },
    { id: "gpay", title: "Google Pay", subtitle: "Express wallet" },
  ];

  function handleSavePaymentMethod() {
    if (paymentMethod === "card") {
      const last4 = cardDigits.slice(-4) || "••••";
      const brandLabel = detectedBrand === "visa" ? "Visa" : detectedBrand === "mastercard" ? "Mastercard" : "Card";
      setSavedPaymentLabel(`${brandLabel} ending in ${last4}`);
    } else if (paymentMethod === "paypal") {
      setSavedPaymentLabel(paypalEmail ? `PayPal (${paypalEmail})` : "PayPal");
    } else if (paymentMethod === "gcash") {
      setSavedPaymentLabel(gcashNumber ? `GCash (+63 ${gcashNumber})` : "GCash");
    } else {
      setSavedPaymentLabel(gpayEmail ? `Google Pay (${gpayEmail})` : "Google Pay");
    }
    selectTab("billing");
  }

  function toggleAlertPref(key: keyof typeof alertPrefs) {
    setAlertPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function copyCliCommand() {
    try {
      await navigator.clipboard.writeText('pollybase auth login --token "$POLLYBASE_ACCESS_TOKEN"');
      setCliCopied(true);
      window.setTimeout(() => setCliCopied(false), 1800);
    } catch {
      setCliCopied(false);
    }
  }

  function handleGenerateToken() {
    const cleanName = tokenName.trim() || "personal-cli-token";
    const scopes = [scopeRead ? "clusters:read" : null, scopeWrite ? "clusters:write" : null].filter(Boolean) as string[];
    const prefix = `pb_pat_${Math.random().toString(36).slice(2, 8)}`;
    setTokens((prev) => [{ name: cleanName, prefix, scopes: scopes.length ? scopes : ["clusters:read"], lastUsed: "Never", expires: tokenExpiration }, ...prev]);
    setTokenName("");
    setScopeRead(true);
    setScopeWrite(false);
    tokenModal.current?.close();
  }

  const [enabledShortcuts, setEnabledShortcuts] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(SHORTCUTS.map((s) => [s.id, true]))
  );

  const theme = useSyncExternalStore(subscribeTheme, readThemeSnapshot, getServerThemeSnapshot);
  const preference = theme.split(":")[0] as ThemePreference;

  function toggleShortcut(id: string) {
    setEnabledShortcuts((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const activeClusterId = drafts[0]?.name ?? "cluster";

  return (
    <div className={styles.shell}>
      <aside
        className={`${workspaceStyles.sidebar} ${sidebarExpanded ? workspaceStyles.sidebarExpanded : ""}`}
        aria-label="Cluster navigation"
        onPointerEnter={(event) => { if (event.pointerType === "mouse") setSidebarExpanded(true); }}
        onPointerLeave={(event) => { if (event.pointerType === "mouse") setSidebarExpanded(false); }}
        onFocus={(event) => { if (event.target.matches(":focus-visible")) setSidebarExpanded(true); }}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setSidebarExpanded(false); }}
        onKeyDown={(event) => { if (event.key === "Escape") setSidebarExpanded(false); }}
      >
        <nav>
          {workspaceNavigation.map((item, index) => {
            const groupStart = item.group && item.group !== workspaceNavigation[index - 1]?.group;
            return (
              <div key={item.id} className={item.id === "settings" ? workspaceStyles.settingsNav : undefined}>
                {groupStart && item.id !== "settings" && <span className={workspaceStyles.group}>{item.group}</span>}
                <Link
                  className={motion.trigger}
                  data-icon-motion={item.id}
                  href={workspacePath(userId, activeClusterId, item.id)}
                  aria-label={item.label}
                  title={item.label}
                >
                  <NavigationIcon name={item.id} />
                  <span>{item.label}</span>
                </Link>
              </div>
            );
          })}
        </nav>
      </aside>

      <aside aria-label="Account settings navigation" className={styles.sidebar}>
        <nav className={styles.nav} role="tablist" aria-label="Account settings sections">
          <div className={styles.navGroup}>
            <span className={styles.navGroupLabel}>Account</span>
            <button type="button" role="tab" aria-selected={tab === "preferences"} className={`${styles.navTab} ${motion.trigger}`} onClick={() => selectTab("preferences")}>
              <NavigationIcon name="general" size={17} />
              <span>Preferences</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "security"} className={`${styles.navTab} ${motion.trigger}`} onClick={() => selectTab("security")}>
              <NavigationIcon name="security" size={17} />
              <span>Security &amp; MFA</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "tokens"} className={`${styles.navTab} ${motion.trigger}`} onClick={() => selectTab("tokens")}>
              <NavigationIcon name="keys" size={17} />
              <span>Access Tokens</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "notifications"} className={`${styles.navTab} ${motion.trigger}`} onClick={() => selectTab("notifications")}>
              <NavigationIcon name="notifications" size={17} />
              <span>Notifications</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "billing"} className={`${styles.navTab} ${motion.trigger}`} onClick={() => selectTab("billing")}>
              <NavigationIcon name="billing" size={17} />
              <span>Billing &amp; Plan</span>
            </button>
          </div>

          <div className={`${styles.navGroup} ${styles.navGroupDivider}`}>
            <span className={styles.navGroupLabel}>Activity</span>
            <button type="button" role="tab" aria-selected={tab === "activity"} className={`${styles.navTab} ${motion.trigger}`} onClick={() => selectTab("activity")}>
              <NavigationIcon name="activity" size={17} />
              <span>Sessions &amp; Activity</span>
            </button>
          </div>
        </nav>
      </aside>

      <main className={styles.main}>
        <div className={styles.container}>
          {tab === "preferences" && (
            <>
              <div className={styles.pageHeader}>
                <h1 className={styles.pageTitle}>Preferences</h1>
                <p className={styles.pageSubtitle}>Manage your account profile, connections, and dashboard experience.</p>
              </div>

              <section className={styles.section}>
                <h2 className={styles.sectionTitle}>Profile information</h2>
                <div className={styles.card}>
                  <div className={styles.cardRow}>
                    <label htmlFor="first-name" className={styles.fieldLabel}>First name</label>
                    <input id="first-name" type="text" value={firstName} onChange={(e) => { setFirstName(e.target.value); setProfileSaved(false); }} placeholder="First name" className={styles.input} />
                  </div>

                  <div className={styles.cardRow}>
                    <label htmlFor="last-name" className={styles.fieldLabel}>Last name</label>
                    <input id="last-name" type="text" value={lastName} onChange={(e) => { setLastName(e.target.value); setProfileSaved(false); }} placeholder="Last name" className={styles.input} />
                  </div>

                  <div className={styles.cardRow}>
                    <div className={styles.fieldMeta}>
                      <label htmlFor="primary-email" className={styles.fieldLabel}>Primary email</label>
                      <span className={styles.fieldHint}>Used for account notifications</span>
                    </div>
                    <input id="primary-email" type="email" value={primaryEmail} onChange={(e) => { setPrimaryEmail(e.target.value); setProfileSaved(false); }} placeholder="you@company.com" className={styles.input} />
                  </div>

                  <div className={styles.cardRow}>
                    <div className={styles.fieldMeta}>
                      <label htmlFor="username" className={styles.fieldLabel}>Username</label>
                      <span className={styles.fieldHint}>Display name used across dashboard</span>
                    </div>
                    <input id="username" type="text" value={username} onChange={(e) => { setUsername(e.target.value); setProfileSaved(false); }} className={styles.input} />
                  </div>

                  <div className={styles.cardFooter}>
                    {profileSaved && <span className={styles.saveStatus} role="status">Saved</span>}
                    <button type="button" className={styles.primaryBtn} onClick={() => setProfileSaved(true)}>Save</button>
                  </div>
                </div>
              </section>

              <section className={styles.section}>
                <div className={styles.pageHeader}>
                  <h2 className={styles.sectionTitle}>Connections</h2>
                  <p className={styles.pageSubtitle}>Connect your Pollybase account with other services.</p>
                </div>

                <div className={styles.card}>
                  <div className={styles.connectionRow}>
                    <div className={styles.connectionLeft}>
                      <div className={styles.connectionIcon}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                        </svg>
                      </div>
                      <div className={styles.fieldMeta}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span className={styles.fieldLabel}>GitHub</span>
                          {githubConnected && <span className={styles.connectedBadge}>Connected</span>}
                        </div>
                        <p className={styles.fieldHint}>Sync repos to Pollybase clusters for schema &amp; migration workflows</p>
                      </div>
                    </div>
                    <button type="button" className={styles.secondaryBtn} onClick={() => setGithubConnected(!githubConnected)}>
                      <span>{githubConnected ? "Disconnect" : "Connect"}</span>
                    </button>
                  </div>
                </div>
              </section>

              <section className={styles.section}>
                <div className={styles.pageHeader}>
                  <h2 className={styles.sectionTitle}>Appearance</h2>
                  <p className={styles.pageSubtitle}>Choose how Pollybase looks and behaves in the dashboard.</p>
                </div>

                <div className={styles.card}>
                  <div className={`${styles.cardRow} ${styles.cardRowTheme}`}>
                    <div className={styles.fieldMeta}>
                      <span className={styles.fieldLabel}>Theme mode</span>
                      <p className={styles.fieldHint}>Choose how Pollybase looks to you. Select a single theme, or sync with your system.</p>
                    </div>
                    <div className={styles.themeGrid}>
                      <button
                        type="button"
                        onClick={() => setThemePreference("system")}
                        className={`${styles.themeCard} ${preference === "system" ? styles.themeCardSelected : ""}`}
                      >
                        <div className={styles.themePreview}>
                          <svg viewBox="0 0 220 116" aria-hidden="true">
                            <defs>
                              <clipPath id="account-system-dark-half">
                                <polygon points="0,0 164,0 56,116 0,116" />
                              </clipPath>
                            </defs>
                            <g>
                              <rect width="220" height="116" fill="#F8FAFC" />
                              <rect x="0" y="0" width="18" height="116" fill="#FFFFFF" />
                              <line x1="18" y1="0" x2="18" y2="116" stroke="#E2E8F0" strokeWidth="1" />
                              <rect x="6" y="18" width="6" height="6" rx="1.5" fill="#CBD5E1" />
                              <rect x="6" y="29" width="6" height="6" rx="1.5" fill="#CBD5E1" />
                              <rect x="6" y="40" width="6" height="6" rx="1.5" fill="#CBD5E1" />
                              <rect x="6" y="51" width="6" height="6" rx="1.5" fill="#CBD5E1" />
                              <rect x="6" y="102" width="6" height="6" rx="1.5" fill="#CBD5E1" />
                              <rect x="18" y="0" width="202" height="16" fill="#FFFFFF" />
                              <line x1="18" y1="16" x2="220" y2="16" stroke="#E2E8F0" strokeWidth="1" />
                              <rect x="26" y="5.5" width="24" height="5" rx="2.5" fill="#4F46E5" />
                              <rect x="56" y="5.5" width="22" height="5" rx="2.5" fill="#CBD5E1" />
                              <rect x="84" y="5.5" width="22" height="5" rx="2.5" fill="#CBD5E1" />
                              <rect x="54" y="28" width="132" height="34" rx="4" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
                              <rect x="64" y="38" width="22" height="3.5" rx="1.75" fill="#64748B" />
                              <rect x="96" y="38" width="32" height="3.5" rx="1.75" fill="#1E293B" />
                              <rect x="132" y="38" width="30" height="3.5" rx="1.75" fill="#4F46E5" />
                              <rect x="96" y="46" width="52" height="3.5" rx="1.75" fill="#334155" />
                              <rect x="54" y="68" width="132" height="34" rx="4" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
                              <rect x="64" y="78" width="22" height="3.5" rx="1.75" fill="#64748B" />
                              <rect x="96" y="78" width="28" height="3.5" rx="1.75" fill="#1E293B" />
                              <rect x="96" y="86" width="56" height="3.5" rx="1.75" fill="#334155" />
                            </g>
                            <g clipPath="url(#account-system-dark-half)">
                              <rect width="220" height="116" fill="#0F172A" />
                              <rect x="0" y="0" width="18" height="116" fill="#111827" />
                              <line x1="18" y1="0" x2="18" y2="116" stroke="#1E293B" strokeWidth="1" />
                              <rect x="6" y="18" width="6" height="6" rx="1.5" fill="#475569" />
                              <rect x="6" y="29" width="6" height="6" rx="1.5" fill="#475569" />
                              <rect x="6" y="40" width="6" height="6" rx="1.5" fill="#475569" />
                              <rect x="6" y="51" width="6" height="6" rx="1.5" fill="#475569" />
                              <rect x="6" y="102" width="6" height="6" rx="1.5" fill="#475569" />
                              <rect x="18" y="0" width="202" height="16" fill="#111827" />
                              <line x1="18" y1="16" x2="220" y2="16" stroke="#1E293B" strokeWidth="1" />
                              <rect x="26" y="5.5" width="24" height="5" rx="2.5" fill="#6366F1" />
                              <rect x="56" y="5.5" width="22" height="5" rx="2.5" fill="#334155" />
                              <rect x="84" y="5.5" width="22" height="5" rx="2.5" fill="#334155" />
                              <rect x="54" y="28" width="132" height="34" rx="4" fill="#1E293B" stroke="#334155" strokeWidth="1" />
                              <rect x="64" y="38" width="22" height="3.5" rx="1.75" fill="#94A3B8" />
                              <rect x="96" y="38" width="32" height="3.5" rx="1.75" fill="#F8FAFC" />
                              <rect x="132" y="38" width="30" height="3.5" rx="1.75" fill="#818CF8" />
                              <rect x="96" y="46" width="52" height="3.5" rx="1.75" fill="#E2E8F0" />
                              <rect x="54" y="68" width="132" height="34" rx="4" fill="#1E293B" stroke="#334155" strokeWidth="1" />
                              <rect x="64" y="78" width="22" height="3.5" rx="1.75" fill="#94A3B8" />
                              <rect x="96" y="78" width="28" height="3.5" rx="1.75" fill="#F8FAFC" />
                              <rect x="96" y="86" width="56" height="3.5" rx="1.75" fill="#E2E8F0" />
                            </g>
                            <line x1="164" y1="0" x2="56" y2="116" stroke="#CBD5E1" strokeWidth="1" />
                          </svg>
                        </div>
                        <div className={styles.themeLabelRow}>
                          <span className={styles.themeRadio}>{preference === "system" && <span className={styles.themeRadioDot} />}</span>
                          <span>System</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setThemePreference("dark")}
                        className={`${styles.themeCard} ${preference === "dark" ? styles.themeCardSelected : ""}`}
                      >
                        <div className={styles.themePreview}>
                          <svg viewBox="0 0 220 116" aria-hidden="true">
                            <rect width="220" height="116" fill="#0F172A" />
                            <rect x="0" y="0" width="18" height="116" fill="#111827" />
                            <line x1="18" y1="0" x2="18" y2="116" stroke="#1E293B" strokeWidth="1" />
                            <rect x="6" y="18" width="6" height="6" rx="1.5" fill="#475569" />
                            <rect x="6" y="29" width="6" height="6" rx="1.5" fill="#475569" />
                            <rect x="6" y="40" width="6" height="6" rx="1.5" fill="#475569" />
                            <rect x="6" y="51" width="6" height="6" rx="1.5" fill="#475569" />
                            <rect x="6" y="102" width="6" height="6" rx="1.5" fill="#475569" />
                            <rect x="18" y="0" width="202" height="16" fill="#111827" />
                            <line x1="18" y1="16" x2="220" y2="16" stroke="#1E293B" strokeWidth="1" />
                            <rect x="26" y="5.5" width="24" height="5" rx="2.5" fill="#6366F1" />
                            <rect x="56" y="5.5" width="22" height="5" rx="2.5" fill="#334155" />
                            <rect x="84" y="5.5" width="22" height="5" rx="2.5" fill="#334155" />
                            <rect x="54" y="28" width="132" height="34" rx="4" fill="#1E293B" stroke="#334155" strokeWidth="1" />
                            <rect x="64" y="38" width="22" height="3.5" rx="1.75" fill="#94A3B8" />
                            <rect x="96" y="38" width="32" height="3.5" rx="1.75" fill="#F8FAFC" />
                            <rect x="132" y="38" width="30" height="3.5" rx="1.75" fill="#818CF8" />
                            <rect x="96" y="46" width="52" height="3.5" rx="1.75" fill="#E2E8F0" />
                            <rect x="54" y="68" width="132" height="34" rx="4" fill="#1E293B" stroke="#334155" strokeWidth="1" />
                            <rect x="64" y="78" width="22" height="3.5" rx="1.75" fill="#94A3B8" />
                            <rect x="96" y="78" width="28" height="3.5" rx="1.75" fill="#F8FAFC" />
                            <rect x="96" y="86" width="56" height="3.5" rx="1.75" fill="#E2E8F0" />
                          </svg>
                        </div>
                        <div className={styles.themeLabelRow}>
                          <span className={styles.themeRadio}>{preference === "dark" && <span className={styles.themeRadioDot} />}</span>
                          <span>Dark</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setThemePreference("light")}
                        className={`${styles.themeCard} ${preference === "light" ? styles.themeCardSelected : ""}`}
                      >
                        <div className={styles.themePreview}>
                          <svg viewBox="0 0 220 116" aria-hidden="true">
                            <rect width="220" height="116" fill="#F8FAFC" />
                            <rect x="0" y="0" width="18" height="116" fill="#FFFFFF" />
                            <line x1="18" y1="0" x2="18" y2="116" stroke="#E2E8F0" strokeWidth="1" />
                            <rect x="6" y="18" width="6" height="6" rx="1.5" fill="#CBD5E1" />
                            <rect x="6" y="29" width="6" height="6" rx="1.5" fill="#CBD5E1" />
                            <rect x="6" y="40" width="6" height="6" rx="1.5" fill="#CBD5E1" />
                            <rect x="6" y="51" width="6" height="6" rx="1.5" fill="#CBD5E1" />
                            <rect x="6" y="102" width="6" height="6" rx="1.5" fill="#CBD5E1" />
                            <rect x="18" y="0" width="202" height="16" fill="#FFFFFF" />
                            <line x1="18" y1="16" x2="220" y2="16" stroke="#E2E8F0" strokeWidth="1" />
                            <rect x="26" y="5.5" width="24" height="5" rx="2.5" fill="#4F46E5" />
                            <rect x="56" y="5.5" width="22" height="5" rx="2.5" fill="#CBD5E1" />
                            <rect x="84" y="5.5" width="22" height="5" rx="2.5" fill="#CBD5E1" />
                            <rect x="54" y="28" width="132" height="34" rx="4" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
                            <rect x="64" y="38" width="22" height="3.5" rx="1.75" fill="#64748B" />
                            <rect x="96" y="38" width="32" height="3.5" rx="1.75" fill="#1E293B" />
                            <rect x="132" y="38" width="30" height="3.5" rx="1.75" fill="#4F46E5" />
                            <rect x="96" y="46" width="52" height="3.5" rx="1.75" fill="#334155" />
                            <rect x="54" y="68" width="132" height="34" rx="4" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
                            <rect x="64" y="78" width="22" height="3.5" rx="1.75" fill="#64748B" />
                            <rect x="96" y="78" width="28" height="3.5" rx="1.75" fill="#1E293B" />
                            <rect x="96" y="86" width="56" height="3.5" rx="1.75" fill="#334155" />
                          </svg>
                        </div>
                        <div className={styles.themeLabelRow}>
                          <span className={styles.themeRadio}>{preference === "light" && <span className={styles.themeRadioDot} />}</span>
                          <span>Light</span>
                        </div>
                      </button>
                    </div>
                  </div>

                  <div className={`${styles.cardRow} ${styles.cardRowTheme}`}>
                    <div className={styles.fieldMeta}>
                      <span className={styles.fieldLabel}>Theme colors</span>
                      <p className={styles.fieldHint}>Changes are saved separately for light and dark mode.</p>
                    </div>
                    <div className={styles.sliders}>
                      <div className={styles.sliderItem}>
                        <div className={styles.sliderHeader}>
                          <label htmlFor="slider-tint" className={styles.fieldLabel}>Surface tint</label>
                          <span className={styles.sliderValue}>{tint}</span>
                        </div>
                        <p className={styles.fieldHint}>Controls how much color tints backgrounds, text, and borders.</p>
                        <input id="slider-tint" type="range" min={0} max={100} value={tint} onChange={(e) => setTint(Number(e.target.value))} className={styles.range} />
                      </div>

                      <div className={styles.sliderItem}>
                        <div className={styles.sliderHeader}>
                          <label htmlFor="slider-contrast" className={styles.fieldLabel}>Contrast</label>
                          <span className={styles.sliderValue}>{contrast}</span>
                        </div>
                        <p className={styles.fieldHint}>Controls the difference between text, borders, and backgrounds.</p>
                        <input id="slider-contrast" type="range" min={0} max={100} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className={styles.range} />
                      </div>

                      <div className={styles.sliderItem}>
                        <div className={styles.sliderHeader}>
                          <label htmlFor="slider-brightness" className={styles.fieldLabel}>Surface brightness</label>
                          <span className={styles.sliderValue}>{brightness}</span>
                        </div>
                        <p className={styles.fieldHint}>Controls how light or dark background surfaces appear.</p>
                        <input id="slider-brightness" type="range" min={0} max={100} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className={styles.range} />
                      </div>

                      <div className={styles.sliderItem}>
                        <div className={styles.sliderHeader}>
                          <label htmlFor="slider-layer" className={styles.fieldLabel}>Layer contrast</label>
                          <span className={styles.sliderValue}>{layerContrast}</span>
                        </div>
                        <p className={styles.fieldHint}>Controls the difference between stacked surfaces.</p>
                        <input id="slider-layer" type="range" min={0} max={100} value={layerContrast} onChange={(e) => setLayerContrast(Number(e.target.value))} className={styles.range} />
                      </div>
                    </div>
                  </div>

                  <div className={`${styles.cardRow} ${styles.cardRowEqual}`}>
                    <div className={styles.fieldMeta}>
                      <label htmlFor="sidebar-behavior" className={styles.fieldLabel}>Sidebar behavior</label>
                      <p className={styles.fieldHint}>Choose your preferred sidebar behavior: open, closed, or expand on hover.</p>
                    </div>
                    <select id="sidebar-behavior" value={sidebarBehavior} onChange={(e) => setSidebarBehavior(e.target.value)} className={styles.select}>
                      <option value="Expand on hover">Expand on hover</option>
                      <option value="Open">Open</option>
                      <option value="Closed">Closed</option>
                    </select>
                  </div>
                </div>
              </section>

              <section className={styles.section}>
                <div className={styles.pageHeader}>
                  <h2 className={styles.sectionTitle}>Dashboard shortcuts</h2>
                  <p className={styles.pageSubtitle}>Choose which shortcuts stay active while working in the dashboard.</p>
                </div>

                <div className={styles.card}>
                  {SHORTCUTS.map((shortcut) => (
                    <div key={shortcut.id} className={styles.shortcutRow}>
                      <span className={styles.shortcutLabel}>{shortcut.label}</span>
                      <div className={styles.shortcutRight}>
                        <kbd className={styles.kbd}>{shortcut.keys}</kbd>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabledShortcuts[shortcut.id]}
                          aria-label={shortcut.label}
                          onClick={() => toggleShortcut(shortcut.id)}
                          className={styles.switch}
                        >
                          <span className={styles.switchThumb} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {tab === "security" && (
            <>
              <div className={styles.pageHeader}>
                <h1 className={styles.pageTitle}>Security &amp; MFA</h1>
                <p className={styles.pageSubtitle}>Manage your account password, two-factor authentication, passkeys, and active sessions.</p>
              </div>

              <section className={styles.section}>
                <div className={styles.pageHeader}>
                  <h2 className={styles.sectionTitle}>Password</h2>
                  <p className={styles.pageSubtitle}>Update your account password. Use at least 12 characters with mixed symbols.</p>
                </div>
                <div className={styles.card}>
                  <div className={styles.cardRow}>
                    <label htmlFor="current-password" className={styles.fieldLabel}>Current password</label>
                    <input id="current-password" type="password" value={currentPassword} onChange={(e) => { setCurrentPassword(e.target.value); setPasswordSaved(false); }} placeholder="Enter current password" className={styles.input} />
                  </div>
                  <div className={styles.cardRow}>
                    <label htmlFor="new-password" className={styles.fieldLabel}>New password</label>
                    <input id="new-password" type="password" value={newPassword} onChange={(e) => { setNewPassword(e.target.value); setPasswordSaved(false); }} placeholder="Minimum 12 characters" className={styles.input} />
                  </div>
                  <div className={styles.cardRow}>
                    <label htmlFor="confirm-password" className={styles.fieldLabel}>Confirm new password</label>
                    <input id="confirm-password" type="password" value={confirmPassword} onChange={(e) => { setConfirmPassword(e.target.value); setPasswordSaved(false); }} placeholder="Re-enter new password" className={styles.input} />
                  </div>
                  <div className={styles.cardFooter}>
                    {passwordSaved && <span className={styles.saveStatus} role="status">Password updated</span>}
                    <button type="button" className={styles.primaryBtn} onClick={() => setPasswordSaved(true)}>Update password</button>
                  </div>
                </div>
              </section>

              <section className={styles.section}>
                <div className={styles.pageHeader}>
                  <h2 className={styles.sectionTitle}>Multi-factor authentication (MFA)</h2>
                  <p className={styles.pageSubtitle}>Add a second verification step to protect cluster credentials and orchestration policies.</p>
                </div>
                <div className={styles.card}>
                  <div className={styles.mfaRow}>
                    <div className={styles.mfaLeft}>
                      <div className={styles.connectionIcon}>
                        <DeviceMobile size={18} style={{ color: "#4f46e5" }} aria-hidden="true" />
                      </div>
                      <div className={styles.fieldMeta}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span className={styles.fieldLabel}>Authenticator app (TOTP)</span>
                          <span className={mfaEnabled ? styles.connectedBadge : styles.warningBadge}>
                            {mfaEnabled ? "Configured" : "Not configured"}
                          </span>
                        </div>
                        <p className={styles.fieldHint}>Use 1Password, Authy, or Google Authenticator to generate 6-digit codes.</p>
                      </div>
                    </div>
                    <button type="button" className={mfaEnabled ? styles.secondaryBtn : styles.primaryBtn} onClick={() => setMfaEnabled(!mfaEnabled)}>
                      {mfaEnabled ? "Disable authenticator" : "Enable authenticator"}
                    </button>
                  </div>

                  <div className={styles.mfaRow}>
                    <div className={styles.mfaLeft}>
                      <div className={styles.connectionIcon}>
                        <Key size={18} style={{ color: "var(--dashboard-muted, #64748b)" }} aria-hidden="true" />
                      </div>
                      <div className={styles.fieldMeta}>
                        <span className={styles.fieldLabel}>Passkeys &amp; hardware keys</span>
                        <p className={styles.fieldHint}>Sign in with Touch ID, Face ID, or a FIDO2 hardware key (0 registered).</p>
                      </div>
                    </div>
                    <button type="button" className={styles.secondaryBtn}>
                      <Plus size={14} aria-hidden="true" />
                      <span>Add passkey</span>
                    </button>
                  </div>

                  <div className={styles.mfaRow}>
                    <div className={styles.mfaLeft}>
                      <div className={styles.connectionIcon}>
                        <Password size={18} style={{ color: "var(--dashboard-muted, #64748b)" }} aria-hidden="true" />
                      </div>
                      <div className={styles.fieldMeta}>
                        <span className={styles.fieldLabel}>Recovery codes</span>
                        <p className={styles.fieldHint}>One-time backup codes generated once an MFA method is active.</p>
                      </div>
                    </div>
                    <button type="button" disabled={!mfaEnabled} className={mfaEnabled ? styles.secondaryBtn : styles.disabledBtn}>
                      View codes
                    </button>
                  </div>
                </div>
              </section>

              <section className={styles.section}>
                <div className={styles.pageHeader}>
                  <h2 className={styles.sectionTitle}>Sign-in &amp; session policy</h2>
                  <p className={styles.pageSubtitle}>Configure verification prompts and session expiration for your account.</p>
                </div>
                <div className={styles.card}>
                  <div className={styles.mfaRow}>
                    <div className={styles.fieldMeta}>
                      <span className={styles.fieldLabel}>Require MFA for destructive actions</span>
                      <p className={styles.fieldHint}>Prompt for a fresh verification code before deleting clusters or revoking API keys.</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={requireMfaDestructive}
                      aria-label="Require MFA for destructive actions"
                      onClick={() => setRequireMfaDestructive(!requireMfaDestructive)}
                      className={styles.switch}
                    >
                      <span className={styles.switchThumb} />
                    </button>
                  </div>

                  <div className={`${styles.cardRow} ${styles.cardRowPolicy}`}>
                    <div className={styles.fieldMeta}>
                      <label htmlFor="session-timeout" className={styles.fieldLabel}>Idle session timeout</label>
                      <p className={styles.fieldHint}>Automatically sign out inactive browser sessions after this window.</p>
                    </div>
                    <select id="session-timeout" value={sessionTimeout} onChange={(e) => setSessionTimeout(e.target.value)} className={styles.select}>
                      <option value="7 days">7 days</option>
                      <option value="24 hours">24 hours</option>
                      <option value="12 hours">12 hours</option>
                    </select>
                  </div>
                </div>
              </section>

              <section className={styles.section}>
                <div className={styles.pageHeaderRow}>
                  <div className={styles.pageHeader}>
                    <h2 className={styles.sectionTitle}>Active sessions</h2>
                    <p className={styles.pageSubtitle}>Devices currently signed in to your Pollybase account.</p>
                  </div>
                  <button type="button" className={styles.dangerBtn} onClick={() => setSessionsRevoked(true)}>
                    {sessionsRevoked ? "Other sessions revoked" : "Revoke other sessions"}
                  </button>
                </div>
                <div className={styles.emptyPanel}>
                  <p className={styles.fieldHint}>No active sessions recorded.</p>
                </div>
              </section>
            </>
          )}

          {tab === "tokens" && (
            <>
              <div className={styles.pageHeaderRow}>
                <div className={styles.pageHeader}>
                  <h1 className={styles.pageTitle}>Access Tokens</h1>
                  <p className={styles.pageSubtitle}>Personal access tokens for authenticating the Pollybase CLI, Terraform provider, and CI/CD pipelines.</p>
                </div>
                <button type="button" className={styles.primaryBtn} style={{ display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => tokenModal.current?.showModal()}>
                  <Plus size={15} aria-hidden="true" />
                  <span>Generate new token</span>
                </button>
              </div>

              <section className={styles.quickstartBox}>
                <div className={styles.quickstartHeader}>
                  <div className={styles.quickstartTitle}>
                    <TerminalWindow size={18} style={{ color: "#4f46e5" }} aria-hidden="true" />
                    <h2 className={styles.fieldLabel} style={{ margin: 0 }}>Authenticate via CLI or environment variable</h2>
                  </div>
                  <span className={styles.fieldHint}>Account-scoped</span>
                </div>
                <div className={styles.commandBar}>
                  <code className={styles.commandCode}>pollybase auth login --token &quot;$POLLYBASE_ACCESS_TOKEN&quot;</code>
                  <button type="button" aria-label="Copy CLI command" title="Copy CLI command" className={styles.iconBtn} onClick={copyCliCommand}>
                    {cliCopied ? <Check size={16} style={{ color: "#15803d" }} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                  </button>
                </div>
                <p className={styles.fieldHint}>Tokens are shown once at creation and stored as SHA-256 hashes. Use cluster-scoped API keys inside Cluster Settings for application traffic.</p>
              </section>

              <section className={styles.section}>
                <div className={styles.pageHeaderRow}>
                  <h2 className={styles.sectionTitle}>Personal access tokens</h2>
                  <span className={styles.monoMeta}>{tokens.length} active</span>
                </div>

                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Token prefix</th>
                        <th>Scopes</th>
                        <th>Last used</th>
                        <th style={{ textAlign: "right" }}>Expires</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tokens.length === 0 ? (
                        <tr>
                          <td colSpan={5} className={styles.emptyTableCell}>
                            <div className={styles.emptyTableInner}>
                              <div className={styles.connectionIcon}>
                                <Key size={20} style={{ color: "var(--dashboard-muted, #64748b)" }} aria-hidden="true" />
                              </div>
                              <span className={styles.fieldLabel}>No personal access tokens</span>
                              <p className={styles.fieldHint}>Generate a personal access token to manage clusters from the Pollybase CLI, Terraform, or GitHub Actions.</p>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        tokens.map((item, idx) => (
                          <tr key={`${item.prefix}-${idx}`}>
                            <td><span className={styles.fieldLabel}>{item.name}</span></td>
                            <td><code className={styles.scopeCode}>{item.prefix}…</code></td>
                            <td><span className={styles.monoMeta}>{item.scopes.join(", ")}</span></td>
                            <td><span className={styles.fieldHint}>{item.lastUsed}</span></td>
                            <td style={{ textAlign: "right" }}><span className={styles.fieldHint}>{item.expires}</span></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className={styles.section}>
                <div className={styles.pageHeader}>
                  <h2 className={styles.sectionTitle}>Permission scopes</h2>
                  <p className={styles.pageSubtitle}>Restrict each token to the minimum access required for its workflow.</p>
                </div>
                <div className={styles.card}>
                  <div className={styles.scopeRow}>
                    <code className={styles.scopeCode}>clusters:read</code>
                    <span className={styles.fieldHint}>Inspect cluster topology, health metrics, and connected database metadata.</span>
                  </div>
                  <div className={styles.scopeRow}>
                    <code className={styles.scopeCode}>clusters:write</code>
                    <span className={styles.fieldHint}>Provision clusters, attach databases, and deploy orchestration policies.</span>
                  </div>
                  <div className={styles.scopeRow}>
                    <code className={styles.scopeCode}>account:admin</code>
                    <span className={styles.fieldHint}>Manage personal access tokens, SSH/GitHub connections, and account security settings.</span>
                  </div>
                </div>
              </section>
            </>
          )}

          {tab === "notifications" && (
            <>
              <div className={styles.pageHeader}>
                <h1 className={styles.pageTitle}>Notifications</h1>
                <p className={styles.pageSubtitle}>Control account-level email digests, failover alerts, security notices, and delivery channels.</p>
              </div>

              <section className={styles.section}>
                <div className={styles.pageHeader}>
                  <h2 className={styles.sectionTitle}>Delivery addresses</h2>
                  <p className={styles.pageSubtitle}>Where account-wide alerts and weekly operational summaries are sent.</p>
                </div>
                <div className={styles.card}>
                  <div className={styles.cardRow}>
                    <div className={styles.fieldMeta}>
                      <label htmlFor="notif-primary-email" className={styles.fieldLabel}>Primary email</label>
                      <span className={styles.fieldHint}>Used for security and billing notices</span>
                    </div>
                    <input id="notif-primary-email" type="email" value={notifPrimaryEmail} onChange={(e) => { setNotifPrimaryEmail(e.target.value); setNotifSaved(false); }} placeholder="you@company.com" className={styles.input} />
                  </div>

                  <div className={styles.cardRow}>
                    <div className={styles.fieldMeta}>
                      <label htmlFor="notif-backup-email" className={styles.fieldLabel}>Backup routing email</label>
                      <span className={styles.fieldHint}>Optional on-call alias for critical failover alerts</span>
                    </div>
                    <input id="notif-backup-email" type="email" value={notifBackupEmail} onChange={(e) => { setNotifBackupEmail(e.target.value); setNotifSaved(false); }} placeholder="oncall@company.io" className={styles.input} />
                  </div>

                  <div className={styles.cardFooter}>
                    {notifSaved && <span className={styles.saveStatus} role="status">Saved</span>}
                    <button type="button" className={styles.primaryBtn} onClick={() => setNotifSaved(true)}>Save</button>
                  </div>
                </div>
              </section>

              <section className={styles.section}>
                <div className={styles.pageHeader}>
                  <h2 className={styles.sectionTitle}>Alert categories</h2>
                  <p className={styles.pageSubtitle}>Choose which events trigger email or in-console notifications across your clusters.</p>
                </div>
                <div className={styles.card}>
                  <div className={styles.alertHeaderRow}>
                    <span className={styles.fieldHint}>Event category</span>
                    <span className={`${styles.fieldHint} ${styles.alertColCenter}`}>Email</span>
                    <span className={`${styles.fieldHint} ${styles.alertColCenter}`}>In-app</span>
                  </div>

                  <div className={styles.alertRow}>
                    <div className={styles.fieldMeta}>
                      <span className={styles.fieldLabel}>Failover &amp; cluster health</span>
                      <span className={styles.fieldHint}>Immediate notice when a primary database fails over or a node becomes unreachable.</span>
                    </div>
                    <div className={styles.alertColCenter}>
                      <button type="button" role="switch" aria-checked={alertPrefs.failoverEmail} aria-label="Email for failover alerts" onClick={() => toggleAlertPref("failoverEmail")} className={styles.switch}>
                        <span className={styles.switchThumb} />
                      </button>
                    </div>
                    <div className={styles.alertColCenter}>
                      <button type="button" role="switch" aria-checked={alertPrefs.failoverInApp} aria-label="In-app for failover alerts" onClick={() => toggleAlertPref("failoverInApp")} className={styles.switch}>
                        <span className={styles.switchThumb} />
                      </button>
                    </div>
                  </div>

                  <div className={styles.alertRow}>
                    <div className={styles.fieldMeta}>
                      <span className={styles.fieldLabel}>Security &amp; authentication</span>
                      <span className={styles.fieldHint}>Sign-ins from new devices, MFA updates, and personal access token generation.</span>
                    </div>
                    <div className={styles.alertColCenter}>
                      <button type="button" role="switch" aria-checked={alertPrefs.securityEmail} aria-label="Email for security alerts" onClick={() => toggleAlertPref("securityEmail")} className={styles.switch}>
                        <span className={styles.switchThumb} />
                      </button>
                    </div>
                    <div className={styles.alertColCenter}>
                      <button type="button" role="switch" aria-checked={alertPrefs.securityInApp} aria-label="In-app for security alerts" onClick={() => toggleAlertPref("securityInApp")} className={styles.switch}>
                        <span className={styles.switchThumb} />
                      </button>
                    </div>
                  </div>

                  <div className={styles.alertRow}>
                    <div className={styles.fieldMeta}>
                      <span className={styles.fieldLabel}>Schema &amp; migration runs</span>
                      <span className={styles.fieldHint}>Completion or failure reports for automated schema migrations and backups.</span>
                    </div>
                    <div className={styles.alertColCenter}>
                      <button type="button" role="switch" aria-checked={alertPrefs.migrationEmail} aria-label="Email for migration runs" onClick={() => toggleAlertPref("migrationEmail")} className={styles.switch}>
                        <span className={styles.switchThumb} />
                      </button>
                    </div>
                    <div className={styles.alertColCenter}>
                      <button type="button" role="switch" aria-checked={alertPrefs.migrationInApp} aria-label="In-app for migration runs" onClick={() => toggleAlertPref("migrationInApp")} className={styles.switch}>
                        <span className={styles.switchThumb} />
                      </button>
                    </div>
                  </div>

                  <div className={styles.alertRow}>
                    <div className={styles.fieldMeta}>
                      <span className={styles.fieldLabel}>Billing &amp; quota thresholds</span>
                      <span className={styles.fieldHint}>Warnings when connected database or gateway throughput limits reach 80%.</span>
                    </div>
                    <div className={styles.alertColCenter}>
                      <button type="button" role="switch" aria-checked={alertPrefs.billingEmail} aria-label="Email for billing alerts" onClick={() => toggleAlertPref("billingEmail")} className={styles.switch}>
                        <span className={styles.switchThumb} />
                      </button>
                    </div>
                    <div className={styles.alertColCenter}>
                      <button type="button" role="switch" aria-checked={alertPrefs.billingInApp} aria-label="In-app for billing alerts" onClick={() => toggleAlertPref("billingInApp")} className={styles.switch}>
                        <span className={styles.switchThumb} />
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              <section className={styles.section}>
                <div className={styles.pageHeader}>
                  <h2 className={styles.sectionTitle}>Digests &amp; quiet hours</h2>
                  <p className={styles.pageSubtitle}>Schedule non-urgent operational summaries and mute low-priority alerts overnight.</p>
                </div>
                <div className={styles.card}>
                  <div className={`${styles.cardRow} ${styles.cardRowPolicy}`}>
                    <div className={styles.fieldMeta}>
                      <label htmlFor="digest-cadence" className={styles.fieldLabel}>Cluster health digest</label>
                      <p className={styles.fieldHint}>Summary of query volume, latency p95, and backup status across clusters.</p>
                    </div>
                    <select id="digest-cadence" value={digestCadence} onChange={(e) => setDigestCadence(e.target.value)} className={styles.select}>
                      <option value="Weekly on Monday">Weekly on Monday</option>
                      <option value="Daily at 08:00 UTC">Daily at 08:00 UTC</option>
                      <option value="Off">Off</option>
                    </select>
                  </div>

                  <div className={styles.mfaRow}>
                    <div className={styles.fieldMeta}>
                      <span className={styles.fieldLabel}>Quiet hours</span>
                      <p className={styles.fieldHint}>Pause non-critical notifications between 22:00 and 07:00 local time. Critical failover alerts always deliver.</p>
                    </div>
                    <button type="button" role="switch" aria-checked={quietHours} aria-label="Quiet hours" onClick={() => setQuietHours(!quietHours)} className={styles.switch}>
                      <span className={styles.switchThumb} />
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}

          {tab === "billing" && addingPayment && (
            <>
              <div className={styles.pageHeader} style={{ gap: 8 }}>
                <button type="button" className={styles.backBillingBtn} onClick={() => selectTab("billing")}>
                  <ArrowLeft size={15} aria-hidden="true" />
                  <span>Back to Billing &amp; Plan</span>
                </button>
                <div className={styles.pageHeader}>
                  <h1 className={styles.pageTitle}>Add payment method</h1>
                  <p className={styles.pageSubtitle}>Choose a payment method for Pro or Enterprise cluster upgrades and overage billing.</p>
                </div>
              </div>

              <form className={styles.card} onSubmit={(e) => { e.preventDefault(); handleSavePaymentMethod(); }}>
                <div className={styles.modalBody} style={{ padding: 24, gap: 20 }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <div className={styles.pageHeaderRow}>
                      <span className={styles.fieldLabel}>Payment method</span>
                      <span className={styles.fieldHint}>Ensure CVC and postal code match your card’s records.</span>
                    </div>
                    <div className={styles.paymentChoicesGrid} role="radiogroup" aria-label="Choose payment method">
                      {PAYMENT_OPTIONS.map((opt) => {
                        const selected = paymentMethod === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            className={`${styles.paymentChoice} ${selected ? styles.paymentChoiceSelected : ""}`}
                            onClick={() => setPaymentMethod(opt.id)}
                          >
                            <div className={styles.paymentChoiceTop}>
                              <PaymentLogo type={opt.id} />
                              {selected && <CheckCircle size={16} weight="fill" style={{ color: "#4f46e5" }} aria-hidden="true" />}
                            </div>
                            <div className={styles.fieldMeta}>
                              <span className={styles.fieldLabel}>{opt.title}</span>
                              <span className={styles.fieldHint}>{opt.subtitle}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {paymentMethod === "card" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                      <label className={styles.modalField}>
                        <div className={styles.sliderHeader}>
                          <span className={styles.fieldLabel}>Card number</span>
                          <span className={styles.fieldHint}>
                            {detectedBrand === "visa" ? "Visa detected" : detectedBrand === "mastercard" ? "Mastercard detected" : "Auto-detects Visa / Mastercard"}
                          </span>
                        </div>
                        <div className={styles.cardInputWrap}>
                          <CreditCard size={18} className={styles.cardInputLeftIcon} aria-hidden="true" />
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={19}
                            value={cardNumber}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, "").slice(0, 16);
                              setCardNumber(digits.match(/.{1,4}/g)?.join(" ") ?? "");
                            }}
                            placeholder="1234 5678 9012 3456"
                            className={styles.cardInput}
                          />
                          <div className={styles.cardBrandBadge}>
                            {detectedBrand === "visa" ? (
                              <svg width="34" height="20" viewBox="0 0 34 20" fill="none" aria-hidden="true">
                                <rect x="0.5" y="0.5" width="33" height="19" rx="3" fill="#1A1F71" stroke="#1A1F71" />
                                <text x="17" y="13" textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontSize="9" fontWeight="800" fontStyle="italic" letterSpacing="-0.2" fill="#FFFFFF">VISA</text>
                              </svg>
                            ) : detectedBrand === "mastercard" ? (
                              <svg width="34" height="20" viewBox="0 0 34 20" fill="none" aria-hidden="true">
                                <rect x="0.5" y="0.5" width="33" height="19" rx="3" fill="#FFFFFF" stroke="#E2E8F0" />
                                <circle cx="13.5" cy="10" r="5.5" fill="#EB001B" />
                                <circle cx="20.5" cy="10" r="5.5" fill="#F79E1B" fillOpacity="0.88" />
                              </svg>
                            ) : (
                              <PaymentLogo type="card" />
                            )}
                          </div>
                        </div>
                      </label>

                      <div className={styles.twoColGrid}>
                        <label className={styles.modalField}>
                          <span className={styles.fieldLabel}>Expiration date</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={7}
                            value={cardExpiry}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                              setCardExpiry(digits.length > 2 ? `${digits.slice(0, 2)} / ${digits.slice(2)}` : digits);
                            }}
                            placeholder="MM / YY"
                            className={styles.input}
                          />
                        </label>
                        <label className={styles.modalField}>
                          <span className={styles.fieldLabel}>Security code</span>
                          <div className={styles.cardInputWrap}>
                            <input type="text" inputMode="numeric" maxLength={4} value={cardCvc} onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="123" className={styles.input} style={{ paddingRight: 36 }} />
                            <Password size={18} className={styles.securityCodeIcon} aria-hidden="true" />
                          </div>
                        </label>
                      </div>

                      <p className={styles.fieldHint}>
                        By providing your card information, you allow Pollybase Inc. to charge your card for future payments in accordance with their terms.
                      </p>
                    </div>
                  )}

                  {paymentMethod === "paypal" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                      <div className={styles.methodBanner}>
                        <PaymentLogo type="paypal" />
                        <p className={styles.fieldHint}>You will be redirected to PayPal to authorize recurring billing for Pollybase.</p>
                      </div>
                      <label className={styles.modalField}>
                        <span className={styles.fieldLabel}>PayPal email</span>
                        <input type="email" value={paypalEmail} onChange={(e) => setPaypalEmail(e.target.value)} placeholder="you@example.com" className={styles.input} />
                      </label>
                    </div>
                  )}

                  {paymentMethod === "gcash" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                      <div className={styles.methodBanner}>
                        <PaymentLogo type="gcash" />
                        <p className={styles.fieldHint}>Verify your GCash mobile number with a one-time MPIN confirmation.</p>
                      </div>
                      <div className={styles.twoColGrid}>
                        <label className={styles.modalField}>
                          <span className={styles.fieldLabel}>GCash mobile number</span>
                          <div className={styles.phoneGroup}>
                            <span className={styles.phonePrefix}>+63</span>
                            <input type="tel" value={gcashNumber} onChange={(e) => setGcashNumber(e.target.value)} placeholder="917 555 0148" className={styles.phoneInput} />
                          </div>
                        </label>
                        <label className={styles.modalField}>
                          <span className={styles.fieldLabel}>Account holder name</span>
                          <input type="text" value={gcashName} onChange={(e) => setGcashName(e.target.value)} placeholder="Full name" className={styles.input} />
                        </label>
                      </div>
                    </div>
                  )}

                  {paymentMethod === "gpay" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                      <div className={styles.methodBanner}>
                        <PaymentLogo type="gpay" />
                        <p className={styles.fieldHint}>Link a card or balance saved to your Google Pay wallet for one-click upgrades.</p>
                      </div>
                      <label className={styles.modalField}>
                        <span className={styles.fieldLabel}>Google account email</span>
                        <input type="email" value={gpayEmail} onChange={(e) => setGpayEmail(e.target.value)} placeholder="you@gmail.com" className={styles.input} />
                      </label>
                    </div>
                  )}

                  <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingTop: 14, borderTop: "1px solid var(--dashboard-border, #e2e8f0)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <label className={styles.checkboxRow}>
                        <input type="checkbox" checked={isBusinessPurchase} onChange={(e) => setIsBusinessPurchase(e.target.checked)} className={styles.checkbox} />
                        <span className={styles.fieldLabel}>I’m purchasing as a business</span>
                      </label>
                      <Question size={16} style={{ color: "var(--dashboard-muted, #64748b)" }} aria-hidden="true" />
                    </div>

                    {isBusinessPurchase && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                        <label className={styles.modalField}>
                          <span className={styles.fieldLabel}>Organization name</span>
                          <input type="text" value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Company or organization name" className={styles.input} />
                        </label>

                        <div className={styles.twoColGrid}>
                          <label className={styles.modalField}>
                            <span className={styles.fieldLabel}>Country or region</span>
                            <select value={billingRegion} onChange={(e) => setBillingRegion(e.target.value)} className={styles.select}>
                              <option value="Philippines">Philippines</option>
                              <option value="United States">United States</option>
                              <option value="Singapore">Singapore</option>
                              <option value="Canada">Canada</option>
                              <option value="United Kingdom">United Kingdom</option>
                              <option value="Germany">Germany</option>
                            </select>
                          </label>
                          <label className={styles.modalField}>
                            <span className={styles.fieldLabel}>Address</span>
                            <input type="text" value={billingAddress} onChange={(e) => setBillingAddress(e.target.value)} placeholder="Street address, city, postal code" className={styles.input} />
                          </label>
                        </div>

                        <div className={styles.twoColGrid}>
                          <label className={styles.modalField}>
                            <span className={styles.fieldLabel}>Tax ID type</span>
                            <select value={taxIdType} onChange={(e) => setTaxIdType(e.target.value)} className={styles.select}>
                              <option value="Philippines - PH TIN">Philippines - PH TIN</option>
                              <option value="United States - EIN">United States - EIN</option>
                              <option value="Singapore - GST">Singapore - GST</option>
                              <option value="European Union - VAT">European Union - VAT</option>
                            </select>
                          </label>
                          <label className={styles.modalField}>
                            <span className={styles.fieldLabel}>Tax ID number</span>
                            <input type="text" value={taxIdNumber} onChange={(e) => setTaxIdNumber(e.target.value)} placeholder="Tax identification number" className={styles.input} />
                          </label>
                        </div>
                      </div>
                    )}
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 12, borderTop: "1px solid var(--dashboard-border, #e2e8f0)" }}>
                    <label className={styles.checkboxRow}>
                      <input type="checkbox" checked={setDefaultPayment} onChange={(e) => setSetDefaultPayment(e.target.checked)} className={styles.checkbox} />
                      <span className={styles.shortcutLabel}>Save as default payment method</span>
                    </label>
                    <label className={styles.checkboxRow}>
                      <input type="checkbox" checked={useOrgPrimaryAddress} onChange={(e) => setUseOrgPrimaryAddress(e.target.checked)} className={styles.checkbox} />
                      <span className={styles.shortcutLabel}>Use the billing address as my organization’s primary address</span>
                    </label>
                    <div className={styles.securityNote}>
                      <Lock size={14} aria-hidden="true" />
                      <span>Encrypted via TLS. Raw payment credentials are never stored by Pollybase.</span>
                    </div>
                  </div>
                </div>

                <div className={styles.cardFooter}>
                  <button type="button" className={styles.secondaryBtn} onClick={() => selectTab("billing")}>Cancel</button>
                  <button type="submit" className={styles.primaryBtn}>Add payment method</button>
                </div>
              </form>
            </>
          )}

          {tab === "billing" && !addingPayment && (
            <>
              <div className={styles.pageHeader}>
                <h1 className={styles.pageTitle}>Billing &amp; Plan</h1>
                <p className={styles.pageSubtitle}>Manage your Pollybase subscription tier, cluster quotas, payment methods, and billing history.</p>
              </div>

              <section className={styles.section}>
                <h2 className={styles.sectionTitle}>Current plan</h2>
                <div className={styles.card}>
                  <div className={styles.planHeaderRow}>
                    <div className={styles.fieldMeta}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span className={styles.sectionTitle}>Developer</span>
                        <span className={styles.connectedBadge}>Active</span>
                        <span className={styles.monoMeta}>$0 / month</span>
                      </div>
                      <p className={styles.fieldHint}>Includes 2 connected databases, sharding &amp; 1 active topology, Query Studio (read &amp; explain), and community support.</p>
                    </div>
                    <Link href="/pricing" className={styles.primaryBtn}>Upgrade plan</Link>
                  </div>

                  <div className={styles.quotaGrid}>
                    <div className={styles.quotaItem}>
                      <div className={styles.quotaHeader}>
                        <span className={styles.fieldHint}>Connected databases</span>
                        <span className={styles.monoMeta}>0 / 2</span>
                      </div>
                      <div className={styles.progressTrack}>
                        <div className={styles.progressFill} style={{ width: "0%" }} />
                      </div>
                    </div>

                    <div className={styles.quotaItem}>
                      <div className={styles.quotaHeader}>
                        <span className={styles.fieldHint}>Active topologies</span>
                        <span className={styles.monoMeta}>{Math.min(drafts.length, 1)} / 1</span>
                      </div>
                      <div className={styles.progressTrack}>
                        <div className={styles.progressFill} style={{ width: `${Math.min(100, drafts.length * 100)}%` }} />
                      </div>
                    </div>

                    <div className={styles.quotaItem}>
                      <div className={styles.quotaHeader}>
                        <span className={styles.fieldHint}>Team seats</span>
                        <span className={styles.monoMeta}>1 / 1</span>
                      </div>
                      <div className={styles.progressTrack}>
                        <div className={styles.progressFill} style={{ width: "100%" }} />
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <section className={styles.section}>
                <div className={styles.pageHeaderRow}>
                  <div className={styles.pageHeader}>
                    <h2 className={styles.sectionTitle}>Payment method</h2>
                    <p className={styles.pageSubtitle}>Used for Pro or Enterprise cluster upgrades and overage billing.</p>
                  </div>
                  <button type="button" className={styles.secondaryBtn} onClick={() => selectTab("billing", "action=add-payment")}>
                    <Plus size={14} aria-hidden="true" />
                    <span>{savedPaymentLabel ? "Change payment method" : "Add payment method"}</span>
                  </button>
                </div>

                <div className={styles.card}>
                  <div className={styles.connectionRow}>
                    <div className={styles.connectionLeft}>
                      <div className={styles.connectionIcon}>
                        <CreditCard size={18} style={{ color: "var(--dashboard-muted, #64748b)" }} aria-hidden="true" />
                      </div>
                      <div className={styles.fieldMeta}>
                        <span className={styles.fieldLabel}>{savedPaymentLabel ?? "No payment method on file"}</span>
                        <span className={styles.fieldHint}>
                          {savedPaymentLabel ? "Saved for this UI session." : "No card is required on the free Developer plan."}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <section className={styles.section}>
                <div className={styles.pageHeader}>
                  <h2 className={styles.sectionTitle}>Billing details</h2>
                  <p className={styles.pageSubtitle}>Information printed on monthly receipts and tax invoices.</p>
                </div>
                <div className={styles.card}>
                  <div className={styles.cardRow}>
                    <label htmlFor="billing-email" className={styles.fieldLabel}>Billing email</label>
                    <input id="billing-email" type="email" value={billingEmail} onChange={(e) => { setBillingEmail(e.target.value); setBillingSaved(false); }} placeholder="billing@company.com" className={styles.input} />
                  </div>

                  <div className={styles.cardRow}>
                    <label htmlFor="billing-entity" className={styles.fieldLabel}>Company or legal name</label>
                    <input id="billing-entity" type="text" value={billingEntity} onChange={(e) => { setBillingEntity(e.target.value); setBillingSaved(false); }} placeholder="Optional" className={styles.input} />
                  </div>

                  <div className={styles.cardRow}>
                    <label htmlFor="billing-country" className={styles.fieldLabel}>Country</label>
                    <select id="billing-country" value={billingCountry} onChange={(e) => { setBillingCountry(e.target.value); setBillingSaved(false); }} className={styles.select}>
                      <option value="United States">United States</option>
                      <option value="Canada">Canada</option>
                      <option value="United Kingdom">United Kingdom</option>
                      <option value="Germany">Germany</option>
                    </select>
                  </div>

                  <div className={styles.cardFooter}>
                    {billingSaved && <span className={styles.saveStatus} role="status">Saved</span>}
                    <button type="button" className={styles.primaryBtn} onClick={() => setBillingSaved(true)}>Save</button>
                  </div>
                </div>
              </section>

              <section className={styles.section}>
                <div className={styles.pageHeaderRow}>
                  <h2 className={styles.sectionTitle}>Invoices</h2>
                  <span className={styles.monoMeta}>0 invoices</span>
                </div>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Invoice</th>
                        <th>Date</th>
                        <th>Amount</th>
                        <th style={{ textAlign: "right" }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td colSpan={4} className={styles.emptyTableCell}>
                          <p className={styles.fieldHint}>No invoices issued yet. Invoices appear here once you upgrade to a paid plan.</p>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {tab === "activity" && (
            <>
              <div className={styles.pageHeader}>
                <h1 className={styles.pageTitle}>Sessions &amp; Activity</h1>
                <p className={styles.pageSubtitle}>Inspect active browser and CLI sessions alongside account-level security and configuration events.</p>
              </div>

              <section className={styles.section}>
                <div className={styles.pageHeaderRow}>
                  <div className={styles.pageHeader}>
                    <h2 className={styles.sectionTitle}>Active sessions</h2>
                    <p className={styles.pageSubtitle}>Browsers and CLI clients currently authenticated with your account.</p>
                  </div>
                  <button type="button" className={styles.dangerBtn} onClick={() => setSessionsRevoked(true)}>
                    {sessionsRevoked ? "Other sessions revoked" : "Revoke other sessions"}
                  </button>
                </div>
                <div className={styles.emptyPanel}>
                  <p className={styles.fieldHint}>No active sessions recorded.</p>
                </div>
              </section>

              <section className={styles.section}>
                <div className={styles.pageHeaderRow}>
                  <div className={styles.pageHeader}>
                    <h2 className={styles.sectionTitle}>Account activity</h2>
                    <p className={styles.pageSubtitle}>Recent sign-ins, cluster provisioning, and profile updates.</p>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <select aria-label="Filter activity events" value={activityFilter} onChange={(e) => setActivityFilter(e.target.value)} className={styles.select} style={{ width: "auto" }}>
                      <option value="All events">All events</option>
                      <option value="Authentication">Authentication</option>
                      <option value="Access tokens">Access tokens</option>
                      <option value="Clusters">Clusters</option>
                    </select>
                    <button type="button" className={styles.secondaryBtn}>
                      <ArrowsClockwise size={14} aria-hidden="true" />
                      <span>Refresh</span>
                    </button>
                  </div>
                </div>

                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Event</th>
                        <th>Source</th>
                        <th>Status</th>
                        <th style={{ textAlign: "right" }}>Timestamp</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td colSpan={4} className={styles.emptyTableCell}>
                          <p className={styles.fieldHint}>No account activity recorded yet.</p>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      </main>

      <dialog
        ref={tokenModal}
        aria-labelledby="new-token-title"
        className={styles.modalDialog}
        onClick={(event) => { if (event.target === event.currentTarget) tokenModal.current?.close(); }}
      >
        <header className={styles.modalHeader}>
          <h2 id="new-token-title" className={styles.modalTitle}>Generate personal access token</h2>
          <button type="button" onClick={() => tokenModal.current?.close()} aria-label="Close modal" className={styles.iconBtn}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className={styles.modalBody}>
          <label className={styles.modalField}>
            <span className={styles.fieldLabel}>Token name</span>
            <input type="text" value={tokenName} onChange={(e) => setTokenName(e.target.value)} placeholder="e.g. macbook-cli or terraform-ci" className={styles.input} />
          </label>
          <label className={styles.modalField}>
            <span className={styles.fieldLabel}>Expiration</span>
            <select value={tokenExpiration} onChange={(e) => setTokenExpiration(e.target.value)} className={styles.select}>
              <option value="30 days">30 days</option>
              <option value="90 days">90 days</option>
              <option value="1 year">1 year</option>
              <option value="Never">Never</option>
            </select>
          </label>
          <div className={styles.modalField}>
            <span className={styles.fieldLabel}>Scopes</span>
            <label className={styles.checkboxRow}>
              <input type="checkbox" checked={scopeRead} onChange={(e) => setScopeRead(e.target.checked)} className={styles.checkbox} />
              <code className={styles.monoMeta}>clusters:read</code>
            </label>
            <label className={styles.checkboxRow}>
              <input type="checkbox" checked={scopeWrite} onChange={(e) => setScopeWrite(e.target.checked)} className={styles.checkbox} />
              <code className={styles.monoMeta}>clusters:write</code>
            </label>
          </div>
        </div>
        <footer className={styles.modalFooter}>
          <button type="button" onClick={() => tokenModal.current?.close()} className={styles.secondaryBtn}>Cancel</button>
          <button type="button" onClick={handleGenerateToken} className={styles.primaryBtn}>Generate token</button>
        </footer>
      </dialog>
    </div>
  );
}
