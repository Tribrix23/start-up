"use client";

import { ViewTransition, createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, CaretDown, Code, Database, GridFour, List, LockKey, TerminalWindow, X } from "@phosphor-icons/react";
import Brand from "@/components/brand/polybase-brand";
import { features } from "@/lib/landing/content";

type Panel = "start" | "signin" | "docs" | "sales" | "faq" | "terms" | "privacy";
type PlanSelection = { plan: string; billing?: "monthly" | "annual" };
type SiteUser = { fullName: string; destination: string };
type SiteActions = { open: (panel: Panel, selection?: PlanSelection) => void; showFeature: (index: number) => void; user: SiteUser | null };
type LegalDocsModule = typeof import("@/lib/legal/documents");
const Actions = createContext<SiteActions | null>(null);
const CONTACT_EMAIL = "privacy@pollybase.dev";

export function useSiteActions() {
  const actions = useContext(Actions);
  if (!actions) throw new Error("Site actions require the site shell.");
  return actions;
}

export default function SiteShell({ children, user }: { children: ReactNode; user: SiteUser | null }) {
  const pathname = usePathname();
  const authPage = pathname === "/login" || pathname === "/register" || pathname.startsWith("/onboarding") || pathname.startsWith("/authenticate/") || pathname.startsWith("/dashboard/");
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const openedByHover = useRef<"product" | "developers" | null>(null);
  const [panel, setPanel] = useState<Panel>("start");
  const [menu, setMenu] = useState<"product" | "developers" | null>(null);
  const [mobile, setMobile] = useState(false);
  const [feature, setFeature] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [selection, setSelection] = useState<PlanSelection>();
  const [legalDocs, setLegalDocs] = useState<LegalDocsModule["legalDocuments"] | null>(null);
  const clusterEntry = user?.destination.startsWith("/dashboard/") ? "/onboarding/launch" : user?.destination;

  useEffect(() => {
    if (pathname === "/pricing") { router.prefetch("/docs"); return; }
    if (pathname === "/docs") { router.prefetch("/pricing"); return; }
    if (pathname !== "/") return;
    router.prefetch("/pricing");
    router.prefetch("/docs");
    if (user) { router.prefetch(clusterEntry ?? user.destination); return; }
    router.prefetch("/authenticate/login");
    router.prefetch("/authenticate/register");
  }, [pathname, router, user, clusterEntry]);

  useEffect(() => {
    if ((panel !== "terms" && panel !== "privacy") || legalDocs) return;
    let active = true;
    import("@/lib/legal/documents").then(mod => {
      if (active) setLegalDocs(mod.legalDocuments);
    }).catch(() => {});
    return () => { active = false; };
  }, [panel, legalDocs]);

  function open(next: Panel, plan?: PlanSelection) {
    if (next === "docs") {
      dialog.current?.close();
      setMobile(false);
      setMenu(null);
      openedByHover.current = null;
      router.push("/docs");
      return;
    }
    if (next === "signin" || next === "start") {
      setMobile(false);
      setMenu(null);
      openedByHover.current = null;
      router.push(clusterEntry ?? (next === "start" ? "/authenticate/register" : "/authenticate/login"), { transitionTypes: [user ? "cluster-entry" : "auth-entry"] });
      return;
    }
    setSelection(plan);
    setPanel(next);
    setFeature(null);
    setMenu(null);
    openedByHover.current = null;
    setMobile(false);
    setSaved(false);
    setSaveError("");
    dialog.current?.showModal();
  }

  function showFeature(index: number) {
    setFeature(index);
    setMenu(null);
    openedByHover.current = null;
    dialog.current?.showModal();
  }

  function toggleDropdown(target: "product" | "developers") {
    if (menu === target && openedByHover.current === target) {
      // Keep the menu pinned open when a user moves over the button and clicks it.
      openedByHover.current = null;
      return;
    }
    openedByHover.current = null;
    setMenu(menu === target ? null : target);
  }

  useEffect(() => {
    if (!menu) return;
    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && navRef.current?.contains(target)) {
        if (target instanceof Element && target.closest(".nav-dropdown")) return;
      }
      openedByHover.current = null;
      setMenu(null);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        openedByHover.current = null;
        setMenu(null);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menu]);

  useEffect(() => {
    if (!mobile) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMobile(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobile]);

  const docsActive = pathname === "/docs" || pathname.startsWith("/docs/");

  return (
    <Actions.Provider value={{ open, showFeature, user }}>
      {!authPage && <header className="site-header">
        <div className="nav-container">
          <div className="nav-left">
            <ViewTransition name="auth-brand" default="none" share={{ "auth-entry": "auth-entry-morph", "cluster-entry": "cluster-brand-morph", default: "none" }}><Brand /></ViewTransition>
            <nav ref={navRef} className="desktop-nav" aria-label="Primary">
              <div className="nav-dropdown"
                onPointerEnter={event => {
                  if (event.pointerType === "mouse" && menu !== "product") {
                    openedByHover.current = "product";
                    setMenu("product");
                  }
                }}
                onPointerLeave={event => {
                  if (event.pointerType === "mouse" && openedByHover.current === "product") {
                    openedByHover.current = null;
                    setMenu(current => current === "product" ? null : current);
                  }
                }}
                onBlur={event => {
                  if (!event.currentTarget.contains(event.relatedTarget)) {
                    if (openedByHover.current === "product") openedByHover.current = null;
                    setMenu(current => current === "product" ? null : current);
                  }
                }}
              >
                <button
                  type="button"
                  className="nav-link"
                  aria-expanded={menu === "product"}
                  aria-controls="nav-menu-product"
                  onClick={() => toggleDropdown("product")}
                >
                  Product <CaretDown size={12} />
                </button>
                {menu === "product" && (
                  <div id="nav-menu-product" className="dropdown">
                    <Link href="/#platform" onClick={() => { openedByHover.current = null; setMenu(null); }}>
                      <Database size={18} />
                      <span>
                        Platform overview
                        <small>Your databases, connected.</small>
                      </span>
                    </Link>
                    <Link href="/infrastructure" aria-current={pathname === "/infrastructure" ? "page" : undefined} onClick={() => { openedByHover.current = null; setMenu(null); }}>
                      <GridFour size={18} />
                      <span>
                        Distributed infrastructure
                        <small>Explore sharding and replication.</small>
                      </span>
                    </Link>
                  </div>
                )}
              </div>
              <div className="nav-dropdown"
                onPointerEnter={event => {
                  if (event.pointerType === "mouse" && menu !== "developers") {
                    openedByHover.current = "developers";
                    setMenu("developers");
                  }
                }}
                onPointerLeave={event => {
                  if (event.pointerType === "mouse" && openedByHover.current === "developers") {
                    openedByHover.current = null;
                    setMenu(current => current === "developers" ? null : current);
                  }
                }}
                onBlur={event => {
                  if (!event.currentTarget.contains(event.relatedTarget)) {
                    if (openedByHover.current === "developers") openedByHover.current = null;
                    setMenu(current => current === "developers" ? null : current);
                  }
                }}
              >
                <button
                  type="button"
                  className="nav-link"
                  aria-expanded={menu === "developers"}
                  aria-controls="nav-menu-developers"
                  onClick={() => toggleDropdown("developers")}
                >
                  Developers <CaretDown size={12} />
                </button>
                {menu === "developers" && (
                  <div id="nav-menu-developers" className="dropdown">
                    <Link href="/docs#quickstart" onClick={() => { openedByHover.current = null; setMenu(null); }}>
                      <TerminalWindow size={18} />
                      <span>
                        Quickstart<small>Meet your new control plane.</small>
                      </span>
                    </Link>
                    <Link href="/query-studio" aria-current={pathname === "/query-studio" ? "page" : undefined} onClick={() => { openedByHover.current = null; setMenu(null); }}>
                      <Code size={18} />
                      <span>
                        Query Studio<small>One workspace for your data.</small>
                      </span>
                    </Link>
                  </div>
                )}
              </div>
              <Link className="nav-link" href="/pricing" transitionTypes={["site-navigation"]} aria-current={pathname === "/pricing" ? "page" : undefined}>Pricing</Link>
              <Link className="nav-link" href="/docs" aria-current={docsActive ? "page" : undefined}>Docs</Link>
              <button type="button" className="nav-link" onClick={() => open("faq")}>
                FAQ
              </button>
            </nav>
          </div>
          <div className="nav-actions">
            {user ? <><span className="nav-user-name" title={user.fullName}>{user.fullName}</span><Link className="button button-primary button-small" href={clusterEntry ?? user.destination} transitionTypes={["cluster-entry"]}>Open cluster</Link></> : <>
            <Link
              className="button button-small sign-in"
              href="/authenticate/login"
              transitionTypes={["auth-entry"]}
            >
              Sign in
            </Link>
            <button
              type="button"
              className="button button-primary button-small"
              onClick={() => open("start")}
            >
              Start your cluster
            </button>
            </>}
            <button
              type="button"
              className="mobile-toggle"
              aria-label={mobile ? "Close navigation" : "Open navigation"}
              aria-expanded={mobile}
              onClick={() => setMobile(!mobile)}
            >
              {mobile ? <X size={22} /> : <List size={22} />}
            </button>
          </div>
        </div>
        {mobile && (
          <nav className="mobile-nav" aria-label="Mobile navigation">
            {user && <span className="mobile-user-name">{user.fullName}</span>}
            <span className="mobile-nav-group">Product</span>
            <Link href="/#platform" onClick={() => setMobile(false)}>Platform overview</Link>
            <Link href="/infrastructure" aria-current={pathname === "/infrastructure" ? "page" : undefined} onClick={() => setMobile(false)}>Distributed infrastructure</Link>
            <span className="mobile-nav-group">Developers</span>
            <Link href="/docs#quickstart" onClick={() => setMobile(false)}>Quickstart</Link>
            <Link href="/query-studio" aria-current={pathname === "/query-studio" ? "page" : undefined} onClick={() => setMobile(false)}>Query Studio</Link>
            <Link href="/docs" aria-current={docsActive ? "page" : undefined} onClick={() => setMobile(false)}>Documentation</Link>
            <span className="mobile-nav-group">More</span>
            <Link href="/pricing" transitionTypes={["site-navigation"]} aria-current={pathname === "/pricing" ? "page" : undefined} onClick={() => setMobile(false)}>Pricing</Link>
            <button type="button" onClick={() => open("faq")}>FAQ</button>
            <Link className={user ? "button button-primary" : undefined} href={clusterEntry ?? "/authenticate/login"} transitionTypes={[user ? "cluster-entry" : "auth-entry"]} onClick={() => setMobile(false)}>{user ? "Open cluster" : "Sign in"}</Link>
          </nav>
        )}
      </header>}

      {children}
      {!authPage && <footer className="site-footer">
        <div className="footer-container">
          <div className="footer-brand">
            <Brand />
            <span>Infrastructure without boundaries.</span>
          </div>
          <div className="footer-links">
            <Link href="/infrastructure">Infrastructure</Link>
            <Link href="/query-studio">Query Studio</Link>
            <Link href="/docs">Documentation</Link>
            <Link href="/pricing" transitionTypes={["site-navigation"]}>Pricing</Link>
            <button type="button" onClick={() => open("faq")}>FAQ</button>
            <span className="footer-divider" />
            <span>© 2026 Pollybase</span>
          </div>
        </div>
      </footer>}

      <dialog
        ref={dialog}
        className="dialog"
        aria-label={
          feature !== null ? features[feature].title : `${panel} information`
        }
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className="dialog-body">
          <button
            type="button"
            className="dialog-close"
            aria-label="Close dialog"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
          {feature !== null ? (
            <>
              <div className="dialog-icon">
                <Database size={24} />
              </div>
              <h2>{features[feature].title}</h2>
              <p>{features[feature].detail}</p>
              <button
                type="button"
                className="button button-primary"
                onClick={() => open("start")}
              >
                Configure a cluster <ArrowRight size={15} />
              </button>
            </>
          ) : panel === "start" ? (
            <>
              <div className="dialog-icon">
                <Database size={24} />
              </div>
              <h2>
                {saved
                  ? "Your cluster draft is ready."
                  : "Start with your infrastructure."}
              </h2>
              {saved ? (
                <>
                  <p>
                    Your configuration is saved in this browser. Connecting
                    providers and deploying a cluster requires a connected
                    Pollybase backend.
                  </p>
                  <button
                    type="button"
                    className="button"
                    onClick={() => dialog.current?.close()}
                  >
                    Back to the platform
                  </button>
                </>
              ) : (
                <>
                  <p>
                    {selection ? `Create a local draft for ${selection.plan}${selection.billing ? ` with ${selection.billing} billing` : ""}.` : "Create a local configuration draft for your first cluster."}
                  </p>
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      const data = new FormData(event.currentTarget);
                      try {
                        localStorage.setItem(
                          "polybase-cluster-draft",
                          JSON.stringify({ ...Object.fromEntries(data), ...selection }),
                        );
                        setSaved(true);
                      } catch {
                        setSaveError(
                          "Your browser could not save this draft. Please allow local storage and try again.",
                        );
                      }
                    }}
                  >
                    <label>
                      Cluster name
                      <input
                        name="name"
                        placeholder="production-cluster"
                        required
                        pattern="[a-zA-Z0-9-]+"
                        title="Use letters, numbers, and hyphens"
                        maxLength={60}
                      />
                    </label>
                    <div className="form-grid">
                      <label>
                        Database
                        <select name="database">
                          <option>PostgreSQL</option>
                          <option>MySQL</option>
                          <option>MongoDB</option>
                        </select>
                      </label>
                      <label>
                        Provider
                        <select name="provider">
                          <option>AWS RDS</option>
                          <option>Neon</option>
                          <option>Supabase</option>
                          <option>MongoDB Atlas</option>
                          <option>Self-hosted</option>
                        </select>
                      </label>
                    </div>
                    {saveError && <p role="alert">{saveError}</p>}
                    <button className="button button-primary" type="submit">
                      Save cluster draft <ArrowRight size={15} />
                    </button>
                    <small className="form-note">
                      Saved locally. No infrastructure is provisioned.
                    </small>
                  </form>
                </>
              )}
            </>
          ) : panel === "docs" ? (
            <>
              <div className="dialog-icon">
                <TerminalWindow size={24} />
              </div>
              <h2>A familiar stack. One control plane.</h2>
              <p>Plan your first Pollybase cluster in three steps.</p>
              <ol className="docs-steps">
                <li>
                  <strong>Connect your databases</strong>
                  <span>
                    Choose PostgreSQL, MySQL, or MongoDB and identify the
                    providers you want to connect.
                  </span>
                </li>
                <li>
                  <strong>Choose your topology</strong>
                  <span>
                    Plan distribution, mirroring, or a warehouse. Validate
                    capacity and recovery objectives before deploying.
                  </span>
                </li>
                <li>
                  <strong>Run an agent in your VPC</strong>
                  <span>
                    Agents execute approved changes inside your private network
                    over mTLS.
                  </span>
                </li>
              </ol>
              <div className="notice">
                This preview includes the landing page and local configuration
                drafts. Agent installation and provider connections need a
                backend integration.
              </div>
              <button
                type="button"
                className="button button-primary"
                onClick={() => open("start")}
              >
                Create a configuration draft <ArrowRight size={15} />
              </button>
            </>
          ) : panel === "faq" ? (
            <>
              <h2>A little more clarity.</h2>
              <div className="faq-list">
                {[
                  [
                    "Do I need to move my databases?",
                    "The design centers on connecting your existing databases across providers. Your infrastructure remains in your own accounts.",
                  ],
                  [
                    "What is a RAID-inspired topology?",
                    "It applies distribution and mirroring concepts to database nodes, allowing you to plan capacity and redundancy across providers.",
                  ],
                  [
                    "Where do agents run?",
                    "Agents are designed to run inside your private VPC, using mTLS to communicate with the control plane.",
                  ],
                  [
                    "Can I deploy from this preview?",
                    "This build supports local configuration drafts. Live deployment, authentication, and provider connections require a backend integration.",
                  ],
                ].map(([question, answer]) => (
                  <details key={question}>
                    <summary>{question}</summary>
                    <p>{answer}</p>
                  </details>
                ))}
              </div>
            </>
          ) : panel === "terms" || panel === "privacy" ? (
            legalDocs ? (
              <>
                <h2>{legalDocs[panel].title}</h2>
                <p>Draft for review</p>
                <p>{legalDocs[panel].introduction}</p>
                {legalDocs[panel].sections.map((section, index) => <section key={section.title}><h3>{index + 1}. {section.title}</h3><p>{section.text}</p></section>)}
                <p>Contact: <a href={`mailto:${legalDocs[panel].contactEmail}`}>{legalDocs[panel].contactEmail}</a></p>
                {panel === "privacy" && <section><h3>Official references</h3><ul>{legalDocs.privacy.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a></li>)}</ul></section>}
              </>
            ) : <p role="status">Loading document…</p>
          ) : panel === "sales" ? (
            <>
              <div className="dialog-icon"><GridFour size={24} /></div>
              <h2>{selection?.plan ?? "Enterprise"} inquiries</h2>
              <p>Paid plans are not available for activation yet. Contact us about {selection?.plan ?? "Enterprise"}{selection?.billing ? ` with ${selection.billing} billing` : ""}, or return to pricing and start free with Developer.</p>
              <a className="button button-primary" href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Pollybase ${selection?.plan ?? "Enterprise"} inquiry`)}`}>Contact sales <ArrowRight size={15} /></a>
              <button type="button" className="button" onClick={() => dialog.current?.close()}>Back to plans</button>
            </>
          ) : (
            <>
              <div className="dialog-icon">
                <LockKey size={24} />
              </div>
              <h2>Your control plane awaits.</h2>
              <p>
                Account sign-in will be available when an authentication
                provider is connected. For now, explore the platform or save a
                cluster configuration locally.
              </p>
              <button
                type="button"
                className="button button-primary"
                onClick={() => open("start")}
              >
                Create a local draft <ArrowRight size={15} />
              </button>
            </>
          )}
        </div>
      </dialog>
    </Actions.Provider>
  );
}
