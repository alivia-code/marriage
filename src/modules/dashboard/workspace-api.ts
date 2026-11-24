export type WeddingSummary = {
  id: string;
  weddingTitle: string;
  slug: string;
  weddingDate: string | null;
  location: { venue?: string; city?: string; state?: string; country?: string };
  websiteVisibility: "HIDDEN" | "PUBLIC";
  role: "ADMIN" | "MANAGER";
};

export type WorkspaceAccount = { id: string; fullName: string; phoneNumber?: string | null; email?: string | null };

export async function workspaceApi<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
  });
  const result = await response.json().catch(() => null) as { success: boolean; message?: string; data?: T } | null;
  if (!response.ok || !result?.success || !result.data) {
    throw new Error(result?.message ?? "Request failed. Please try again.");
  }
  return result.data;
}
