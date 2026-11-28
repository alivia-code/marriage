import { maxPhotoUpload, type PhotoSlot } from "@/modules/website/personalization";

export type WeddingSummary = {
  id: string;
  weddingTitle: string;
  slug: string;
  weddingDate: string | null;
  location: { venue?: string; city?: string; state?: string; country?: string };
  websiteVisibility: "HIDDEN" | "PUBLIC";
  role: "ADMIN" | "MANAGER";
  setupPending?: boolean;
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
export function readCouplePhoto(weddingId: string, signal: AbortSignal) {
  return workspaceApi<{ photo: string | null }>(`/api/v1/weddings/${weddingId}/personalization?slot=couple`, { signal });
}

export async function saveWeddingPhoto(weddingId: string, slot: PhotoSlot, file: File | null) {
  if (file && file.size > maxPhotoUpload) throw new Error("Choose a photo no larger than 3 MB.");
  return workspaceApi<{ photo: string | null }>(`/api/v1/weddings/${weddingId}/personalization?slot=${slot}`, file
    ? { method: "PUT", body: file, headers: { "Content-Type": file.type } }
    : { method: "DELETE" });
}
