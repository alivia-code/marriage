import type { WeddingSide } from "@/modules/guests/domain/wedding-side";
import styles from "../styles/dashboard.module.css";

export type Guest = { _id: string; fullName: string; allowedHeadcount?: number; phoneNumber?: string; email?: string; familyGroupId?: string; notes?: string; side?: WeddingSide | null };
export type Family = { _id: string; familyName: string; side?: WeddingSide | null };
export type GuestEventOption = { id: string; title: string; dateLabel: string; venue: string };
export type RecipientSelection = { type: "GUEST" | "FAMILY"; id: string };

export function sideLabel(side?: WeddingSide | null) {
  return side === "BRIDE" ? "Bride’s side" : side === "GROOM" ? "Groom’s side" : "Side not specified";
}

export function GuestRecipientPicker({ selection, onChange, guests, families, disabled }: {
  selection: RecipientSelection; onChange: (selection: RecipientSelection) => void;
  guests: Guest[]; families: Family[]; disabled?: boolean;
}) {
  const isFamily = selection.type === "FAMILY";
  const guest = isFamily ? undefined : guests.find((entry) => entry._id === selection.id);
  const family = families.find((entry) => entry._id === (isFamily ? selection.id : guest?.familyGroupId));
  const members = isFamily && family ? guests.filter((entry) => entry.familyGroupId === family._id) : [];

  return <div className={styles.recipientPicker}>
    <label>Guest name
      <select disabled={disabled || (!guests.length && !families.length)} value={selection.id ? `${selection.type}:${selection.id}` : ""} onChange={(event) => {
        const [type, id = ""] = event.target.value.split(":");
        onChange({ type: type === "FAMILY" ? "FAMILY" : "GUEST", id });
      }}>
        <option value="">Choose a guest</option>
        {guests.length > 0 && <optgroup label="Guests">{guests.map((entry) =>
          <option key={entry._id} value={`GUEST:${entry._id}`}>{entry.fullName}</option>)}</optgroup>}
        {families.length > 0 && <optgroup label="Existing family groups">{families.map((entry) =>
          <option key={entry._id} value={`FAMILY:${entry._id}`}>{entry.familyName}</option>)}</optgroup>}
      </select>
    </label>
    {!guests.length && !families.length && <p className={styles.guestFieldHelp}>Add a guest first.</p>}
    {guest && <div className={styles.recipientDetails}>
      <strong>{guest.fullName}</strong>
      <p>Allowed headcount for new invitations {guest.allowedHeadcount ?? 1}</p>
      <p>{[sideLabel(guest.side), family?.familyName].filter(Boolean).join(" · ")}</p>
      <p>{[guest.email || "No email on file", guest.phoneNumber].filter(Boolean).join(" · ")}</p>
    </div>}
    {isFamily && family && <div className={styles.recipientDetails}>
      <strong>{family.familyName}</strong>
      <p>{sideLabel(family.side)} · {members.length === 1 ? "1 member" : `${members.length} members`}</p>
      {members.length > 0 && <p>{members.map((member) => member.fullName).join(", ")}</p>}
    </div>}
  </div>;
}

export function GuestEventChoices({ events, selected, onChange, disabled, label }: {
  events: GuestEventOption[]; selected: string[]; onChange: (id: string, checked: boolean) => void;
  disabled?: boolean; label: string;
}) {
  return <fieldset className={styles.guestEventChoices} disabled={disabled}>
    <legend>{label}</legend>
    {events.map((event) => <label className={styles.guestEventChoice} key={event.id}>
      <input type="checkbox" checked={selected.includes(event.id)} onChange={(change) => onChange(event.id, change.target.checked)} />
      <span>{event.title}{(event.dateLabel || event.venue) && <small>{[event.dateLabel, event.venue].filter(Boolean).join(" · ")}</small>}</span>
    </label>)}
  </fieldset>;
}
