import { useCallback, useEffect, useState } from "react";
import { cosplayApi, type CosplayPhase, type CosplayStatus } from "../services/cosplayApi";

// Fallback so the countdown still works if the API is cold-starting (Render free tier).
// Nigeria = WAT (UTC+1): 2:45 PM = 13:45Z, 3:00 PM = 14:00Z
const FALLBACK = {
  registrationClosesUtc: "2026-12-19T13:45:00Z",
  votingOpensUtc: "2026-12-19T14:00:00Z",
  votingClosesUtc: "2026-12-19T23:00:00Z",
};

const CACHE_KEY = "cosplay-status-v1";
function readCache(): CosplayStatus | null {
  try { const raw = localStorage.getItem(CACHE_KEY); return raw ? (JSON.parse(raw) as CosplayStatus) : null; } catch { return null; }
}

export function useCosplayPhase() {
  const [status, setStatus] = useState<CosplayStatus | null>(() => readCache());
  const [offset, setOffset] = useState(0); // serverTime - clientTime, so wrong phone clocks don't matter
  const [now, setNow] = useState(() => Date.now());

  const refresh = useCallback(async () => {
    try {
      const s = await cosplayApi.getStatus();
      setStatus(s);
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(s)); } catch { /* ignore */ }
      setOffset(new Date(s.serverNowUtc).getTime() - Date.now());
    } catch {
      /* fallback times are used */
    }
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 60000); // pick up admin schedule changes / winner announcement
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVisible); };
  }, [refresh]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const times = status ?? FALLBACK;
  const regClose = new Date(times.registrationClosesUtc).getTime();
  const voteOpen = new Date(times.votingOpensUtc).getTime();
  const voteClose = new Date(times.votingClosesUtc).getTime();
  const t = now + offset;

  let phase: CosplayPhase = "registration";
  let target = regClose;
  let targetLabel = "Registration closes in";
  if (t >= voteClose) { phase = "closed"; target = voteClose; targetLabel = "Voting ended"; }
  else if (t >= voteOpen) { phase = "voting"; target = voteClose; targetLabel = "Voting ends in"; }
  else if (t >= regClose) { phase = "intermission"; target = voteOpen; targetLabel = "Voting opens in"; }

  const msLeft = Math.max(0, target - t);
  return { status, phase, msLeft, targetLabel, refresh, winner: status?.winner ?? null };
}
