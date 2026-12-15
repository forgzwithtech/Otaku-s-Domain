import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "react-router-dom";
import type { CosplayPhase, CosplayPublicEntry } from "../../services/cosplayApi";
import { FACTION_STYLE } from "./CosplayCard";
import { F_DISPLAY, F_MONO, F_SFX } from "./cosplayStyles";

interface Props {
  entry: CosplayPublicEntry | null;
  phase: CosplayPhase;
  loggedIn: boolean;
  isMyVote: boolean;
  voting: boolean;
  onClose: () => void;
  onVote: (id: number) => void;
  onRemoveVote: () => void;
}

export default function CosplayEntryModal({ entry, phase, loggedIn, isMyVote, voting, onClose, onVote, onRemoveVote }: Props) {
  const [active, setActive] = useState(0);
  const [compare, setCompare] = useState(55);

  useEffect(() => { setActive(0); setCompare(55); }, [entry?.id]);

  useEffect(() => {
    if (!entry) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [entry, onClose]);

  const images = entry ? [entry.performancePhotoUrl, ...entry.galleryImageUrls] : [];
  const faction = entry ? FACTION_STYLE[entry.faction] ?? FACTION_STYLE.None : FACTION_STYLE.None;

  return (
    <AnimatePresence>
      {entry && (
        <motion.div
          key="backdrop"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md overflow-y-auto p-3 sm:p-8"
        >
          <motion.div
            initial={{ opacity: 0, y: 60, scale: 0.9, rotate: -2 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
            exit={{ opacity: 0, y: 40, scale: 0.92 }}
            transition={{ type: "spring", stiffness: 220, damping: 22 }}
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-5xl mx-auto bg-[#0b0b10] border-4 border-black shadow-[10px_10px_0_var(--guild-primary)] grid md:grid-cols-[1.1fr_1fr]"
          >
            <button onClick={onClose} className="absolute -top-4 -right-3 z-20 w-10 h-10 bg-white text-black border-4 border-black text-lg font-black hover:bg-red-500 hover:text-white transition-colors cursor-pointer" aria-label="Close">✕</button>

            {/* images */}
            <div className="p-3 sm:p-4 bg-black">
              <div className="relative aspect-[3/4] overflow-hidden bg-zinc-900 border-2 border-white/10">
                <AnimatePresence mode="wait">
                  <motion.img
                    key={images[active]}
                    src={images[active]}
                    alt={entry.characterName}
                    initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }}
                    transition={{ duration: 0.25 }}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                </AnimatePresence>

                {/* compare overlay (character reference revealed by slider, only on the main photo) */}
                {entry.referenceImageUrl && active === 0 && (
                  <>
                    <img
                      src={entry.referenceImageUrl}
                      alt="Character reference"
                      className="absolute inset-0 w-full h-full object-cover"
                      style={{ clipPath: `inset(0 ${100 - compare}% 0 0)` }}
                    />
                    <div className="absolute top-0 bottom-0 w-[3px] bg-white shadow-[0_0_12px_#fff] pointer-events-none" style={{ left: `${compare}%` }}>
                      <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white text-black flex items-center justify-center text-xs font-black border-2 border-black">⇆</div>
                    </div>
                    <span className="absolute top-2 left-2 bg-black/80 text-white text-[9px] px-1.5 py-0.5 uppercase tracking-widest" style={{ fontFamily: F_MONO }}>Character</span>
                    <span className="absolute top-2 right-2 bg-black/80 text-white text-[9px] px-1.5 py-0.5 uppercase tracking-widest" style={{ fontFamily: F_MONO }}>Cosplay</span>
                    <input
                      type="range" min={0} max={100} value={compare}
                      onChange={(e) => setCompare(Number(e.target.value))}
                      aria-label="Compare character and cosplay"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                    />
                  </>
                )}
              </div>

              {images.length > 1 && (
                <div className="mt-3 grid grid-cols-5 gap-2">
                  {images.map((src, i) => (
                    <motion.button
                      key={src} whileHover={{ y: -3 }} whileTap={{ scale: 0.92 }}
                      onClick={() => setActive(i)}
                      className={`aspect-square overflow-hidden border-2 cursor-pointer ${i === active ? "border-[var(--guild-primary)]" : "border-white/20 opacity-70 hover:opacity-100"}`}
                    >
                      <img src={src} alt="" className="w-full h-full object-cover" />
                    </motion.button>
                  ))}
                </div>
              )}
              {entry.referenceImageUrl && active === 0 && (
                <p className="mt-2 text-[10px] text-white/40 text-center" style={{ fontFamily: F_MONO }}>← drag across the photo to compare with the original →</p>
              )}
            </div>

            {/* details */}
            <div className="p-5 sm:p-7 flex flex-col gap-4 relative overflow-hidden">
              <div className="absolute -right-10 -top-10 w-56 h-56 rounded-full cp-halftone opacity-20 pointer-events-none" />
              <div className="flex items-center gap-2 flex-wrap">
                <span className="bg-white text-black px-2 py-0.5 border-2 border-black text-sm -rotate-2" style={{ fontFamily: F_DISPLAY }}>NO. {String(entry.id).padStart(3, "0")}</span>
                <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider border border-black" style={{ background: faction.color, color: "#000", fontFamily: F_MONO }}>{faction.label}</span>
                <span className="px-2 py-0.5 text-[10px] uppercase tracking-wider border border-white/30 text-white/70" style={{ fontFamily: F_MONO }}>{entry.buildType}</span>
              </div>

              <div>
                <p className="text-[11px] uppercase tracking-[0.25em] text-white/50" style={{ fontFamily: F_MONO }}>{entry.seriesName}</p>
                <h2 className="text-5xl sm:text-6xl uppercase leading-[0.9] text-white mt-1" style={{ fontFamily: F_DISPLAY, textShadow: "4px 4px 0 var(--guild-primary)" }}>{entry.characterName}</h2>
                <p className="mt-3 text-lg text-white font-bold" style={{ fontFamily: F_MONO }}>by {entry.name}</p>
              </div>

              {entry.bio && (
                <div className="border-l-4 border-[var(--guild-primary)] pl-4 py-1 text-sm text-white/80 leading-relaxed whitespace-pre-line">{entry.bio}</div>
              )}

              {entry.instagram && (
                <a href={`https://instagram.com/${entry.instagram}`} target="_blank" rel="noreferrer" className="text-sm text-[var(--guild-secondary)] hover:underline" style={{ fontFamily: F_MONO }}>
                  @{entry.instagram} ↗
                </a>
              )}

              <div className="mt-auto pt-4 border-t-2 border-white/10">
                {(phase === "voting" || phase === "closed") && (
                  <div className="mb-4 flex items-baseline gap-2">
                    <motion.span key={entry.voteCount} initial={{ scale: 1.8, color: "#fde047" }} animate={{ scale: 1, color: "#fff" }} className="text-6xl leading-none" style={{ fontFamily: F_DISPLAY }}>{entry.voteCount}</motion.span>
                    <span className="text-xs uppercase tracking-widest text-white/50" style={{ fontFamily: F_MONO }}>votes</span>
                  </div>
                )}

                {phase === "voting" ? (
                  entry.isMine ? (
                    <p className="text-xs text-white/60" style={{ fontFamily: F_MONO }}>This is your entry. You can't vote for yourself.</p>
                  ) : !loggedIn ? (
                    <Link to="/auth" className="inline-block px-6 py-3 bg-white text-black border-4 border-black shadow-[5px_5px_0_var(--guild-primary)] text-xl uppercase hover:bg-[var(--guild-primary)] transition-colors" style={{ fontFamily: F_DISPLAY }}>
                      Log in to vote
                    </Link>
                  ) : (
                    <div className="flex items-center gap-4 flex-wrap">
                      <motion.button
                        whileHover={{ scale: 1.05, rotate: -1.5 }} whileTap={{ scale: 0.92 }}
                        disabled={voting}
                        onClick={() => onVote(entry.id)}
                        className={`px-8 py-3 border-4 border-black text-3xl uppercase shadow-[6px_6px_0_#000] cursor-pointer disabled:opacity-60 ${isMyVote ? "bg-yellow-300 text-black" : "bg-[var(--guild-primary)] text-black"} ${!isMyVote ? "cp-pulse-ring" : ""}`}
                        style={{ fontFamily: F_SFX, letterSpacing: "0.06em" }}
                      >
                        {isMyVote ? "Your pick ✓" : "Vote for this cosplay"}
                      </motion.button>
                      {isMyVote && (
                        <button onClick={onRemoveVote} className="text-xs uppercase tracking-widest text-white/50 hover:text-white underline cursor-pointer" style={{ fontFamily: F_MONO }}>Remove vote</button>
                      )}
                    </div>
                  )
                ) : phase === "closed" ? (
                  <p className="text-xs uppercase tracking-widest text-white/50" style={{ fontFamily: F_MONO }}>Voting has ended.</p>
                ) : (
                  <p className="text-xs uppercase tracking-widest text-white/50" style={{ fontFamily: F_MONO }}>Voting opens 3:00 PM · Dec 19</p>
                )}
                {phase === "voting" && !isMyVote && loggedIn && !entry.isMine && (
                  <p className="mt-3 text-[10px] text-white/40" style={{ fontFamily: F_MONO }}>One vote per account - you can switch your pick until voting ends.</p>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
