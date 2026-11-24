"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { workspaceApi } from "../workspace-api";
import styles from "../styles/wedding-setup.module.css";

export function SetupIcon({ name }: { name: string }) {
  return <span className={`material-symbols-outlined ${styles.icon}`} aria-hidden="true">{name}</span>;
}

export function WeddingSetupFrame({ name, onboarding, showRecoveryCode, children }: {
  name?: string;
  onboarding?: boolean;
  showRecoveryCode?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setSigningOut(true);
    setError("");
    try {
      await workspaceApi("/api/v1/auth/logout", { method: "POST" });
      router.replace("/");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign out.");
      setSigningOut(false);
    }
  }

  return <div className={`${styles.page} ${onboarding ? styles.onboardingPage : styles.overviewPage}`}>
    <header className={styles.header}>
      <div className={styles.frameRow}>
        <span className={styles.brand}>
          {onboarding && <span className={styles.mark} aria-hidden="true">M</span>}
          <span><strong>Make My Marriage</strong>{onboarding && <small>Bridal Concierge</small>}</span>
        </span>
        {name && <div className={styles.account}>
          {!onboarding && <span className={styles.accountName}><span className={styles.avatar} aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>{name}</span>}
          {showRecoveryCode && <a href="/account/recovery-code" target="_blank" rel="noreferrer" aria-label="Recovery code (opens in a new tab)">Recovery code</a>}
          <button className={styles.signOut} type="button" onClick={() => void signOut()} disabled={signingOut}>{signingOut ? "Signing out…" : "Sign Out"}</button>
        </div>}
      </div>
    </header>
    {error && <p className={styles.frameError} role="alert">{error}</p>}
    {children}
    <footer className={styles.footer}>
      <div className={styles.frameRow}><span>Make My Marriage</span><span>© {new Date().getFullYear()} Make My Marriage. All rights reserved.</span></div>
    </footer>
  </div>;
}
