import { useCallback, useEffect, useMemo, useState } from "react";
import { cosplayApi, type CosplayAdminRow, type CosplayPhase, type CosplaySettings } from "../../services/cosplayApi";

// "2026-12-19T13:45:00Z"  ->  "2026-12-19T14:45"  (value for <input type="datetime-local">, in the viewer's own time zone)
function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const toIso = (local: string) => new Date(local).toISOString();
const fmt = (iso: string) => new Date(iso).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });

const PHASE_STYLE: Record<CosplayPhase, string> = {
  registration: "bg-emerald-400 text-black",
  intermission: "bg-amber-300 text-black",
  voting: "bg-rose-500 text-white",
  closed: "bg-zinc-400 text-black",
};

const box = "border-4 border-black bg-white shadow-[6px_6px_0_#000] p-5 text-black";
const btn = "px-4 py-2 border-2 border-black font-mono text-xs font-bold uppercase cursor-pointer disabled:opacity-50";
const input = "w-full border-2 border-black px-3 py-2 font-mono text-sm outline-none focus:bg-yellow-100";

export default function CosplayManager({ isAdmin = false }: { isAdmin?: boolean }) {
  const [rows, setRows] = useState<CosplayAdminRow[]>([]);
  const DEFAULT_SETTINGS: CosplaySettings = {
    phase: "registration",
    serverNowUtc: new Date().toISOString(),
    registrationClosesUtc: "2026-12-19T13:45:00Z",
    votingOpensUtc: "2026-12-19T14:00:00Z",
    votingClosesUtc: "2026-12-19T23:00:00Z",
    usingCustomSchedule: false,
    winnerEntryId: null,
    winnerHeadline: "2026 Anime Fest Winner",
    winnerPublished: false,
    topEntry: null,
  };
  const [settings, setSettings] = useState<CosplaySettings | null>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");

  // schedule form
  const [regClose, setRegClose] = useState(() => toLocalInput("2026-12-19T13:45:00Z"));
  const [voteOpen, setVoteOpen] = useState(() => toLocalInput("2026-12-19T14:00:00Z"));
  const [voteClose, setVoteClose] = useState(() => toLocalInput("2026-12-19T23:00:00Z"));

  // winner form
  const [headline, setHeadline] = useState("2026 Anime Fest Winner");
  const [winnerId, setWinnerId] = useState<string>("top"); // "top" or an entry id

  const load = useCallback(async () => {
    setLoading(true);
    // Load independently: one failing endpoint must not hide the schedule controls.
    const [listRes, stRes] = await Promise.allSettled([cosplayApi.adminEntries(), cosplayApi.adminGetSettings()]);
    const errors: string[] = [];

    if (listRes.status === "fulfilled") setRows(listRes.value.entries);
    else errors.push(`Entries: ${(listRes.reason as Error)?.message ?? "failed"}`);

    if (stRes.status === "fulfilled") {
      const st = stRes.value;
      setSettings(st);
      setRegClose(toLocalInput(st.registrationClosesUtc));
      setVoteOpen(toLocalInput(st.votingOpensUtc));
      setVoteClose(toLocalInput(st.votingClosesUtc));
      setHeadline(st.winnerHeadline || "2026 Anime Fest Winner");
      setWinnerId(st.winnerEntryId ? String(st.winnerEntryId) : "top");
    } else {
      errors.push(`Settings: ${(stRes.reason as Error)?.message ?? "failed"}`);
      // Fallback so the schedule form still shows up and can be saved.
      setSettings((prev) => prev ?? {
        phase: "registration",
        serverNowUtc: new Date().toISOString(),
        registrationClosesUtc: "2026-12-19T13:45:00Z",
        votingOpensUtc: "2026-12-19T14:00:00Z",
        votingClosesUtc: "2026-12-19T23:00:00Z",
        usingCustomSchedule: false,
        winnerEntryId: null,
        winnerHeadline: "2026 Anime Fest Winner",
        winnerPublished: false,
        topEntry: null,
      });
      setRegClose((v) => v || toLocalInput("2026-12-19T13:45:00Z"));
      setVoteOpen((v) => v || toLocalInput("2026-12-19T14:00:00Z"));
      setVoteClose((v) => v || toLocalInput("2026-12-19T23:00:00Z"));
    }

    setMsg(errors.length ? { text: errors.join(" | "), ok: false } : null);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const run = async (fn: () => Promise<{ message: string }>) => {
    setBusy(true);
    try {
      const r = await fn();
      await load();
      setMsg((cur) => (cur && !cur.ok ? cur : { text: r.message, ok: true }));
    } catch (e: any) {
      setMsg({ text: e.message, ok: false });
    } finally {
      setBusy(false);
    }
  };

  const saveSchedule = () => {
    if (!regClose || !voteOpen || !voteClose) { setMsg({ text: "Fill in all three times.", ok: false }); return; }
    const r = new Date(regClose).getTime(), o = new Date(voteOpen).getTime(), c = new Date(voteClose).getTime();
    if (o < r) { setMsg({ text: "Voting can't open before registration closes.", ok: false }); return; }
    if (c <= o) { setMsg({ text: "Voting must close after it opens.", ok: false }); return; }
    return run(() => cosplayApi.adminSaveSettings({ registrationClosesUtc: toIso(regClose), votingOpensUtc: toIso(voteOpen), votingClosesUtc: toIso(voteClose) }));
  };

  const quick = (reg: Date, open: Date, close: Date) =>
    run(() => cosplayApi.adminSaveSettings({ registrationClosesUtc: reg.toISOString(), votingOpensUtc: open.toISOString(), votingClosesUtc: close.toISOString() }));

  const minutes = (n: number, from = new Date()) => new Date(from.getTime() + n * 60000);

  const publishWinner = () => {
    if (settings?.phase !== "closed" && !confirm("Voting is not closed yet. Publishing now shows the winner to everyone immediately. Continue?")) return;
    return run(() => cosplayApi.adminSaveWinner({ entryId: winnerId === "top" ? null : Number(winnerId), headline, publish: true }));
  };

  const toggle = async (id: number) => {
    try {
      const r = await cosplayApi.adminToggleHidden(id);
      setRows((list) => list.map((x) => (x.id === id ? { ...x, isHidden: r.isHidden } : x)));
    } catch (e: any) { setMsg({ text: e.message, ok: false }); }
  };

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => !s || [r.fullName, r.stageName, r.characterName, r.seriesName, r.email, r.whatsApp].some((v) => v?.toLowerCase().includes(s)));
  }, [rows, q]);

  const exportCsv = () => {
    const head = ["Entry", "Full name", "Stage name", "Gender", "Character", "Series", "Build", "WhatsApp", "Instagram", "Email", "Votes", "Hidden", "Registered"];
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = rows.map((r) => [r.id, r.fullName, r.stageName, r.gender, r.characterName, r.seriesName, r.buildType, r.whatsApp, r.instagram, r.email, r.votes, r.isHidden, r.createdAt].map(esc).join(","));
    const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "cosplay-entries.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const totalVotes = rows.reduce((s, r) => s + r.votes, 0);
  const phase = settings?.phase ?? "registration";

  return (
    <div className="flex flex-col gap-6">
      {/* header */}
      <div className={`${box} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <h2 className="text-3xl font-black uppercase leading-none">Cosplay Showdown</h2>
          <p className="font-mono text-xs text-black/60 mt-2 uppercase flex items-center gap-2 flex-wrap">
            <span className={`px-2 py-0.5 border-2 border-black font-black ${PHASE_STYLE[phase]}`}>{phase}</span>
            {rows.length} entries · {totalVotes} votes
            {!isAdmin && <span className="text-black/40">· view-only (admins change schedule & winner)</span>}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className={`${btn} bg-white hover:bg-zinc-200`}>Refresh</button>
          <button onClick={exportCsv} className={`${btn} bg-black text-white hover:bg-zinc-800`}>Export CSV</button>
        </div>
      </div>

      {msg && (
        <div className={`border-4 border-black p-3 font-mono text-sm font-bold ${msg.ok ? "bg-emerald-300 text-black" : "bg-red-500 text-white"}`}>{msg.text}</div>
      )}

      {/* schedule */}
      {isAdmin && settings && (
        <div className={box}>
          <h3 className="text-xl font-black uppercase">⏱ Schedule</h3>
          <p className="font-mono text-[11px] text-black/60 mt-1">
            Times are in <b>your</b> local time. Everyone's site updates within a minute.
            {settings.usingCustomSchedule ? " Currently using a custom schedule." : " Currently using the default schedule."}
          </p>

          <div className="grid md:grid-cols-3 gap-4 mt-4">
            <label className="block font-mono text-[11px] font-bold uppercase">Registration closes
              <input type="datetime-local" className={`${input} mt-1`} value={regClose} onChange={(e) => setRegClose(e.target.value)} />
            </label>
            <label className="block font-mono text-[11px] font-bold uppercase">Voting opens
              <input type="datetime-local" className={`${input} mt-1`} value={voteOpen} onChange={(e) => setVoteOpen(e.target.value)} />
            </label>
            <label className="block font-mono text-[11px] font-bold uppercase">Voting closes
              <input type="datetime-local" className={`${input} mt-1`} value={voteClose} onChange={(e) => setVoteClose(e.target.value)} />
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button disabled={busy} onClick={saveSchedule} className={`${btn} bg-black text-white hover:bg-zinc-800`}>Save schedule</button>
            <button disabled={busy} onClick={() => run(() => cosplayApi.adminSaveSettings({ resetToDefaults: true }))} className={`${btn} bg-white hover:bg-zinc-200`}>Reset to default (Dec 19)</button>
          </div>

          <div className="mt-5 pt-4 border-t-2 border-black/15">
            <p className="font-mono text-[11px] font-bold uppercase text-black/60 mb-2">Quick controls (great for testing)</p>
            <div className="flex flex-wrap gap-2">
              <button disabled={busy} className={`${btn} bg-emerald-300 hover:bg-emerald-400`}
                onClick={() => quick(minutes(60), minutes(75), minutes(24 * 60))}>Registration open for 1 hour</button>
              <button disabled={busy} className={`${btn} bg-amber-300 hover:bg-amber-400`}
                onClick={() => { const n = new Date(); quick(n, minutes(5, n), minutes(24 * 60, n)); }}>Close registration now (voting in 5 min)</button>
              <button disabled={busy} className={`${btn} bg-rose-400 hover:bg-rose-500 text-white`}
                onClick={() => { const n = new Date(); quick(n, n, minutes(24 * 60, n)); }}>Open voting now</button>
              <button disabled={busy} className={`${btn} bg-zinc-300 hover:bg-zinc-400`}
                onClick={() => {
                  if (!confirm("End voting right now?")) return;
                  const n = new Date();
                  quick(new Date(Math.min(new Date(settings.registrationClosesUtc).getTime(), n.getTime() - 2000)), new Date(Math.min(new Date(settings.votingOpensUtc).getTime(), n.getTime() - 1000)), n);
                }}>End voting now</button>
            </div>
          </div>

          <p className="font-mono text-[10px] text-black/40 mt-4">
            Now: {fmt(settings.serverNowUtc)} · Reg closes: {fmt(settings.registrationClosesUtc)} · Voting: {fmt(settings.votingOpensUtc)} → {fmt(settings.votingClosesUtc)}
          </p>
        </div>
      )}

      {/* winner */}
      {isAdmin && settings && (
        <div className={`${box} ${settings.winnerPublished ? "bg-yellow-100" : ""}`}>
          <h3 className="text-xl font-black uppercase">🏆 Winner announcement</h3>
          <p className="font-mono text-[11px] text-black/60 mt-1">
            The headline is yours to edit. The winner's name, character and photo are pulled from their registration.
          </p>

          <div className="grid md:grid-cols-2 gap-4 mt-4">
            <label className="block font-mono text-[11px] font-bold uppercase">Headline text
              <input className={`${input} mt-1`} value={headline} maxLength={120} onChange={(e) => setHeadline(e.target.value)} placeholder="2026 Anime Fest Winner" />
            </label>
            <label className="block font-mono text-[11px] font-bold uppercase">Winner
              <select className={`${input} mt-1`} value={winnerId} onChange={(e) => setWinnerId(e.target.value)}>
                <option value="top">
                  Top voted{settings.topEntry ? `: ${settings.topEntry.name} as ${settings.topEntry.characterName} (${settings.topEntry.votes} votes)` : " (no votes yet)"}
                </option>
                {rows.filter((r) => !r.isHidden).map((r) => (
                  <option key={r.id} value={r.id}>#{String(r.id).padStart(3, "0")} {r.stageName || r.fullName} as {r.characterName} ({r.votes} votes)</option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 items-center">
            <button disabled={busy} onClick={publishWinner} className={`${btn} bg-yellow-300 hover:bg-yellow-400`}>
              {settings.winnerPublished ? "Update announcement" : "Publish winner"}
            </button>
            {settings.winnerPublished && (
              <button disabled={busy} onClick={() => run(() => cosplayApi.adminUnpublishWinner())} className={`${btn} bg-white hover:bg-zinc-200`}>Hide winner</button>
            )}
            <span className="font-mono text-[11px] font-bold uppercase">
              Status: {settings.winnerPublished ? "🟢 LIVE on the site" : "⚪ not published"}
            </span>
          </div>
          {phase !== "closed" && <p className="font-mono text-[10px] text-red-600 mt-2">Voting isn't closed yet. Wait before publishing.</p>}
        </div>
      )}

      {/* entries */}
      <input
        value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, character, email, WhatsApp…"
        className="border-4 border-black bg-white text-black px-4 py-2.5 font-mono text-sm outline-none"
      />

      {loading ? (
        <p className="font-mono text-sm text-black/60 animate-pulse">Loading entries…</p>
      ) : (
        <div className="border-4 border-black bg-white shadow-[6px_6px_0_#000] overflow-x-auto">
          <table className="w-full text-left font-mono text-xs text-black">
            <thead className="bg-black text-white uppercase">
              <tr>
                <th className="p-3">#</th><th className="p-3">Photo</th><th className="p-3">Cosplayer</th><th className="p-3">Character</th>
                <th className="p-3">Contact</th><th className="p-3 text-right">Votes</th><th className="p-3">Visible</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className={`border-t-2 border-black/20 ${r.isHidden ? "bg-red-100" : ""} ${settings?.winnerPublished && settings.winnerEntryId === r.id ? "bg-yellow-100" : ""}`}>
                  <td className="p-3 font-black">{String(r.id).padStart(3, "0")}{settings?.winnerPublished && settings.winnerEntryId === r.id ? " 👑" : ""}</td>
                  <td className="p-3"><a href={r.performancePhotoUrl} target="_blank" rel="noreferrer"><img src={r.performancePhotoUrl} alt="" className="w-12 h-16 object-cover border-2 border-black" /></a></td>
                  <td className="p-3"><b>{r.stageName || r.fullName}</b>{r.stageName && <div className="text-black/50">{r.fullName}</div>}<div className="text-black/50">{r.gender}</div></td>
                  <td className="p-3"><b>{r.characterName}</b><div className="text-black/50">{r.seriesName} · {r.buildType}</div></td>
                  <td className="p-3"><div>{r.email}</div><a className="underline" href={`https://wa.me/${r.whatsApp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">{r.whatsApp}</a>{r.instagram && <div>@{r.instagram}</div>}</td>
                  <td className="p-3 text-right text-xl font-black">{r.votes}</td>
                  <td className="p-3">
                    <button onClick={() => toggle(r.id)} className={`px-3 py-1 border-2 border-black font-bold uppercase cursor-pointer ${r.isHidden ? "bg-red-500 text-white" : "bg-emerald-400 text-black"}`}>
                      {r.isHidden ? "Hidden" : "Shown"}
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-black/50">No entries.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
