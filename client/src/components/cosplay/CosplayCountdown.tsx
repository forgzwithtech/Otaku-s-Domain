import { AnimatePresence, motion } from "framer-motion";
import { F_DISPLAY, F_MONO } from "./cosplayStyles";

function Digit({ value }: { value: string }) {
  return (
    <span className="relative inline-block overflow-hidden align-top" style={{ width: "0.64em", height: "1em", lineHeight: 1 }}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={{ y: "105%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={{ y: "-105%", opacity: 0 }}
          transition={{ type: "spring", stiffness: 520, damping: 34 }}
          className="absolute inset-0 flex items-center justify-center"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function Cell({ value, label, size }: { value: number; label: string; size: "lg" | "sm" }) {
  const str = String(value).padStart(2, "0");
  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className={`relative bg-black text-white border-[3px] border-white/90 shadow-[4px_4px_0_var(--guild-primary)] ${size === "lg" ? "px-3 sm:px-4 py-2 text-4xl sm:text-6xl" : "px-2 py-1 text-xl sm:text-2xl"}`}
        style={{ fontFamily: F_DISPLAY, transform: "skewX(-6deg)" }}
      >
        <span className="inline-flex" style={{ transform: "skewX(6deg)" }}>
          {str.split("").map((c, i) => <Digit key={i} value={c} />)}
        </span>
      </div>
      <span className="text-[9px] sm:text-[10px] uppercase tracking-[0.25em] text-white/60 font-bold" style={{ fontFamily: F_MONO }}>
        {label}
      </span>
    </div>
  );
}

export default function CosplayCountdown({ msLeft, size = "lg" }: { msLeft: number; size?: "lg" | "sm" }) {
  const total = Math.floor(msLeft / 1000);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return (
    <div className="flex items-start justify-center gap-2 sm:gap-3">
      {d > 0 && <Cell value={d} label="Days" size={size} />}
      <Cell value={h} label="Hours" size={size} />
      <Cell value={m} label="Mins" size={size} />
      <Cell value={s} label="Secs" size={size} />
    </div>
  );
}
