import { supabase } from "../lib/supabase";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "https://otaku-s-domain.onrender.com/api";

export type CosplayPhase = "registration" | "intermission" | "voting" | "closed";

export interface CosplayWinner {
  headline: string;
  entryId: number;
  name: string;
  characterName: string;
  seriesName: string;
  photoUrl: string;
  referenceImageUrl?: string | null;
  voteCount: number;
  announcedAtUtc?: string | null;
}

export interface CosplaySettings {
  phase: CosplayPhase;
  serverNowUtc: string;
  registrationClosesUtc: string;
  votingOpensUtc: string;
  votingClosesUtc: string;
  usingCustomSchedule: boolean;
  winnerEntryId: number | null;
  winnerHeadline: string;
  winnerPublished: boolean;
  topEntry: { id: number; name: string; characterName: string; votes: number } | null;
}

export interface CosplayStatus {
  phase: CosplayPhase;
  registrationClosesUtc: string;
  votingOpensUtc: string;
  votingClosesUtc: string;
  serverNowUtc: string;
  totalEntries: number;
  totalVotes: number;
  winner?: CosplayWinner | null;
}

export interface CosplayPublicEntry {
  id: number;
  name: string;
  gender: string;
  characterName: string;
  seriesName: string;
  buildType: string;
  bio?: string | null;
  instagram?: string | null;
  referenceImageUrl?: string | null;
  performancePhotoUrl: string;
  galleryImageUrls: string[];
  faction: string;
  avatarUrl?: string | null;
  voteCount: number;
  isMine: boolean;
}

export interface CosplayEntryInput {
  fullName: string;
  stageName: string;
  gender: string;
  characterName: string;
  seriesName: string;
  buildType: string;
  bio: string;
  whatsApp: string;
  instagram: string;
  referenceImageUrl: string;
  performancePhotoUrl: string;
  galleryImageUrls: string[];
  acceptedRules: boolean;
}

export interface CosplayMyEntry extends CosplayEntryInput {
  id: number;
  isHidden: boolean;
  voteCount: number;
}

export interface CosplayAdminRow {
  id: number;
  fullName: string;
  stageName?: string | null;
  gender: string;
  characterName: string;
  seriesName: string;
  buildType: string;
  whatsApp: string;
  instagram?: string | null;
  performancePhotoUrl: string;
  isHidden: boolean;
  createdAt: string;
  email: string;
  votes: number;
}

const NET_MSG = "Can't reach the server. It may be waking up, so wait about 30 seconds and press Refresh.";

// Render's free tier sleeps; the first request(s) can fail while it wakes. Retry GETs, give a readable error.
async function doFetch(url: string, init?: RequestInit): Promise<Response> {
  const isGet = !init?.method || init.method.toUpperCase() === "GET";
  const attempts = isGet ? 2 : 1;
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    // never wait forever: abort each attempt after 15s
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      return await fetch(url, { ...init, signal: ctrl.signal });
    } catch (e) {
      lastErr = e;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 2000));
    } finally {
      clearTimeout(timer);
    }
  }
  console.error("Cosplay API unreachable:", url, lastErr);
  throw new Error(NET_MSG);
}

async function authHeaders(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession();
  return {
    "Content-Type": "application/json",
    ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
  };
}

async function parse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not json */ }
  if (!res.ok) {
    const msg =
      data?.message || data?.title ||
      (res.status === 401 ? "Please log in first." : res.status === 403 ? "You don't have access." : text || `Request failed (${res.status})`);
    throw new Error(msg);
  }
  return data as T;
}

export const cosplayApi = {
  async getStatus() {
    return parse<CosplayStatus>(await doFetch(`${API_BASE}/cosplay/status`));
  },
  async getEntries() {
    return parse<{ phase: CosplayPhase; myVoteEntryId: number | null; entries: CosplayPublicEntry[] }>(
      await doFetch(`${API_BASE}/cosplay/entries`, { headers: await authHeaders() })
    );
  },
  async getMyEntry() {
    return parse<{ phase: CosplayPhase; entry: any | null }>(
      await doFetch(`${API_BASE}/cosplay/my-entry`, { headers: await authHeaders() })
    );
  },
  async register(payload: CosplayEntryInput) {
    return parse<{ message: string; id: number }>(
      await doFetch(`${API_BASE}/cosplay/register`, { method: "POST", headers: await authHeaders(), body: JSON.stringify(payload) })
    );
  },
  async update(payload: CosplayEntryInput) {
    return parse<{ message: string }>(
      await doFetch(`${API_BASE}/cosplay/my-entry`, { method: "PUT", headers: await authHeaders(), body: JSON.stringify(payload) })
    );
  },
  async updatePhoto(performancePhotoUrl: string) {
    return parse<{ message: string; performancePhotoUrl: string }>(
      await doFetch(`${API_BASE}/cosplay/my-entry/photo`, { method: "PATCH", headers: await authHeaders(), body: JSON.stringify({ performancePhotoUrl }) })
    );
  },
  async withdraw() {
    return parse<{ message: string }>(
      await doFetch(`${API_BASE}/cosplay/my-entry`, { method: "DELETE", headers: await authHeaders() })
    );
  },
  async vote(entryId: number) {
    return parse<{ message: string }>(
      await doFetch(`${API_BASE}/cosplay/vote/${entryId}`, { method: "POST", headers: await authHeaders() })
    );
  },
  async removeVote() {
    return parse<{ message: string }>(
      await doFetch(`${API_BASE}/cosplay/vote`, { method: "DELETE", headers: await authHeaders() })
    );
  },
  async adminEntries() {
    return parse<{ phase: CosplayPhase; entries: CosplayAdminRow[] }>(
      await doFetch(`${API_BASE}/cosplay/admin/entries`, { headers: await authHeaders() })
    );
  },
  async adminGetSettings() {
    return parse<CosplaySettings>(await doFetch(`${API_BASE}/cosplay/admin/settings`, { headers: await authHeaders() }));
  },
  async adminSaveSettings(payload: { registrationClosesUtc?: string; votingOpensUtc?: string; votingClosesUtc?: string; resetToDefaults?: boolean }) {
    return parse<{ message: string }>(
      await doFetch(`${API_BASE}/cosplay/admin/settings`, { method: "PUT", headers: await authHeaders(), body: JSON.stringify(payload) })
    );
  },
  async adminSaveWinner(payload: { entryId: number | null; headline: string; publish: boolean }) {
    return parse<{ message: string; entryId: number }>(
      await doFetch(`${API_BASE}/cosplay/admin/winner`, { method: "PUT", headers: await authHeaders(), body: JSON.stringify(payload) })
    );
  },
  async adminUnpublishWinner() {
    return parse<{ message: string }>(
      await doFetch(`${API_BASE}/cosplay/admin/winner`, { method: "DELETE", headers: await authHeaders() })
    );
  },
  async adminToggleHidden(id: number) {
    return parse<{ id: number; isHidden: boolean }>(
      await doFetch(`${API_BASE}/cosplay/admin/entries/${id}/toggle-hidden`, { method: "POST", headers: await authHeaders() })
    );
  },
};
