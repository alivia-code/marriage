"use client";

import { useEffect, useState, type FormEvent } from "react";
import styles from "@/modules/website/styles/public-wedding-homepage.module.css";

type Guest = { id: string; fullName: string };
type Song = { id: string; title: string; artist: string; link?: string; dedication?: string; suggestedBy: string; votes: number };

export function GuestMusicWidget({ token, guests }: { token?: string; guests: Guest[] }) {
  const [songs, setSongs] = useState<Song[]>([]);
  const [guestId, setGuestId] = useState(guests[0]?.id ?? "");
  const [busy, setBusy] = useState(Boolean(token));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!token) return;
    let active = true;
    void fetch(`/api/v1/guest/invitation/${token}/songs`).then(async (response) => {
      const result = await response.json() as { success: boolean; message?: string; data?: { songs: Song[] } };
      if (!response.ok || !result.success || !result.data) throw new Error(result.message ?? "Could not load the song queue.");
      if (active) setSongs(result.data.songs);
    }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load the song queue."); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [token, refreshKey]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !guestId || saving) return;
    setSaving(true); setError(""); setMessage("");
    const form = event.currentTarget;
    const values = new FormData(form);
    try {
      const response = await fetch(`/api/v1/guest/invitation/${token}/songs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ guestId, title: values.get("title"), artist: values.get("artist"), link: values.get("link"), dedication: values.get("dedication") }) });
      const result = await response.json() as { success: boolean; message?: string };
      if (!response.ok || !result.success) throw new Error(result.message ?? "Song suggestion could not be saved.");
      form.reset(); setMessage("Song suggestion added to the guest queue."); setRefreshKey((value) => value + 1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Song suggestion could not be saved."); }
    finally { setSaving(false); }
  }

  async function vote(songId: string) {
    if (!token || !guestId || saving) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/v1/guest/invitation/${token}/songs/${songId}/vote`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ guestId }) });
      const result = await response.json() as { success: boolean; message?: string };
      if (!response.ok || !result.success) throw new Error(result.message ?? "Your vote could not be saved.");
      setMessage("Your vote is recorded."); setRefreshKey((value) => value + 1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Your vote could not be saved."); }
    finally { setSaving(false); }
  }

  if (!token) return <p className={styles.unavailableNote}>Song suggestions and voting are available through your personal invitation link.</p>;
  return <>
    <div className={styles.songForm}>
      <label>Responding as<select value={guestId} onChange={(event) => setGuestId(event.target.value)} required><option value="" disabled>Choose your name</option>{guests.map((guest) => <option key={guest.id} value={guest.id}>{guest.fullName}</option>)}</select></label>
      <form onSubmit={submit}>
        <label>Song title <span>*</span><input name="title" required maxLength={160} /></label>
        <label>Artist / composer <span>*</span><input name="artist" required maxLength={120} /></label>
        <label>Music link <span>(Spotify or YouTube)</span><input name="link" type="url" maxLength={500} placeholder="https://" /></label>
        <label>Dedication note<textarea name="dedication" maxLength={500} rows={3} /></label>
        <button className={styles.primaryButton} disabled={saving || !guestId} type="submit">{saving ? "Saving…" : "Suggest a song"}</button>
      </form>
    </div>
    {error && <p className={styles.unavailableNote} role="alert">{error}</p>}{message && <p className={styles.unavailableNote} role="status">{message}</p>}
    <div className={styles.songQueue}>
      <div className={styles.queueHeading}><div><p className={styles.eyebrow}>Guest playlist</p><h3>Song suggestions</h3></div><span className={styles.queueCount}>{busy ? "Loading…" : `${songs.length} tracks`}</span></div>
      {!busy && !error && !songs.length && <p className={styles.unavailableNote}>No songs have been suggested yet.</p>}
      {songs.map((song) => <article className={styles.songRow} key={song.id}>
        <span className={styles.songDisc} aria-hidden="true"><span className="material-symbols-outlined">music_note</span></span>
        <div className={styles.songDetails}><h4>{song.title}</h4><p>{song.artist} · Suggested by {song.suggestedBy}</p>{song.link && <a href={song.link} rel="noreferrer" target="_blank">Open music link</a>}{song.dedication && <p>{song.dedication}</p>}</div>
        <button className={styles.voteButton} disabled={saving || !guestId} aria-label={`Vote for ${song.title}; ${song.votes} votes`} onClick={() => void vote(song.id)} type="button"><span className="material-symbols-outlined" aria-hidden="true">thumb_up</span>{song.votes}</button>
      </article>)}
    </div>
  </>;
}
