import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import type { CosplayPhase, CosplayPublicEntry } from "../../services/cosplayApi";
import { F_DISPLAY, F_MONO, F_SFX } from "./cosplayStyles";

export const FACTION_STYLE: Record<string, { label: string; color: string }> = {
  Blue: { label: "Azure Syndicate", color: "#6bb5ff" },
  Red: { label: "Crimson Vanguard", color: "#FF2E4D" },
  None: { label: "Unaligned", color: "#a855f7" },
};

interface Props {
  entry: CosplayPublicEntry;
  phase: CosplayPhase;
  maxVotes: number;
  isMyVote: boolean;
  rank?: number;
  index?: number;
  preview?: boolean;
  onOpen?: () => void;
  onVote?: () => void;
  voting?: boolean;
}

export default function CosplayCard({ entry, phase, maxVotes, isMyVote, rank, index = 0, preview, onOpen, onVote, voting }: Props) {
  const faction = FACTION_STYLE[entry.faction] ?? FACTION_STYLE.None;

  // 3D tilt
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [7, -7]), { stiffness: 220, damping: 18 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-9, 9]), { stiffness: 220, damping: 18 });

  const pct = maxVotes > 0 ? Math.max(4, Math.round((entry.voteCount / maxVotes) * 100)) : 0;
  const showVotes = phase === "voting" || phase === "closed";
  const canVote = phase === "voting" && !entry.isMine && !preview;

  return (
    <motion.div
      initial={{ opacity: 0, y: 40, rotate: index % 2 ? 1.5 : -1.5 }}
      whileInView={{ opacity: 1, y: 0, rotate: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ type: "spring", stiffness: 140, damping: 18, delay: Math.min(index, 6) * 0.05 }}
      style={{ perspective: 900 }}
      className="relative"
    >
      <motion.div
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          mx.set((e.clientX - r.left) / r.width - 0.5);
          my.set((e.clientY - r.top) / r.height - 0.5);
        }}
        onMouseLeave={() => { mx.set(0); my.set(0); }}
        style={{ rotateX: rx, rotateY: ry, transformStyle: "preserve-3d" }}
        className={`relative bg-[#0b0b10] border-4 ${isMyVote ? "border-yellow-300" : "border-black"} shadow-[7px_7px_0_var(--guild-primary)] cp-sheen ${preview ? "" : "cursor-pointer"}`}
        onClick={onOpen}
      >
        {/* image */}
        <div className="relative aspect-[3/4] overflow-hidden bg-zinc-900">
          {entry.performancePhotoUrl ? (
            <motion.img
              src={entry.performancePhotoUrl}
              alt={`${entry.name} as ${entry.characterName}`}
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover"
              whileHover={{ scale: 1.07 }}
              transition={{ duration: 0.5 }}
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-white/30 text-xs" style={{ fontFamily: F_MONO }}>
              YOUR PHOTO HERE
            </div>
          )}
          <div className="absolute inset-0 cp-halftone opacity-[0.12] pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/70 to-transparent pointer-events-none" />

          {/* entry number stamp */}
          <div
            className="absolute top-3 left-3 bg-white text-black px-2.5 py-1 border-2 border-black shadow-[3px_3px_0_#000] -rotate-3"
            style={{ fontFamily: F_DISPLAY, transform: "translateZ(40px) rotate(-3deg)" }}
          >
            <span className="text-[10px] tracking-widest mr-1 opacity-60">NO.</span>
            <span className="text-lg leading-none">{preview ? "??" : String(entry.id).padStart(3, "0")}</span>
          </div>

          {/* rank crown */}
          {rank && rank <= 3 && showVotes && entry.voteCount > 0 && (
            <motion.div
              initial={{ scale: 0, rotate: -40 }}
              animate={{ scale: 1, rotate: 8 }}
              transition={{ type: "spring", stiffness: 300, damping: 12 }}
              className="absolute top-2 right-2 text-3xl drop-shadow-[0_3px_0_#000]"
              style={{ transform: "translateZ(50px)" }}
            >
              {rank === 1 ? "👑" : rank === 2 ? "🥈" : "🥉"}
            </motion.div>
          )}

          {entry.isMine && (
            <div className="absolute top-12 left-3 bg-yellow-300 text-black text-[10px] font-black px-2 py-0.5 border-2 border-black rotate-2" style={{ fontFamily: F_MONO }}>
              YOU
            </div>
          )}

          {/* text */}
          <div className="absolute inset-x-0 bottom-0 p-4" style={{ transform: "translateZ(30px)" }}>
            <p className="text-[10px] uppercase tracking-[0.2em] text-white/60 mb-1 truncate" style={{ fontFamily: F_MONO }}>
              {entry.seriesName || "Series"}
            </p>
            <h3 className="text-3xl leading-[0.95] uppercase text-white break-words" style={{ fontFamily: F_DISPLAY, textShadow: "3px 3px 0 var(--guild-primary)" }}>
              {entry.characterName || "Character"}
            </h3>
            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <span className="text-xs text-white/90 font-bold truncate max-w-[60%]" style={{ fontFamily: F_MONO }}>
                {entry.name || "Cosplayer"}
              </span>
              <span
                className="text-[9px] px-1.5 py-0.5 font-black uppercase tracking-wider border border-black"
                style={{ background: faction.color, color: "#000", fontFamily: F_MONO }}
              >
                {faction.label}
              </span>
            </div>
          </div>
        </div>

        {/* footer */}
        <div className="p-3 flex items-center gap-3 bg-black border-t-4 border-black">
          {showVotes ? (
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between mb-1">
                <span className="text-[9px] uppercase tracking-widest text-white/50" style={{ fontFamily: F_MONO }}>Votes</span>
                <motion.span
                  key={entry.voteCount}
                  initial={{ scale: 1.6, color: "#fde047" }}
                  animate={{ scale: 1, color: "#ffffff" }}
                  className="text-2xl leading-none"
                  style={{ fontFamily: F_DISPLAY }}
                >
                  {entry.voteCount}
                </motion.span>
              </div>
              <div className="h-2 bg-white/10 border border-white/20 overflow-hidden">
                <motion.div
                  className="h-full"
                  style={{ background: "linear-gradient(90deg, var(--guild-primary), var(--guild-secondary))" }}
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ type: "spring", stiffness: 90, damping: 18 }}
                />
              </div>
            </div>
          ) : (
            <div className="flex-1 text-[10px] uppercase tracking-widest text-white/40" style={{ fontFamily: F_MONO }}>
              {phase === "registration" ? "Voting opens 3:00 PM · Dec 19" : "Voting opens soon"}
            </div>
          )}

          {canVote && onVote && (
            <motion.button
              whileTap={{ scale: 0.88, rotate: -4 }}
              whileHover={{ scale: 1.06 }}
              disabled={voting}
              onClick={(e) => { e.stopPropagation(); onVote(); }}
              className={`px-4 py-2 border-2 border-black text-sm uppercase shadow-[3px_3px_0_#000] disabled:opacity-60 ${isMyVote ? "bg-yellow-300 text-black" : "bg-[var(--guild-primary)] text-black hover:bg-white"}`}
              style={{ fontFamily: F_SFX, letterSpacing: "0.06em" }}
            >
              {isMyVote ? "Your Pick ✓" : "Vote!"}
            </motion.button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
