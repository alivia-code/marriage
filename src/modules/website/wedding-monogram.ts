export function getWeddingMonogram({ bride, groom }: { bride: string; groom: string }) {
  const first = bride.trim().split(/\s+/)[0]?.[0] ?? "";
  const second = groom.trim().split(/\s+/)[0]?.[0] ?? "";
  return `${first}${second}`.toLocaleUpperCase() || "♥";
}
