"use client";

import { useEffect, useRef } from "react";
import styles from "@/modules/dashboard/styles/dashboard.module.css";

export function RecoveryCodeCard({ code, onDone }: { code: string; onDone: () => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus(); }, []);

  return <main className={styles.authPage}><section className={styles.authCard} aria-labelledby="recovery-code-title">
    <h1 id="recovery-code-title" tabIndex={-1} ref={title}>Save your recovery code</h1>
    <p>Keep this code in a password manager or write it down and store it somewhere safe. You’ll need it if you forget your password.</p>
    <p><code className={styles.recoveryCode}>{code}</code></p>
    <p>This code is shown once. Anyone who has it and knows your number can reset your password.</p>
    <button className={styles.primary} type="button" onClick={onDone}>I’ve saved my code</button>
  </section></main>;
}
