export function workspaceInvitationReturnPath(value: unknown) {
  return typeof value === "string" && /^\/wedding-admin-invitation\/[A-Za-z0-9_-]{43}$/.test(value) ? value : "";
}
