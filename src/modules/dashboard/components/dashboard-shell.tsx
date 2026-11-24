"use client";

import { useEffect, useState, type ReactNode } from "react";
import styles from "../styles/workspace.module.css";

const navigation = [
  ["overview", "grid_view", "Dashboard"],
  ["events", "calendar_month", "Events & Calendar"],
  ["tasks", "checklist", "Tasks & Checklist"],
  ["budget", "account_balance_wallet", "Budget & Expenses"],
  ["guests", "groups", "Guests & Families"],
  ["invitations", "mail", "Invitations"],
  ["rsvp", "how_to_reg", "RSVP Breakdown"],
  ["website", "web", "Website Builder"],
  ["profile", "settings", "Wedding Details"],
  ["partner", "group_add", "Members"],
] as const;

const eventsNavigation = [
  ["overview", "grid_view", "Overview"],
  ["events", "calendar_month", "Events & Calendar"],
  ["tasks", "checklist", "Tasks & Checklist"],
  ["budget", "account_balance_wallet", "Budget & Expenses"],
  ["guests", "groups", "Guests & RSVP"],
  ["venue", "storefront", "Venue Details"],
  ["invitations", "mail", "Invitations"],
  ["profile", "settings", "Settings"],
] as const;

export type WorkspaceSection = typeof navigation[number][0] | "add-guest" | "venue";
export const plannerSections: readonly WorkspaceSection[] = ["overview", "events", "tasks", "budget", "guests", "add-guest", "invitations", "rsvp"];

export function useWorkspaceSection(ready: boolean, budgetPage: boolean) {
  const [hashSection, setSection] = useState<WorkspaceSection>("overview");
  const section = budgetPage ? "budget" : hashSection;
  useEffect(() => {
    if (budgetPage) return;
    const sync = () => {
      const id = window.location.hash.slice(1);
      setSection(id === "add-guest" || id === "venue" ? id : navigation.find(([key]) => key === id)?.[0] ?? "overview");
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [budgetPage]);
  useEffect(() => {
    if (!ready) return;
    const frame = requestAnimationFrame(() => {
      if (section === "add-guest" || section === "invitations" || section === "venue") document.getElementById(section)?.scrollIntoView({ block: "start" });
      else window.scrollTo({ top: 0, behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [ready, section]);
  return section;
}

export function WorkspaceIcon({ name }: { name: string }) {
  return <span className={`material-symbols-outlined ${styles.icon}`} aria-hidden="true">{name}</span>;
}

export function DashboardShell({ section, budgetPage, title, location, admin, hasWedding, preview, publicUrl, showRecoveryCode, signingOut, onSignOut, confirmBudgetNavigation, children }: {
  section: WorkspaceSection; budgetPage: boolean; title: string; location: string; admin: boolean; hasWedding: boolean; preview?: string; publicUrl?: string;
  showRecoveryCode: boolean; signingOut: boolean; onSignOut: () => void; confirmBudgetNavigation: () => boolean; children: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const eventsView = section === "events" && hasWedding;
  const links = eventsView && admin ? eventsNavigation : navigation;
  const active = section === "add-guest" ? "guests" : section === "venue" ? "profile" : section;
  const label = navigation.find(([id]) => id === active)?.[2] ?? "Dashboard";
  function sectionHref(id: WorkspaceSection) {
    if (id === "budget") return "/dashboard/budget";
    if (!budgetPage) return `#${id}`;
    return id === "overview" ? "/dashboard" : `/dashboard#${id}`;
  }
  return <div className={styles.shell} data-events-view={eventsView}>
    <a href="#workspace-content" className={styles.skip} onClick={(event) => {
      event.preventDefault();
      document.getElementById("workspace-content")?.focus();
    }}>Skip to content</a>
    <aside className={styles.sidebar}>
      <div className={styles.brandRow}>
        <a href={sectionHref("overview")} className={styles.brand} onClick={() => setMenuOpen(false)}>
          {!eventsView && <span className={styles.mark}>M</span>}
          <span><strong>Make My Marriage</strong>{!eventsView && <small>Atelier Suite</small>}</span>
        </a>
        {(hasWedding || publicUrl) && <button className={styles.menuButton} type="button" aria-controls="workspace-navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
          <WorkspaceIcon name={menuOpen ? "close" : "menu"} /> <span>{menuOpen ? "Close menu" : "Menu"}</span>
        </button>}
      </div>
      <nav id="workspace-navigation" aria-label="Wedding workspace" className={styles.navigation} data-open={menuOpen}>
        {hasWedding && links.filter(([id]) => admin || plannerSections.includes(id)).map(([id, icon, name]) => (
          <a key={id} href={sectionHref(id)} aria-current={active === id ? "location" : undefined} onClick={(event) => {
            const leavesDashboard = id === "budget" && !budgetPage && event.button === 0 &&
              !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
            if (leavesDashboard && !confirmBudgetNavigation()) {
              event.preventDefault();
              return;
            }
            setMenuOpen(false);
          }}><WorkspaceIcon name={icon} />{name}</a>
        ))}
        {!eventsView && hasWedding && <a href="/dashboard/overview"><WorkspaceIcon name="favorite" />Wedding Overview</a>}
        {!eventsView && publicUrl && <a href={publicUrl}><WorkspaceIcon name="open_in_new" />Guest Wedding Website</a>}
        {showRecoveryCode && <a href="/account/recovery-code" target="_blank" rel="noreferrer" aria-label="Recovery code (opens in a new tab)" onClick={() => setMenuOpen(false)}>
          <WorkspaceIcon name="lock" />Recovery code
        </a>}
      </nav>
      {!eventsView && <div className={styles.sidebarFooter}>
        <span className={styles.avatar} aria-hidden="true">{title.trim().charAt(0).toUpperCase() || "M"}</span>
        <div><strong>{title}</strong>{location && <small>{location}</small>}</div>
      </div>}
    </aside>
    <div className={styles.viewport}>
      {eventsView ? <header className={`${styles.bar} ${styles.eventsBar}`}>
        <span className={styles.eventsTitle} title={title}>{title}</span>
        <button type="button" className={styles.signOut} disabled={signingOut} onClick={onSignOut}><WorkspaceIcon name="logout" /> Sign out</button>
        {admin && <a href="#profile" className={styles.eventsProfile} aria-label="Wedding settings"><WorkspaceIcon name="person" /></a>}
      </header> : <header className={styles.bar}>
        <div className={styles.breadcrumb}><span>Workspace</span><strong>{label}</strong></div>
        <div className={styles.actions}>
          {preview && <a className={styles.secondary} href={preview} target="_blank" rel="noreferrer"><WorkspaceIcon name="visibility" /> Preview website</a>}
          {hasWedding && <a className={styles.primary} href={sectionHref("add-guest")}><WorkspaceIcon name="add" /> Add guest</a>}
          <button type="button" className={styles.signOut} disabled={signingOut} onClick={onSignOut}>Sign out</button>
        </div>
      </header>}
      <main id="workspace-content" tabIndex={-1} className={styles.content}>{children}</main>
    </div>
  </div>;
}
