// Illustrations from the approved Stitch export, colored by the active wedding theme.

export function SeedMotif() {
  return (
    <svg aria-hidden="true" focusable="false" fill="none" height="14" viewBox="0 0 28 14" width="28">
      <path d="M1 7C6 7 9 2 14 2C19 2 22 7 27 7C22 7 19 12 14 12C9 12 6 7 1 7Z" stroke="currentColor" strokeLinecap="round" strokeWidth="1.2"></path>
      <circle cx="14" cy="7" fill="currentColor" r="2"></circle>
    </svg>
  );
}

export function MehendiMotif() {
  return (
    <svg aria-hidden="true" focusable="false" fill="none" viewBox="0 0 64 64">
      <circle cx="32" cy="32" r="28" stroke="var(--ornament-ink)" strokeDasharray="2 2" strokeWidth="1.2"></circle>
      <circle cx="32" cy="32" fill="var(--primary)" r="8"></circle>
      <path d="M32 16C34 22 38 24 38 24C38 24 34 26 32 32C30 26 26 24 26 24C26 24 30 22 32 16Z" fill="var(--ornament-ink)"></path>
      <path d="M32 48C34 42 38 40 38 40C38 40 34 38 32 32C30 38 26 40 26 40C26 40 30 42 32 48Z" fill="var(--ornament-ink)"></path>
      <path d="M16 32C22 34 24 38 24 38C24 38 26 34 32 32C26 30 24 26 24 26C24 26 22 30 16 32Z" fill="var(--ornament-ink)"></path>
      <path d="M48 32C42 34 40 38 40 38C40 38 38 34 32 32C38 30 40 26 40 26C40 26 42 30 48 32Z" fill="var(--ornament-ink)"></path>
      <circle cx="32" cy="32" fill="var(--ornament-blush)" r="3"></circle>
    </svg>
  );
}

export function SangeetMotif() {
  return (
    <svg aria-hidden="true" focusable="false" fill="none" viewBox="0 0 64 64">
      <path d="M12 26C12 20 18 18 20 18H44C46 18 52 20 52 26V38C52 44 46 46 44 46H20C18 46 12 44 12 38V26Z" fill="var(--ornament-ink)"></path>
      <ellipse cx="20" cy="32" fill="var(--ornament-blush)" rx="4" ry="12" stroke="var(--primary)" strokeWidth="1.2"></ellipse>
      <ellipse cx="44" cy="32" fill="var(--ornament-blush)" rx="4" ry="12" stroke="var(--primary)" strokeWidth="1.2"></ellipse>
      <path d="M22 22L42 42M22 42L42 22M22 32L42 32" opacity="0.6" stroke="var(--bg-page)" strokeWidth="0.8"></path>
      <path d="M48 10L49 13L52 14L49 15L48 18L47 15L44 14L47 13Z" fill="var(--accent-gold)"></path>
    </svg>
  );
}

export function WeddingMotif() {
  return (
    <svg aria-hidden="true" focusable="false" fill="none" viewBox="0 0 64 64">
      <rect fill="var(--ornament-ink)" height="6" rx="1" width="36" x="14" y="44"></rect>
      <rect fill="var(--primary)" height="6" rx="1" width="28" x="18" y="38"></rect>
      <path d="M32 14C32 21 38 25 38 31C38 35 35 37 32 37C29 37 26 35 26 31C26 25 32 21 32 14Z" fill="var(--accent-gold)"></path>
      <circle cx="16" cy="41" fill="var(--ornament-rose)" r="3"></circle>
      <circle cx="48" cy="41" fill="var(--ornament-rose)" r="3"></circle>
    </svg>
  );
}

export function ReceptionMotif() {
  return (
    <svg aria-hidden="true" focusable="false" fill="none" viewBox="0 0 64 64">
      <path d="M22 16L27 34C28 37 32 38 32 42V50H26V52H38V50H32V42C32 38 36 37 37 34L42 16H22Z" fill="var(--bg-page)" stroke="var(--ornament-ink)" strokeWidth="1.2"></path>
      <path d="M25 22L28 33C29 35 31 36 32 36C33 36 35 35 36 33L39 22H25Z" fill="var(--ornament-blush)"></path>
      <polygon fill="var(--accent-gold)" points="32,6 34,11 39,12 34,13 32,18 30,13 25,12 30,11"></polygon>
    </svg>
  );
}

export function Turntable() {
  return (
    <svg aria-hidden="true" focusable="false" fill="none" viewBox="0 0 240 240">
      <rect fill="var(--bg-accent)" height="220" rx="16" stroke="var(--ornament-ink)" strokeWidth="1.5" width="220" x="10" y="10"></rect>
      <circle cx="110" cy="120" fill="var(--ornament-blush)" r="92" stroke="var(--ornament-ink)" strokeWidth="1"></circle>
      <circle cx="110" cy="120" fill="var(--text-main)" r="86"></circle>
      <circle cx="110" cy="120" opacity="0.6" r="76" stroke="var(--text-muted)" strokeWidth="0.8"></circle>
      <circle cx="110" cy="120" opacity="0.6" r="66" stroke="var(--text-muted)" strokeWidth="0.8"></circle>
      <circle cx="110" cy="120" opacity="0.6" r="56" stroke="var(--text-muted)" strokeWidth="0.8"></circle>
      <circle cx="110" cy="120" opacity="0.6" r="46" stroke="var(--text-muted)" strokeWidth="0.8"></circle>
      <circle cx="110" cy="120" fill="var(--primary)" r="32" stroke="var(--accent-gold)" strokeWidth="1.5"></circle>
      <circle cx="110" cy="120" fill="var(--bg-page)" r="8"></circle>
      <circle cx="110" cy="120" fill="var(--text-main)" r="3"></circle>
      <path d="M90 120C90 109 99 100 110 100C121 100 130 109 130 120" fill="none" stroke="var(--ornament-blush)" strokeDasharray="2 2" strokeWidth="0.8"></path>
      <circle cx="200" cy="45" fill="var(--ornament-ink)" r="10"></circle>
      <circle cx="200" cy="45" fill="var(--accent-gold)" r="4"></circle>
      <path d="M200 45L145 105L142 122" stroke="var(--ornament-ink)" strokeLinecap="round" strokeWidth="3"></path>
      <rect fill="var(--primary)" height="6" rx="1" transform="rotate(-15 136 122)" width="12" x="136" y="122"></rect>
      <g fill="var(--primary)" opacity="0.8">
      <path d="M50 45V30H64V45M50 35H64" stroke="var(--primary)" strokeWidth="1.5"></path>
      <circle cx="48" cy="45" r="3"></circle>
      <circle cx="62" cy="45" r="3"></circle>
      <path d="M25 80V70H32V80" stroke="var(--ornament-ink)" strokeWidth="1.2"></path>
      <circle cx="24" cy="80" fill="var(--ornament-ink)" r="2.5"></circle>
      </g>
    </svg>
  );
}

export function ToranGarland() {
  return (
    <svg aria-hidden="true" focusable="false" fill="none" viewBox="0 0 320 40">
      <path d="M0 8C80 24 160 24 240 8C270 2 300 2 320 8" stroke="var(--ornament-ink)" strokeLinecap="round" strokeWidth="1.2"></path>
      <g fill="var(--primary)">
      <path d="M30 14C30 26 36 32 36 32C36 32 42 26 42 14H30Z"></path>
      <path d="M90 19C90 31 96 37 96 37C96 37 102 31 102 19H90Z"></path>
      <path d="M154 21C154 33 160 39 160 39C160 39 166 33 166 21H154Z"></path>
      <path d="M218 19C218 31 224 37 224 37C224 37 230 31 230 19H218Z"></path>
      <path d="M278 14C278 26 284 32 284 32C284 32 290 26 290 14H278Z"></path>
      </g>
      <circle cx="36" cy="14" fill="var(--accent-gold)" r="2.5"></circle>
      <circle cx="96" cy="19" fill="var(--accent-gold)" r="2.5"></circle>
      <circle cx="160" cy="21" fill="var(--accent-gold)" r="3"></circle>
      <circle cx="224" cy="19" fill="var(--accent-gold)" r="2.5"></circle>
      <circle cx="284" cy="14" fill="var(--accent-gold)" r="2.5"></circle>
    </svg>
  );
}
