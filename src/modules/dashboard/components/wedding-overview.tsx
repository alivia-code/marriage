"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { photoUrl } from "@/modules/website/personalization";
import { readCouplePhoto, workspaceApi, type WeddingSummary, type WorkspaceAccount } from "../workspace-api";
import { SetupIcon, WeddingSetupFrame } from "./wedding-setup-frame";
import styles from "../styles/wedding-setup.module.css";

const dateFormat = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const indianCalendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" });

function WeddingCountdown({ date }: { date: string }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const interval = window.setInterval(update, 1_000);
    return () => window.clearInterval(interval);
  }, []);

  if (now === null) return null;
  const today = indianCalendar.format(now);
  if (date <= today) return <p className={styles.countdownMessage}>{date === today ? "Today is your wedding day!" : "Your wedding day has passed."}</p>;

  const total = Math.max(0, Math.ceil((Date.parse(`${date}T00:00:00+05:30`) - now) / 1_000));
  const units = [
    ["Days", Math.floor(total / 86_400)],
    ["Hours", Math.floor(total / 3_600) % 24],
    ["Minutes", Math.floor(total / 60) % 60],
    ["Seconds", total % 60],
  ] as const;

  return <section className={styles.countdown} aria-labelledby="countdown-title">
    <h2 id="countdown-title" className={styles.eyebrow}>Counting Down to the Big Day</h2>
    <dl>
      {units.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{String(value).padStart(2, "0")}</dd></div>)}
    </dl>
  </section>;
}

export function WeddingOverview() {
  const router = useRouter();
  const [account, setAccount] = useState<WorkspaceAccount | null>(null);
  const [wedding, setWedding] = useState<WeddingSummary | null>(null);
  const [error, setError] = useState("");
  const [couplePhoto, setCouplePhoto] = useState<{ weddingId: string; photo: string | null }>();
  const weddingId = wedding?.id;

  const load = useCallback(async () => {
    setError("");
    try {
      const { user } = await workspaceApi<{ user: WorkspaceAccount }>("/api/v1/auth/me");
      setAccount(user);
      if (!user.phoneNumber) {
        router.replace("/complete-profile");
        return;
      }
      const result = await workspaceApi<{ wedding: WeddingSummary | null }>("/api/v1/weddings");
      if (!result.wedding) router.replace("/dashboard");
      else setWedding(result.wedding);
    } catch (cause) {
      if (cause instanceof Error && /authentication is required/i.test(cause.message)) router.replace("/login");
      else setError(cause instanceof Error ? cause.message : "Unable to load your wedding overview.");
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!weddingId) return;
    const controller = new AbortController();
    readCouplePhoto(weddingId, controller.signal).then(
      ({ photo }) => { if (!controller.signal.aborted) setCouplePhoto({ weddingId, photo }); },
      () => { if (!controller.signal.aborted) setCouplePhoto({ weddingId, photo: null }); },
    );
    return () => controller.abort();
  }, [weddingId]);

  if (!wedding) return <WeddingSetupFrame name={account?.fullName}>
    <main className={styles.overviewMain}>
      {error ? <div className={styles.overviewCard}>
        <p className={styles.error} role="alert">{error}</p>
        <button className={styles.primary} type="button" onClick={() => void load()}>Retry</button>
      </div> : <p role="status">Loading your wedding overview…</p>}
    </main>
  </WeddingSetupFrame>;

  const { venue, city, state, country } = wedding.location;
  const location = [venue, city, state, country].filter(Boolean).join(", ");
  const isAdmin = wedding.role === "ADMIN";
  const preview = isAdmin ? `/dashboard/website/preview/${wedding.id}` : null;
  const publicWebsite = wedding.websiteVisibility === "PUBLIC" ? `/w/${wedding.slug}` : null;
  const photo = couplePhoto?.weddingId === wedding.id ? couplePhoto.photo : undefined;

  return <WeddingSetupFrame name={account?.fullName}>
    <main className={styles.overviewMain}>
      <article className={styles.overviewCard} aria-labelledby="wedding-overview-title">
        <p className={styles.eyebrow}>Wedding Overview</p>
        <h1 id="wedding-overview-title">{wedding.weddingTitle}</h1>
        <p className={styles.subtitle}>Your wedding workspace is ready.</p>
        <div className={styles.overviewPhoto}>
          {photo ? <Image src={photoUrl(photo)} alt="Your couple photo" fill unoptimized /> :
            <div className={styles.overviewPhotoFallback}>
              <SetupIcon name="favorite" />
              <span>{photo === undefined ? "Loading couple photo…" : "No couple photo yet"}</span>
            </div>}
        </div>
        <div className={styles.weddingFacts}>
          <div><SetupIcon name="calendar_today" />{wedding.weddingDate ? <time dateTime={wedding.weddingDate}>{dateFormat.format(new Date(`${wedding.weddingDate}T00:00:00Z`))}</time> : <span>Date to be set</span>}</div>
          <div><SetupIcon name="location_on" /><span>{location || "Location to be set"}</span></div>
        </div>
        {wedding.weddingDate && <WeddingCountdown date={wedding.weddingDate} />}
        <div className={styles.overviewActions}>
          <a href="/dashboard" className={styles.primary}>Go to Dashboard</a>
          {isAdmin && <a href="/dashboard#profile" className={styles.secondary}>Edit Wedding Details</a>}
        </div>
        {preview ? <a className={styles.previewLink} href={preview}>Preview Guest Website</a>
          : publicWebsite && <a className={styles.previewLink} href={publicWebsite}>Open Guest Website</a>}
      </article>
    </main>
  </WeddingSetupFrame>;
}
