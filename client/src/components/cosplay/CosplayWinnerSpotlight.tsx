import { useEffect, useRef } from "react";
import { motion, useInView } from "framer-motion";
import confetti from "canvas-confetti";
import type { CosplayWinner } from "../../services/cosplayApi";
import { F_DISPLAY, F_MONO, F_SFX, useCosplayStyles } from "./cosplayStyles";

/** The big "winner announced" block. The headline text is admin-editable, the name/character/photo come from the winner's registration. */
export default function CosplayWinnerSpotlight({ winner, compact = false }: { winner: CosplayWinner; compact?: boolean }) {
  useCosplayStyles();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });

  useEffect(() => {
    if (!inView) return;
    const colors = ["#fde047", "#ffffff", "#6bb5ff", "#FF2E4D", "#a855f7"];
    confetti({ particleCount: 120, spread: 90, origin: { x: 0.2, y: 0.7 }, colors });
    confetti({ particleCount: 120, spread: 90, origin: { x: 0.8, y: 0.7 }, colors });
    const t = setTimeout(() => confetti({ particleCount: 80, spread: 120, origin: { y: 0.5 }, colors }), 700);
    return () => clearTimeout(t);
  }, [inView]);

  return (
    <div ref={ref} className="relative">
      <div className="manga-panel">
        <div className={`manga-panel-inner relative overflow-hidden ${compact ? "px-5 sm:px-10 py-10" : "px-5 sm:px-12 py-12 sm:py-16"}`}>
          <div className="absolute inset-0 halftone pointer-events-none" />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[900px] h-[900px] speed-burst cp-spin-slow pointer-events-none" />

          <div className="relative grid md:grid-cols-[320px_1fr] gap-8 sm:gap-12 items-center">
            {/* photo */}
            <motion.div
              initial={{ opacity: 0, scale: 0.6, rotate: -12 }}
              animate={inView ? { opacity: 1, scale: 1, rotate: -3 } : {}}
              transition={{ type: "spring", stiffness: 150, damping: 14 }}
              className="relative mx-auto w-full max-w-[300px]"
            >
              <div className="relative aspect-[3/4] border-[6px] border-yellow-300 shadow-[10px_10px_0_#000] bg-zinc-900 overflow-hidden cp-sheen">
                <img src={winner.photoUrl} alt={`${winner.name} as ${winner.characterName}`} className="absolute inset-0 w-full h-full object-cover" />
                <div className="absolute inset-0 cp-halftone opacity-[0.1] pointer-events-none" />
              </div>
              <motion.div
                initial={{ y: -80, opacity: 0, rotate: -30 }}
                animate={inView ? { y: 0, opacity: 1, rotate: -14 } : {}}
                transition={{ delay: 0.5, type: "spring", stiffness: 200, damping: 10 }}
                className="absolute -top-9 -left-5 text-6xl sm:text-7xl drop-shadow-[0_4px_0_#000]"
              >
                👑
              </motion.div>
            </motion.div>

            {/* text */}
            <div className="text-center md:text-left">
              <motion.span
                initial={{ scale: 2.4, rotate: 24, opacity: 0 }}
                animate={inView ? { scale: 1, rotate: -3, opacity: 1 } : {}}
                transition={{ delay: 0.2, type: "spring", stiffness: 260, damping: 14 }}
                className="inline-block px-3 py-1 border-[3px] border-yellow-300 bg-black text-yellow-300 text-xs sm:text-sm font-black tracking-[0.25em] shadow-[3px_3px_0_#fde047]"
                style={{ fontFamily: F_MONO }}
              >
                🏆 OFFICIAL RESULT
              </motion.span>

              <motion.h2
                initial={{ opacity: 0, y: 30 }}
                animate={inView ? { opacity: 1, y: 0 } : {}}
                transition={{ delay: 0.35, type: "spring", stiffness: 120, damping: 16 }}
                className={`mt-5 uppercase leading-[0.9] text-white ${compact ? "text-4xl sm:text-6xl" : "text-5xl sm:text-7xl"}`}
                style={{ fontFamily: F_DISPLAY, textShadow: "4px 4px 0 var(--guild-primary)" }}
              >
                {winner.headline}
              </motion.h2>

              <motion.p
                initial={{ opacity: 0, x: -30 }}
                animate={inView ? { opacity: 1, x: 0 } : {}}
                transition={{ delay: 0.6, type: "spring" }}
                className={`mt-5 text-yellow-300 leading-none ${compact ? "text-5xl sm:text-7xl" : "text-6xl sm:text-8xl"}`}
                style={{ fontFamily: F_SFX, letterSpacing: "0.03em", textShadow: "4px 4px 0 #000" }}
              >
                {winner.name}
              </motion.p>

              <motion.div initial={{ opacity: 0 }} animate={inView ? { opacity: 1 } : {}} transition={{ delay: 0.9 }} className="mt-5">
                <p className="text-xl sm:text-2xl text-white font-bold" style={{ fontFamily: F_MONO }}>
                  as <span className="text-[var(--guild-primary)]">{winner.characterName}</span>
                </p>
                <p className="text-xs uppercase tracking-[0.3em] text-white/50 mt-1" style={{ fontFamily: F_MONO }}>{winner.seriesName}</p>
                <p className="mt-4 inline-block bg-white text-black px-3 py-1 border-2 border-black text-lg shadow-[3px_3px_0_#000]" style={{ fontFamily: F_DISPLAY }}>
                  {winner.voteCount} VOTES
                </p>
              </motion.div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
