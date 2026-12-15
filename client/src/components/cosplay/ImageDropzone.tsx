import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { F_DISPLAY, F_MONO } from "./cosplayStyles";

interface Props {
  label: string;
  hint?: string;
  required?: boolean;
  value?: string | null;
  uploading?: boolean;
  disabled?: boolean;
  aspect?: "portrait" | "square" | "wide";
  onSelect: (file: File) => void;
  onClear?: () => void;
}

const ASPECT = { portrait: "aspect-[3/4]", square: "aspect-square", wide: "aspect-video" } as const;

export default function ImageDropzone({ label, hint, required, value, uploading, disabled, aspect = "portrait", onSelect, onClear }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);

  const pick = (files: FileList | null) => {
    const f = files?.[0];
    if (f) onSelect(f);
  };

  return (
    <div>
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-xs uppercase tracking-widest text-white font-bold" style={{ fontFamily: F_MONO }}>
          {label} {required && <span className="text-[var(--guild-primary)]">*</span>}
        </span>
        {hint && <span className="text-[10px] text-white/40" style={{ fontFamily: F_MONO }}>{hint}</span>}
      </div>

      <motion.div
        whileHover={disabled ? undefined : { scale: 1.015 }}
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (!disabled) pick(e.dataTransfer.files); }}
        onClick={() => !disabled && inputRef.current?.click()}
        className={`relative ${ASPECT[aspect]} w-full overflow-hidden border-[3px] border-dashed transition-colors ${disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"} ${drag ? "border-[var(--guild-primary)] bg-[var(--guild-primary)]/10" : "border-white/30 bg-white/[0.03]"} ${uploading ? "cp-scan" : ""}`}
      >
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />

        <AnimatePresence mode="wait">
          {value ? (
            <motion.img
              key={value}
              src={value}
              alt={label}
              initial={{ opacity: 0, scale: 1.1 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center p-3">
              <motion.span animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 2.2 }} className="text-3xl">📸</motion.span>
              <span className="text-lg uppercase text-white/80 leading-none" style={{ fontFamily: F_DISPLAY }}>Drop image</span>
              <span className="text-[10px] text-white/40" style={{ fontFamily: F_MONO }}>or tap to browse</span>
            </motion.div>
          )}
        </AnimatePresence>

        {value && !uploading && !disabled && (
          <div className="absolute inset-x-0 bottom-0 bg-black/70 text-center py-1.5 text-[10px] uppercase tracking-widest text-white opacity-0 hover:opacity-100 transition-opacity" style={{ fontFamily: F_MONO }}>
            Tap to replace
          </div>
        )}

        {uploading && (
          <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
            <span className="text-xs uppercase tracking-widest text-white animate-pulse" style={{ fontFamily: F_MONO }}>Uploading…</span>
          </div>
        )}
      </motion.div>

      {value && onClear && !disabled && (
        <button
          type="button"
          onClick={onClear}
          className="mt-1.5 text-[10px] uppercase tracking-widest text-red-400 hover:text-red-300 cursor-pointer"
          style={{ fontFamily: F_MONO }}
        >
          ✕ Remove
        </button>
      )}
    </div>
  );
}
