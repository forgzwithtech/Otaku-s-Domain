import { useCallback, useEffect, useMemo, useState } from "react";
import type React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import { supabase } from "../lib/supabase";
import { apiService } from "../services/api";
import { cosplayApi, type CosplayMyEntry, type CosplayPublicEntry } from "../services/cosplayApi";
import { useCosplayPhase } from "../hooks/useCosplayPhase";
import GlobalBackground from "../components/GlobalBackground";
import CosplayCountdown from "../components/cosplay/CosplayCountdown";
import CosplayCard from "../components/cosplay/CosplayCard";
import CosplayEntryModal from "../components/cosplay/CosplayEntryModal";
import CosplayWinnerSpotlight from "../components/cosplay/CosplayWinnerSpotlight";
import CosplayRegisterForm from "../components/cosplay/CosplayRegisterForm";
import { F_DISPLAY, F_MONO, F_SFX, useCosplayStyles } from "../components/cosplay/cosplayStyles";

type Tab = "gallery" | "enter";
type SortKey = "number" | "votes";

const PHASE_COPY = {
  registration: { stamp: "REGISTRATION OPEN", sfx: "SIGN UP!!", color: "#34d399" },
  intermission: { stamp: "REGISTRATION CLOSED", sfx: "GET READY…", color: "#fbbf24" },
  voting: { stamp: "VOTING IS LIVE", sfx: "VOTE!!", color: "#f43f5e" },
  closed: { stamp: "VOTING ENDED", sfx: "GG!", color: "#a1a1aa" },
} as const;

const GUILD_THEMES: Record<string, { primary: string; secondary: string; glow: string }> = {
  none: { primary: "#a855f7", secondary: "#4c1d95", glow: "rgba(168,85,247,.55)" },
  blue: { primary: "#6bb5ff", secondary: "#7FE7FF", glow: "rgba(107,181,255,.55)" },
  red: { primary: "#FF2E4D", secondary: "#FFE14D", glow: "rgba(255,46,77,.55)" },
};

export default function Cosplay({ guild = "none" }: { guild?: string }) {
  const theme = GUILD_THEMES[guild] ?? GUILD_THEMES.none;
  useCosplayStyles();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get("tab") === "register" ? "enter" : "gallery";

  const { status, phase, msLeft, targetLabel, refresh, winner } = useCosplayPhase();
  const copy = PHASE_COPY[phase];

  const [entries, setEntries] = useState<CosplayPublicEntry[]>([]);
  const [myVote, setMyVote] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [profile, setProfile] = useState<any | null>(null);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [myEntry, setMyEntry] = useState<CosplayMyEntry | null>(null);

  const [openId, setOpenId] = useState<number | null>(null);
  const [voting, setVoting] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("number");

  const flash = useCallback((msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3200);
  }, []);

  const loadEntries = useCallback(async () => {
    try {
      const res = await cosplayApi.getEntries();
      setEntries(res.entries);
      setMyVote(res.myVoteEntryId);
      setLoadError(null);
    } catch (e: any) {
      setLoadError(e.message || "Couldn't load entries.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMine = useCallback(async () => {
    try {
      const res = await cosplayApi.getMyEntry();
      setMyEntry(res.entry);
    } catch { /* not logged in */ }
  }, []);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      // Know "logged in or not" immediately from the local session; never wait on the API for it.
      if (session) setSessionUserId(session.user.id);
      setAuthChecked(true);
      loadEntries();
      if (session) {
        apiService.getMyProfile().then(setProfile).catch(() => { /* ignore */ });
        loadMine();
      }
    })();
  }, [loadEntries, loadMine]);

  // When the phase flips (e.g. 3:00 PM hits), re-sync with the server and reload
  useEffect(() => { refresh(); loadEntries(); }, [phase, refresh, loadEntries]);

  // Light polling while voting is live so counts feel alive
  useEffect(() => {
    if (phase !== "voting") return;
    const t = setInterval(loadEntries, 15000);
    return () => clearInterval(t);
  }, [phase, loadEntries]);

  const loggedIn = !!profile || !!sessionUserId;
  const maxVotes = useMemo(() => entries.reduce((m, e) => Math.max(m, e.voteCount), 0), [entries]);
  const ranked = useMemo(() => [...entries].sort((a, b) => b.voteCount - a.voteCount), [entries]);
  const rankOf = useMemo(() => new Map(ranked.map((e, i) => [e.id, i + 1])), [ranked]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = entries.filter((e) =>
      !q || [e.name, e.characterName, e.seriesName].some((s) => s?.toLowerCase().includes(q))
    );
    return sort === "votes" ? [...list].sort((a, b) => b.voteCount - a.voteCount) : list;
  }, [entries, query, sort]);

  const openEntry = entries.find((e) => e.id === openId) ?? null;

  const handleVote = async (id: number) => {
    if (!loggedIn) { flash("Log in to vote.", false); return; }
    setVoting(true);
    const prev = { entries, myVote };
    // optimistic
    setEntries((list) => list.map((e) => (e.id === id ? { ...e, voteCount: e.voteCount + 1 } : e.id === myVote ? { ...e, voteCount: Math.max(0, e.voteCount - 1) } : e)));
    setMyVote(id);
    try {
      const res = await cosplayApi.vote(id);
      flash(res.message);
      confetti({ particleCount: 90, spread: 70, origin: { y: 0.65 }, colors: ["#fde047", "#ffffff", "#6bb5ff", "#FF2E4D"] });
      loadEntries();
    } catch (e: any) {
      setEntries(prev.entries);
      setMyVote(prev.myVote);
      flash(e.message || "Vote failed.", false);
    } finally {
      setVoting(false);
    }
  };

  const handleRemoveVote = async () => {
    try { await cosplayApi.removeVote(); setMyVote(null); flash("Vote removed."); loadEntries(); }
    catch (e: any) { flash(e.message, false); }
  };

  const setTab = (t: Tab) => setParams(t === "enter" ? { tab: "register" } : {}, { replace: true });

  const canEnter = phase === "registration" || !!myEntry;
  const enterLabel = myEntry ? "My Entry" : "Enter Contest";

  const top3 = ranked.slice(0, 3);

  return (
    <div
      className="relative min-h-screen pt-28 sm:pt-32 pb-24 px-4 overflow-hidden"
      style={{ "--guild-primary": theme.primary, "--guild-secondary": theme.secondary, "--guild-glow": theme.glow } as React.CSSProperties}
    >
      <GlobalBackground />

      {/* decorative */}
      <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[900px] h-[900px] speed-burst cp-spin-slow pointer-events-none opacity-60" />
      <div className="absolute top-24 right-4 sm:right-16 text-[120px] sm:text-[220px] leading-none text-white/[0.04] font-black select-none pointer-events-none cp-float" style={{ fontFamily: F_DISPLAY }}>コスプレ</div>

      <div className="relative z-10 max-w-6xl mx-auto">
        {/* ===================== HERO ===================== */}
        <header className="text-center flex flex-col items-center">
          <motion.div
            key={phase}
            initial={{ scale: 2.6, rotate: 26, opacity: 0 }}
            animate={{ scale: 1, rotate: -4, opacity: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 14 }}
            className="px-4 py-1.5 border-[3px] bg-black text-sm sm:text-base font-black tracking-[0.25em]"
            style={{ borderColor: copy.color, color: copy.color, fontFamily: F_MONO, boxShadow: `4px 4px 0 ${copy.color}` }}
          >
            ● {copy.stamp}
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 120, damping: 16, delay: 0.1 }}
            className="mt-6 text-[64px] sm:text-[120px] leading-[0.85] uppercase text-white cp-glitch"
            style={{ fontFamily: F_DISPLAY }}
          >
            Cosplay<br />
            <span className="text-transparent" style={{ WebkitTextStroke: "3px var(--guild-primary)" }}>Showdown</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}
            className="mt-4 text-sm sm:text-base text-white/70 max-w-xl"
            style={{ fontFamily: F_MONO }}
          >
            Register your character. Hit the stage. Let the Domain decide who wears it best.
          </motion.p>

          <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.5, type: "spring" }} className="mt-8 flex flex-col items-center gap-3">
            <span className="text-xs sm:text-sm uppercase tracking-[0.3em] text-white/60" style={{ fontFamily: F_MONO }}>{targetLabel}</span>
            {phase !== "closed" && <CosplayCountdown msLeft={msLeft} />}
            {phase === "closed" && <span className="text-5xl text-white" style={{ fontFamily: F_SFX }}>{copy.sfx}</span>}
          </motion.div>

          <div className="mt-8 flex gap-6 sm:gap-10 text-center">
            {[
              { n: status?.totalEntries ?? entries.length, l: "Cosplayers" },
              { n: status?.totalVotes ?? entries.reduce((s, e) => s + e.voteCount, 0), l: "Votes cast" },
            ].map((s) => (
              <div key={s.l}>
                <div className="text-4xl sm:text-5xl text-white" style={{ fontFamily: F_DISPLAY, textShadow: "3px 3px 0 var(--guild-primary)" }}>{s.n}</div>
                <div className="text-[10px] uppercase tracking-[0.3em] text-white/50" style={{ fontFamily: F_MONO }}>{s.l}</div>
              </div>
            ))}
          </div>

          <div className="mt-6 text-[10px] sm:text-xs text-white/50 uppercase tracking-widest" style={{ fontFamily: F_MONO }}>
            Registration closes 2:45 PM · Voting opens 3:00 PM · Dec 19
          </div>
        </header>

        {/* ===================== TABS ===================== */}
        <div className="mt-12 flex justify-center gap-3 sm:gap-4">
          {([
            { id: "gallery", label: phase === "voting" ? "Vote Now" : "The Lineup" },
            ...(canEnter ? [{ id: "enter", label: enterLabel }] : []),
          ] as { id: Tab; label: string }[]).map((t) => (
            <motion.button
              key={t.id}
              onClick={() => setTab(t.id)}
              whileHover={{ y: -3 }} whileTap={{ scale: 0.95 }}
              className={`relative px-6 sm:px-8 py-2.5 border-4 border-black text-xl sm:text-2xl uppercase cursor-pointer -skew-x-6 ${tab === t.id ? "bg-[var(--guild-primary)] text-black shadow-[5px_5px_0_#fff]" : "bg-black text-white hover:bg-white hover:text-black shadow-[5px_5px_0_var(--guild-primary)]"}`}
              style={{ fontFamily: F_DISPLAY }}
            >
              <span className="inline-block skew-x-6">{t.label}</span>
            </motion.button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {tab === "gallery" ? (
            <motion.section key="gallery" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="mt-10">
              {/* admin-published winner */}
              {winner && (
                <div className="mb-14">
                  <CosplayWinnerSpotlight winner={winner} />
                </div>
              )}

              {phase === "closed" && !winner && (
                <div className="mb-12 text-center border-4 border-dashed border-white/25 py-10 px-4">
                  <div className="text-5xl mb-2 cp-float">⏳</div>
                  <p className="text-3xl uppercase text-white" style={{ fontFamily: F_DISPLAY }}>Votes are in. Winner announced soon!</p>
                  <p className="text-xs text-white/50 mt-2" style={{ fontFamily: F_MONO }}>Stay tuned to the stage.</p>
                </div>
              )}

              {/* top 3 podium: live during voting, and after the winner is announced */}
              {(phase === "voting" || (phase === "closed" && !!winner)) && top3.some((e) => e.voteCount > 0) && (
                <div className="mb-12">
                  <h2 className="text-center text-3xl sm:text-4xl uppercase text-white mb-6" style={{ fontFamily: F_DISPLAY }}>
                    {phase === "closed" ? "🏆 Final standings" : "🔥 Current top 3"}
                  </h2>
                  <div className="grid grid-cols-3 gap-3 sm:gap-6 items-end max-w-3xl mx-auto">
                    {[top3[1], top3[0], top3[2]].map((e, i) => {
                      if (!e) return <div key={i} />;
                      const place = rankOf.get(e.id) ?? 0;
                      const h = place === 1 ? "h-44 sm:h-56" : place === 2 ? "h-32 sm:h-40" : "h-24 sm:h-32";
                      return (
                        <motion.button
                          key={e.id}
                          onClick={() => setOpenId(e.id)}
                          initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 * i, type: "spring", stiffness: 120 }}
                          className="flex flex-col items-center cursor-pointer group"
                        >
                          <div className="relative w-full aspect-square max-w-[140px] overflow-hidden border-4 border-black shadow-[4px_4px_0_var(--guild-primary)] group-hover:-translate-y-1 transition-transform">
                            <img src={e.performancePhotoUrl} alt="" className="w-full h-full object-cover" />
                            <span className="absolute top-1 right-1 text-2xl drop-shadow-[0_2px_0_#000]">{place === 1 ? "👑" : place === 2 ? "🥈" : "🥉"}</span>
                          </div>
                          <div className="mt-2 text-xs sm:text-sm text-white truncate max-w-full" style={{ fontFamily: F_MONO }}>{e.characterName}</div>
                          <div className={`${h} w-full mt-2 bg-[var(--guild-primary)] border-4 border-black flex items-start justify-center pt-2 text-4xl sm:text-5xl text-black`} style={{ fontFamily: F_DISPLAY }}>
                            {e.voteCount}
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* controls */}
              <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between mb-8">
                <input
                  value={query} onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name, character or series…"
                  className="w-full sm:max-w-sm bg-black/60 border-2 border-white/25 focus:border-[var(--guild-primary)] outline-none text-white px-4 py-2.5 text-sm"
                  style={{ fontFamily: F_MONO }}
                />
                <div className="flex gap-2">
                  {(["number", "votes"] as SortKey[]).map((s) => (
                    <button key={s} onClick={() => setSort(s)}
                      className={`px-4 py-2 text-xs uppercase font-bold border-2 cursor-pointer transition-colors ${sort === s ? "bg-white text-black border-black" : "bg-black/50 text-white/70 border-white/25 hover:border-white"}`}
                      style={{ fontFamily: F_MONO }}>
                      {s === "number" ? "Entry #" : "Most votes"}
                    </button>
                  ))}
                </div>
              </div>

              {phase === "voting" && !loggedIn && authChecked && (
                <div className="mb-8 border-4 border-black bg-yellow-300 text-black p-4 flex flex-wrap items-center justify-between gap-3 shadow-[5px_5px_0_#000]">
                  <span className="font-bold text-sm" style={{ fontFamily: F_MONO }}>You need an account to vote - one vote per person.</span>
                  <Link to="/auth" className="px-5 py-2 bg-black text-white border-2 border-black uppercase text-lg hover:bg-white hover:text-black transition-colors" style={{ fontFamily: F_DISPLAY }}>Log in / Sign up</Link>
                </div>
              )}

              {loading ? (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
                  {[0, 1, 2].map((i) => <div key={i} className="aspect-[3/4] bg-white/5 border-4 border-white/10 animate-pulse" />)}
                </div>
              ) : loadError ? (
                <div className="text-center py-16 border-4 border-dashed border-white/20">
                  <p className="text-white/70 mb-4" style={{ fontFamily: F_MONO }}>{loadError}</p>
                  <button onClick={loadEntries} className="px-5 py-2 bg-white text-black border-4 border-black uppercase cursor-pointer" style={{ fontFamily: F_DISPLAY }}>Retry</button>
                </div>
              ) : visible.length === 0 ? (
                <div className="text-center py-20 border-4 border-dashed border-white/20">
                  <div className="text-6xl mb-3 cp-float">🎭</div>
                  <p className="text-3xl text-white uppercase" style={{ fontFamily: F_DISPLAY }}>{entries.length === 0 ? "The stage is empty" : "No matches"}</p>
                  <p className="text-sm text-white/50 mt-2" style={{ fontFamily: F_MONO }}>
                    {entries.length === 0 ? "Be the first to enter the showdown." : "Try a different search."}
                  </p>
                  {entries.length === 0 && phase === "registration" && (
                    <button onClick={() => setTab("enter")} className="mt-6 px-6 py-3 bg-[var(--guild-primary)] text-black border-4 border-black shadow-[5px_5px_0_#000] text-xl uppercase cursor-pointer" style={{ fontFamily: F_DISPLAY }}>Enter now</button>
                  )}
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                  {visible.map((e, i) => (
                    <CosplayCard
                      key={e.id} entry={e} phase={phase} maxVotes={maxVotes} index={i}
                      rank={rankOf.get(e.id)} isMyVote={myVote === e.id} voting={voting}
                      onOpen={() => setOpenId(e.id)} onVote={() => handleVote(e.id)}
                    />
                  ))}
                </div>
              )}
            </motion.section>
          ) : (
            <motion.section key="enter" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="mt-12">
              {!authChecked ? null : !loggedIn ? (
                <div className="max-w-lg mx-auto text-center border-4 border-black bg-white/[0.05] p-10 shadow-[8px_8px_0_var(--guild-primary)]">
                  <div className="text-5xl mb-3">🔐</div>
                  <h2 className="text-4xl uppercase text-white" style={{ fontFamily: F_DISPLAY }}>Log in to enter</h2>
                  <p className="text-sm text-white/60 mt-2 mb-6" style={{ fontFamily: F_MONO }}>You need an Otaku's Domain account to register and keep your entry editable from your profile.</p>
                  <Link to="/auth" className="inline-block px-8 py-3 bg-[var(--guild-primary)] text-black border-4 border-black shadow-[5px_5px_0_#000] text-2xl uppercase" style={{ fontFamily: F_DISPLAY }}>Log in / Sign up</Link>
                </div>
              ) : (
                <CosplayRegisterForm
                  key={myEntry?.id ?? "new"}
                  userId={profile?.id ?? sessionUserId!}
                  defaultName={profile?.displayName || ""}
                  faction={profile?.faction ?? "None"}
                  existing={myEntry}
                  phase={phase}
                  onDone={async () => { await loadMine(); await loadEntries(); await refresh(); setTab("gallery"); }}
                />
              )}
            </motion.section>
          )}
        </AnimatePresence>
      </div>

      <CosplayEntryModal
        entry={openEntry} phase={phase} loggedIn={loggedIn}
        isMyVote={!!openEntry && myVote === openEntry.id} voting={voting}
        onClose={() => setOpenId(null)} onVote={handleVote} onRemoveVote={handleRemoveVote}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20 }}
            className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[120] px-6 py-3 border-4 border-black shadow-[5px_5px_0_#000] text-sm font-bold ${toast.ok ? "bg-emerald-400 text-black" : "bg-red-500 text-white"}`}
            style={{ fontFamily: F_MONO }}
          >
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
