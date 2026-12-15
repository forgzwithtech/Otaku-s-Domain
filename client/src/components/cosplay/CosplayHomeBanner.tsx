import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { cosplayApi, type CosplayPublicEntry } from "../../services/cosplayApi";
import { useCosplayPhase } from "../../hooks/useCosplayPhase";
import CosplayCountdown from "./CosplayCountdown";
import CosplayWinnerSpotlight from "./CosplayWinnerSpotlight";
import { F_DISPLAY, F_MONO, F_SFX, useCosplayStyles } from "./cosplayStyles";

const COPY = {
  registration: { tag: "REGISTRATION OPEN", sfx: "ENTER!!", head: "Think you can pull it off?", sub: "Sign up with your character before the doors close.", cta: "Enter the Showdown", to: "/cosplay?tab=register", color: "#34d399" },
  intermission: { tag: "REGISTRATION CLOSED", sfx: "HOLD ON…", head: "The lineup is locked.", sub: "Voting opens at 3:00 PM. Scout the competition now.", cta: "See the Lineup", to: "/cosplay", color: "#fbbf24" },
  voting: { tag: "VOTING IS LIVE", sfx: "VOTE!!", head: "Who wears it best?", sub: "One vote per account. Make it count.", cta: "Cast Your Vote", to: "/cosplay", color: "#f43f5e" },
  closed: { tag: "VOTING ENDED", sfx: "GG!", head: "The votes are in.", sub: "The winner will be announced shortly.", cta: "See the Lineup", to: "/cosplay", color: "#a1a1aa" },
} as const;

export default function CosplayHomeBanner() {
  useCosplayStyles();
  const { phase, msLeft, targetLabel, status, winner } = useCosplayPhase();
  const [entries, setEntries] = useState<CosplayPublicEntry[]>([]);
  const c = COPY[phase];

  useEffect(() => {
    cosplayApi.getEntries().then((r) => setEntries(r.entries)).catch(() => {});
  }, [phase]);

  const strip = [...entries].sort((a, b) => b.voteCount - a.voteCount).slice(0, 12);
  const loop = strip.length ? [...strip, ...strip] : [];

  if (winner) {
    return (
      <section className="relative px-4 w-full">
        <div className="max-w-6xl mx-auto">
          <CosplayWinnerSpotlight winner={winner} compact />
          <div className="mt-5 text-center">
            <Link to="/cosplay" className="inline-block px-6 py-2.5 bg-white text-black border-4 border-black shadow-[5px_5px_0_var(--guild-primary)] text-lg uppercase hover:bg-[var(--guild-primary)] transition-colors" style={{ fontFamily: F_DISPLAY }}>
              See all entries ➔
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="relative px-4 w-full">
      <motion.div
        initial={{ opacity: 0, y: 60, rotate: -1 }}
        whileInView={{ opacity: 1, y: 0, rotate: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ type: "spring", stiffness: 100, damping: 18 }}
        className="relative max-w-6xl mx-auto"
      >
        <div className="manga-panel">
          <div className="manga-panel-inner relative overflow-hidden px-5 sm:px-10 py-10 sm:py-14">
            {/* background fx */}
            <div className="absolute inset-0 halftone pointer-events-none" />
            <div className="absolute -right-32 -top-32 w-[520px] h-[520px] speed-burst cp-spin-slow pointer-events-none" />
            <div className="absolute -left-6 -bottom-10 text-[160px] sm:text-[260px] leading-none text-white/[0.04] select-none pointer-events-none cp-float" style={{ fontFamily: F_DISPLAY }}>コスプレ</div>

            <div className="relative grid lg:grid-cols-[1.2fr_1fr] gap-10 items-center">
              <div>
                <motion.span
                  key={phase}
                  initial={{ scale: 2.4, rotate: 24, opacity: 0 }} animate={{ scale: 1, rotate: -3, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 14 }}
                  className="inline-block px-3 py-1 border-[3px] bg-black text-xs sm:text-sm font-black tracking-[0.25em]"
                  style={{ borderColor: c.color, color: c.color, fontFamily: F_MONO, boxShadow: `3px 3px 0 ${c.color}` }}
                >
                  <span className="inline-block w-2 h-2 rounded-full mr-2 animate-pulse" style={{ background: c.color }} />
                  {c.tag}
                </motion.span>

                <h2 className="mt-5 text-5xl sm:text-7xl uppercase leading-[0.88] text-white" style={{ fontFamily: F_DISPLAY }}>
                  Cosplay<br />
                  <span className="text-transparent" style={{ WebkitTextStroke: "2.5px var(--guild-primary)" }}>Showdown</span>
                </h2>

                <motion.span
                  animate={{ rotate: [-4, 3, -4], scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 2.4 }}
                  className="absolute right-0 top-0 hidden sm:block text-4xl text-yellow-300 drop-shadow-[3px_3px_0_#000]"
                  style={{ fontFamily: F_SFX }}
                >
                  {c.sfx}
                </motion.span>

                <p className="mt-4 text-xl sm:text-2xl text-white font-bold" style={{ fontFamily: F_MONO }}>{c.head}</p>
                <p className="mt-1 text-sm text-white/60 max-w-md" style={{ fontFamily: F_MONO }}>{c.sub}</p>

                <div className="mt-7 flex flex-wrap items-center gap-4">
                  <Link to={c.to}>
                    <motion.span
                      whileHover={{ scale: 1.06, rotate: -1.5 }} whileTap={{ scale: 0.94 }}
                      className="inline-block px-7 py-3 bg-[var(--guild-primary)] text-black border-4 border-black shadow-[6px_6px_0_#000] text-2xl uppercase cp-sheen cursor-pointer"
                      style={{ fontFamily: F_DISPLAY }}
                    >
                      {c.cta} ➔
                    </motion.span>
                  </Link>
                  {status && (
                    <span className="text-xs text-white/50 uppercase tracking-widest" style={{ fontFamily: F_MONO }}>
                      {status.totalEntries} cosplayers · {status.totalVotes} votes
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col items-center gap-4">
                <span className="text-xs uppercase tracking-[0.3em] text-white/60" style={{ fontFamily: F_MONO }}>{targetLabel}</span>
                {phase !== "closed" ? <CosplayCountdown msLeft={msLeft} size="sm" /> : <span className="text-6xl" style={{ fontFamily: F_SFX }}>🏆</span>}
                <span className="text-[10px] uppercase tracking-widest text-white/40 text-center" style={{ fontFamily: F_MONO }}>
                  Registration closes 2:45 PM · Voting opens 3:00 PM<br />Dec 19
                </span>
              </div>
            </div>

            {/* ticker of entrants */}
            {loop.length > 0 && (
              <div className="relative mt-10 -mx-5 sm:-mx-10 overflow-hidden border-y-4 border-black bg-black/70 py-4">
                <div className="flex gap-4 w-max cp-ticker">
                  {loop.map((e, i) => (
                    <Link key={`${e.id}-${i}`} to="/cosplay" className="group relative w-28 sm:w-32 shrink-0">
                      <div className="aspect-[3/4] overflow-hidden border-[3px] border-white/80 shadow-[3px_3px_0_var(--guild-primary)] group-hover:-translate-y-1 transition-transform">
                        <img src={e.performancePhotoUrl} alt={e.characterName} loading="lazy" className="w-full h-full object-cover" />
                      </div>
                      <p className="mt-1 text-[10px] text-white/80 truncate uppercase tracking-wider" style={{ fontFamily: F_MONO }}>{e.characterName}</p>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </section>
  );
}
