import { useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import { cosplayApi, type CosplayEntryInput, type CosplayMyEntry, type CosplayPhase, type CosplayPublicEntry } from "../../services/cosplayApi";
import { uploadCosplayImage } from "../../services/cosplayStorage";
import ImageDropzone from "./ImageDropzone";
import CosplayCard from "./CosplayCard";
import { F_DISPLAY, F_MONO, F_SFX } from "./cosplayStyles";

const GENDERS = [
  { v: "Female", l: "Female" },
  { v: "Male", l: "Male" },
  { v: "NonBinary", l: "Non-binary" },
  { v: "Other", l: "Other" },
  { v: "PreferNotToSay", l: "Prefer not to say" },
];
const BUILDS = [
  { v: "Handmade", l: "Handmade", d: "I made most of it" },
  { v: "Mixed", l: "Mixed", d: "Part made, part bought" },
  { v: "Bought", l: "Bought", d: "Ready-made outfit" },
];

const EMPTY: CosplayEntryInput = {
  fullName: "", stageName: "", gender: "", characterName: "", seriesName: "", buildType: "Handmade",
  bio: "", whatsApp: "", instagram: "", referenceImageUrl: "", performancePhotoUrl: "", galleryImageUrls: [], acceptedRules: false,
};

interface Props {
  userId: string;
  defaultName?: string;
  faction?: string;
  existing: CosplayMyEntry | null;
  phase: CosplayPhase;
  onDone: () => void;
}

function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-xs uppercase tracking-widest text-white font-bold" style={{ fontFamily: F_MONO }}>
          {label} {required && <span className="text-[var(--guild-primary)]">*</span>}
        </span>
        {hint && <span className="text-[10px] text-white/40" style={{ fontFamily: F_MONO }}>{hint}</span>}
      </div>
      {children}
    </label>
  );
}

const inputCls =
  "w-full bg-black/60 border-2 border-white/25 focus:border-[var(--guild-primary)] focus:shadow-[0_0_0_3px_var(--guild-glow)] outline-none text-white px-3 py-2.5 text-sm transition-all disabled:opacity-60";

export default function CosplayRegisterForm({ userId, defaultName, faction = "None", existing, phase, onDone }: Props) {
  const locked = phase !== "registration";
  const [form, setForm] = useState<CosplayEntryInput>(() =>
    existing
      ? {
          fullName: existing.fullName ?? "", stageName: existing.stageName ?? "", gender: existing.gender ?? "",
          characterName: existing.characterName ?? "", seriesName: existing.seriesName ?? "", buildType: existing.buildType ?? "Handmade",
          bio: existing.bio ?? "", whatsApp: existing.whatsApp ?? "", instagram: existing.instagram ?? "",
          referenceImageUrl: existing.referenceImageUrl ?? "", performancePhotoUrl: existing.performancePhotoUrl ?? "",
          galleryImageUrls: existing.galleryImageUrls ?? [], acceptedRules: true,
        }
      : { ...EMPTY, fullName: defaultName ?? "" }
  );
  const [busy, setBusy] = useState<string | null>(null); // which slot is uploading
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const set = <K extends keyof CosplayEntryInput>(k: K, v: CosplayEntryInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  const upload = async (slot: "photo" | "reference" | "gallery", file: File) => {
    setError(null);
    setBusy(slot);
    try {
      const url = await uploadCosplayImage(file, userId, slot);
      if (slot === "photo") set("performancePhotoUrl", url);
      else if (slot === "reference") set("referenceImageUrl", url);
      else setForm((f) => ({ ...f, galleryImageUrls: [...f.galleryImageUrls, url].slice(0, 4) }));
    } catch (e: any) {
      setError(e.message || "Upload failed.");
    } finally {
      setBusy(null);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = existing ? await cosplayApi.update(form) : await cosplayApi.register(form);
      setSuccess(res.message);
      confetti({ particleCount: 140, spread: 80, origin: { y: 0.7 }, colors: ["#6bb5ff", "#FF2E4D", "#fde047", "#ffffff"] });
      setTimeout(onDone, 1400);
    } catch (e: any) {
      setError(e.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const withdraw = async () => {
    if (!confirm("Withdraw from the contest? Your entry and its photos will be removed.")) return;
    setSaving(true);
    try { await cosplayApi.withdraw(); onDone(); }
    catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  };

  const previewEntry: CosplayPublicEntry = {
    id: existing?.id ?? 0,
    name: form.stageName || form.fullName,
    gender: form.gender,
    characterName: form.characterName,
    seriesName: form.seriesName,
    buildType: form.buildType,
    performancePhotoUrl: form.performancePhotoUrl,
    referenceImageUrl: form.referenceImageUrl,
    galleryImageUrls: form.galleryImageUrls,
    faction,
    voteCount: 0,
    isMine: false,
  };

  return (
    <form onSubmit={submit} className="grid lg:grid-cols-[1fr_340px] gap-8 items-start">
      <div className="flex flex-col gap-8">
        {locked && (
          <div className="border-4 border-black bg-yellow-300 text-black p-4 shadow-[5px_5px_0_#000]" style={{ fontFamily: F_MONO }}>
            <b>ENTRIES LOCKED.</b> Registration closed at 2:45 PM on Dec 19, so nothing can be changed now.
          </div>
        )}

        {/* ---------- Section 1: who ---------- */}
        <section className="relative border-4 border-black bg-white/[0.04] backdrop-blur p-5 sm:p-6 shadow-[6px_6px_0_var(--guild-primary)]">
          <span className="absolute -top-4 left-4 bg-[var(--guild-primary)] text-black px-3 py-0.5 border-2 border-black -rotate-2 text-lg" style={{ fontFamily: F_SFX }}>
            01 · THE COSPLAYER
          </span>
          <div className="grid sm:grid-cols-2 gap-4 mt-3">
            <Field label="Full name" required>
              <input className={inputCls} disabled={locked} value={form.fullName} maxLength={100} onChange={(e) => set("fullName", e.target.value)} placeholder="e.g. Ada Okafor" />
            </Field>
            <Field label="Stage name" hint="shown on the card if set">
              <input className={inputCls} disabled={locked} value={form.stageName} maxLength={60} onChange={(e) => set("stageName", e.target.value)} placeholder="optional" />
            </Field>
          </div>
          <div className="mt-4">
            <Field label="Gender" required>
              <div className="flex flex-wrap gap-2">
                {GENDERS.map((g) => (
                  <motion.button
                    type="button"
                    key={g.v}
                    disabled={locked}
                    whileTap={{ scale: 0.92 }}
                    onClick={() => set("gender", g.v)}
                    className={`px-3 py-1.5 text-xs uppercase font-bold border-2 transition-colors cursor-pointer ${form.gender === g.v ? "bg-[var(--guild-primary)] text-black border-black shadow-[3px_3px_0_#000]" : "bg-black/40 text-white/80 border-white/25 hover:border-white"}`}
                    style={{ fontFamily: F_MONO }}
                  >
                    {g.l}
                  </motion.button>
                ))}
              </div>
            </Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-4 mt-4">
            <Field label="WhatsApp number" required hint="private - organisers only">
              <input className={inputCls} disabled={locked} inputMode="tel" value={form.whatsApp} maxLength={30} onChange={(e) => set("whatsApp", e.target.value)} placeholder="+234 …" />
            </Field>
            <Field label="Instagram" hint="optional, shown publicly">
              <input className={inputCls} disabled={locked} value={form.instagram} maxLength={60} onChange={(e) => set("instagram", e.target.value)} placeholder="@handle" />
            </Field>
          </div>
        </section>

        {/* ---------- Section 2: character ---------- */}
        <section className="relative border-4 border-black bg-white/[0.04] backdrop-blur p-5 sm:p-6 shadow-[6px_6px_0_var(--guild-secondary)]">
          <span className="absolute -top-4 left-4 bg-[var(--guild-secondary)] text-black px-3 py-0.5 border-2 border-black rotate-1 text-lg" style={{ fontFamily: F_SFX }}>
            02 · THE CHARACTER
          </span>
          <div className="grid sm:grid-cols-2 gap-4 mt-3">
            <Field label="Character" required>
              <input className={inputCls} disabled={locked} value={form.characterName} maxLength={100} onChange={(e) => set("characterName", e.target.value)} placeholder="e.g. Nezuko Kamado" />
            </Field>
            <Field label="Anime / Game / Series" required>
              <input className={inputCls} disabled={locked} value={form.seriesName} maxLength={100} onChange={(e) => set("seriesName", e.target.value)} placeholder="e.g. Demon Slayer" />
            </Field>
          </div>
          <div className="mt-4">
            <Field label="How was it made?" required>
              <div className="grid sm:grid-cols-3 gap-2">
                {BUILDS.map((b) => (
                  <motion.button
                    type="button"
                    key={b.v}
                    disabled={locked}
                    whileTap={{ scale: 0.95 }}
                    whileHover={{ y: -2 }}
                    onClick={() => set("buildType", b.v)}
                    className={`text-left p-3 border-2 cursor-pointer transition-colors ${form.buildType === b.v ? "bg-[var(--guild-primary)] text-black border-black shadow-[3px_3px_0_#000]" : "bg-black/40 text-white border-white/25 hover:border-white"}`}
                  >
                    <div className="text-lg leading-none uppercase" style={{ fontFamily: F_DISPLAY }}>{b.l}</div>
                    <div className="text-[10px] mt-1 opacity-70" style={{ fontFamily: F_MONO }}>{b.d}</div>
                  </motion.button>
                ))}
              </div>
            </Field>
          </div>
          <div className="mt-4">
            <Field label="Tell the crowd about your build" hint={`${form.bio.length}/600`}>
              <textarea className={`${inputCls} resize-none`} rows={4} disabled={locked} value={form.bio} maxLength={600} onChange={(e) => set("bio", e.target.value)} placeholder="Materials, hours spent, the hardest part…" />
            </Field>
          </div>
        </section>

        {/* ---------- Section 3: photos ---------- */}
        <section className="relative border-4 border-black bg-white/[0.04] backdrop-blur p-5 sm:p-6 shadow-[6px_6px_0_#fde047]">
          <span className="absolute -top-4 left-4 bg-yellow-300 text-black px-3 py-0.5 border-2 border-black -rotate-1 text-lg" style={{ fontFamily: F_SFX }}>
            03 · THE PHOTOS
          </span>
          <div className="grid sm:grid-cols-2 gap-5 mt-3">
            <ImageDropzone
              label="You in your cosplay" required hint="main card photo" disabled={locked}
              value={form.performancePhotoUrl} uploading={busy === "photo"}
              onSelect={(f) => upload("photo", f)}
            />
            <ImageDropzone
              label="Character reference" hint="optional, enables the compare slider" disabled={locked}
              value={form.referenceImageUrl} uploading={busy === "reference"}
              onSelect={(f) => upload("reference", f)}
              onClear={() => set("referenceImageUrl", "")}
            />
          </div>

          <div className="mt-6">
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-xs uppercase tracking-widest text-white font-bold" style={{ fontFamily: F_MONO }}>More shots</span>
              <span className="text-[10px] text-white/40" style={{ fontFamily: F_MONO }}>{form.galleryImageUrls.length}/4 · poses, details, work-in-progress</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <AnimatePresence>
                {form.galleryImageUrls.map((u, i) => (
                  <motion.div key={u} layout initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.5 }}>
                    <ImageDropzone
                      label={`#${i + 1}`} value={u} disabled={locked}
                      onSelect={() => {}} aspect="square"
                      onClear={() => setForm((f) => ({ ...f, galleryImageUrls: f.galleryImageUrls.filter((x) => x !== u) }))}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
              {form.galleryImageUrls.length < 4 && !locked && (
                <ImageDropzone label="Add" aspect="square" uploading={busy === "gallery"} onSelect={(f) => upload("gallery", f)} />
              )}
            </div>
          </div>
          <p className="mt-4 text-[10px] text-white/40 leading-relaxed" style={{ fontFamily: F_MONO }}>
            Images are auto-compressed. Only upload photos you're happy to show publicly on the contest page.
          </p>
        </section>

        {/* ---------- Rules ---------- */}
        {!locked && (
          <label className="flex items-start gap-3 cursor-pointer border-2 border-white/20 bg-black/40 p-4 hover:border-white/50 transition-colors">
            <input type="checkbox" checked={form.acceptedRules} onChange={(e) => set("acceptedRules", e.target.checked)} className="mt-1 w-5 h-5 accent-[var(--guild-primary)]" />
            <span className="text-xs text-white/80 leading-relaxed" style={{ fontFamily: F_MONO }}>
              I confirm these photos are of me, I agree to them being shown publicly, and I accept the contest rules: one entry per person, the organisers' decision on disqualification is final, and edits lock when registration closes at <b className="text-white">2:45 PM on Dec 19</b>.
            </span>
          </label>
        )}

        <AnimatePresence>
          {error && (
            <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="border-4 border-black bg-red-500 text-white p-3 text-sm font-bold shadow-[4px_4px_0_#000]" style={{ fontFamily: F_MONO }}>
              ⚠ {error}
            </motion.div>
          )}
          {success && (
            <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="border-4 border-black bg-emerald-400 text-black p-3 text-sm font-bold shadow-[4px_4px_0_#000]" style={{ fontFamily: F_MONO }}>
              ✓ {success}
            </motion.div>
          )}
        </AnimatePresence>

        {!locked && (
          <div className="flex flex-wrap items-center gap-4">
            <motion.button
              type="submit"
              disabled={saving || !!busy}
              whileHover={{ scale: 1.03, rotate: -1 }}
              whileTap={{ scale: 0.95 }}
              className="relative px-8 py-3.5 bg-[var(--guild-primary)] text-black border-4 border-black shadow-[6px_6px_0_#000] text-2xl uppercase disabled:opacity-60 cursor-pointer cp-sheen"
              style={{ fontFamily: F_DISPLAY }}
            >
              {saving ? "Sending…" : existing ? "Save changes" : "Enter the showdown"}
            </motion.button>
            {existing && (
              <button type="button" onClick={withdraw} className="text-xs uppercase tracking-widest text-red-400 hover:text-red-300 underline cursor-pointer" style={{ fontFamily: F_MONO }}>
                Withdraw entry
              </button>
            )}
          </div>
        )}
      </div>

      {/* live preview */}
      <aside className="lg:sticky lg:top-28">
        <p className="text-xs uppercase tracking-[0.3em] text-white/50 mb-3 text-center" style={{ fontFamily: F_MONO }}>Live preview</p>
        <CosplayCard entry={previewEntry} phase="registration" maxVotes={0} isMyVote={false} preview />
      </aside>
    </form>
  );
}
