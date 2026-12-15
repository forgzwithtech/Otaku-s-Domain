import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { cosplayApi, type CosplayPhase } from "../../services/cosplayApi";
import { uploadCosplayImage } from "../../services/cosplayStorage";
import { F_DISPLAY, F_MONO, useCosplayStyles } from "./cosplayStyles";

/** Profile-page card: shows the user's cosplay entry and lets them swap their "me in cosplay" photo. */
export default function MyCosplayCard({ userId }: { userId: string }) {
  useCosplayStyles();
  const [entry, setEntry] = useState<any | null>(null);
  const [phase, setPhase] = useState<CosplayPhase>("registration");
  const [loaded, setLoaded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await cosplayApi.getMyEntry();
      setEntry(res.entry);
      setPhase(res.phase);
    } catch { /* ignore */ }
    finally { setLoaded(true); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const swapPhoto = async (file: File) => {
    setMsg(null);
    setUploading(true);
    try {
      const url = await uploadCosplayImage(file, userId, "photo");
      await cosplayApi.updatePhoto(url);
      setEntry((e: any) => ({ ...e, performancePhotoUrl: url }));
      setMsg({ text: "Photo updated.", ok: true });
    } catch (e: any) {
      setMsg({ text: e.message || "Couldn't update photo.", ok: false });
    } finally {
      setUploading(false);
    }
  };

  if (!loaded) return null;
  // No entry and registration is over: nothing to show
  if (!entry && phase !== "registration") return null;

  const editable = phase === "registration";

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
      className="relative border-4 border-black bg-[#0b0b10] shadow-[8px_8px_0_var(--guild-primary)] overflow-hidden"
    >
      <div className="absolute inset-0 cp-halftone opacity-[0.07] pointer-events-none" />
      <div className="relative flex flex-col sm:flex-row">
        {entry ? (
          <div className={`relative w-full sm:w-52 aspect-[3/4] sm:aspect-auto shrink-0 bg-zinc-900 ${uploading ? "cp-scan" : ""}`}>
            <img src={entry.performancePhotoUrl} alt="Your cosplay" className="absolute inset-0 w-full h-full object-cover" />
            {editable && (
              <>
                <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) swapPhoto(f); e.target.value = ""; }} />
                <button
                  onClick={() => fileRef.current?.click()} disabled={uploading}
                  className="absolute bottom-2 left-2 right-2 bg-black/80 hover:bg-white hover:text-black text-white text-[10px] uppercase tracking-widest font-bold py-1.5 border border-white/40 cursor-pointer transition-colors"
                  style={{ fontFamily: F_MONO }}
                >
                  {uploading ? "Uploading…" : "📷 Change photo"}
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="w-full sm:w-52 aspect-[3/4] sm:aspect-auto shrink-0 flex items-center justify-center text-6xl bg-white/[0.04] cp-float">🎭</div>
        )}

        <div className="relative p-5 sm:p-6 flex-1 flex flex-col gap-2">
          <span className="self-start px-2 py-0.5 bg-[var(--guild-primary)] text-black text-[10px] font-black uppercase tracking-widest border-2 border-black -rotate-1" style={{ fontFamily: F_MONO }}>
            Cosplay Showdown
          </span>
          {entry ? (
            <>
              <h3 className="text-4xl uppercase leading-none text-white" style={{ fontFamily: F_DISPLAY, textShadow: "3px 3px 0 var(--guild-primary)" }}>{entry.characterName}</h3>
              <p className="text-xs text-white/60 uppercase tracking-widest" style={{ fontFamily: F_MONO }}>{entry.seriesName} · Entry #{String(entry.id).padStart(3, "0")}</p>
              {(phase === "voting" || phase === "closed") && (
                <p className="text-sm text-white" style={{ fontFamily: F_MONO }}>🗳 <b>{entry.voteCount}</b> votes</p>
              )}
              {entry.isHidden && (
                <p className="text-xs text-red-400 font-bold" style={{ fontFamily: F_MONO }}>Your entry is hidden by the organisers. Contact them for details.</p>
              )}
              <div className="mt-auto pt-3 flex flex-wrap gap-3">
                <Link to="/cosplay?tab=register" className="px-4 py-2 bg-white text-black border-2 border-black text-sm uppercase font-bold hover:bg-[var(--guild-primary)] transition-colors shadow-[3px_3px_0_#000]" style={{ fontFamily: F_DISPLAY }}>
                  {editable ? "Edit entry" : "View entry"}
                </Link>
                <Link to="/cosplay" className="px-4 py-2 bg-transparent text-white border-2 border-white/40 text-sm uppercase font-bold hover:border-white transition-colors" style={{ fontFamily: F_DISPLAY }}>
                  Lineup
                </Link>
              </div>
              {!editable && <p className="text-[10px] text-white/40" style={{ fontFamily: F_MONO }}>Entries lock when registration closes.</p>}
            </>
          ) : (
            <>
              <h3 className="text-4xl uppercase leading-none text-white" style={{ fontFamily: F_DISPLAY }}>Join the showdown</h3>
              <p className="text-xs text-white/60" style={{ fontFamily: F_MONO }}>Registration closes 2:45 PM on Dec 19. Pick your character and get on the lineup.</p>
              <Link to="/cosplay?tab=register" className="mt-auto self-start px-5 py-2.5 bg-[var(--guild-primary)] text-black border-4 border-black text-lg uppercase shadow-[4px_4px_0_#000]" style={{ fontFamily: F_DISPLAY }}>
                Register now ➔
              </Link>
            </>
          )}
          {msg && <p className={`text-xs font-bold ${msg.ok ? "text-emerald-400" : "text-red-400"}`} style={{ fontFamily: F_MONO }}>{msg.text}</p>}
        </div>
      </div>
    </motion.div>
  );
}
