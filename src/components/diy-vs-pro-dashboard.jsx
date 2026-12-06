"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  Camera, Upload, Hammer, HardHat, MapPin, Fuel, AlertTriangle,
  CheckCircle2, Loader2, Plus, Trash2, Scale, ClipboardList, PoundSterling,
  ListChecks, Clock, ShieldAlert, PhoneCall, ExternalLink, Ruler,
  Package, Layers, Droplets, Wrench, Scissors, PaintBucket, ShoppingCart,
  Boxes, Drill, Plug, Fan, Gauge, Info, MessageSquare, Star,
  Building2, Sparkles, Home, FileText
} from "lucide-react";
import {
  FREE_ESTIMATE_USES_PER_MONTH,
  PRO_MONTHLY_PRICE_GBP,
  CONTRACTOR_MONTHLY_PRICE_GBP,
} from "@/lib/pricing";

/* =========================================================================
   DIY vs PRO — Property Calculators & Visual Guide
   -------------------------------------------------------------------------
   Single-file frontend dashboard.
   Modules:
     A. Visual Assessor  — photo upload -> AI issue diagnosis + material list
     B. Material Engine  — dual-tier (Trade Merchant / Retail) pricing + travel calc
     C. Labour Estimator — UK postcode -> regional multiplier -> pro quote
     D. Decision Matrix  — live DIY vs PRO ledger + Verdict Card
     E. Step-by-Step Guide — AI-generated phased fix plan: timing, UK building
        regs, safety warnings, official pro-finder directories, and an optional
        Beginner Mode (difficulty rating, confidence booster, common mistakes)
     F. Materials & Tools Guide — visual cards with real Pexels photos: material
        quality notes + supplier names, and tools needed with buy vs rent logic
     G. Design Studio — house shape/size/style brief -> AI structural concept
        spec (Claude) + a generated exterior concept render (OpenAI images)
   All costs recalculate in real time from a single shared state.
   ========================================================================= */

/* ---------------------------- DESIGN TOKENS -----------------------------
   Dark glassmorphism theme: near-black base, translucent blurred zinc
   panels, bright accent colours tuned for contrast against dark backgrounds
   (the old palette was tuned for a light "blueprint paper" background —
   the same hex values would wash out on dark, hence brighter accents here). */
const T = {
  paper:    "#0B0D10",              // near-black app background (behind the ambient photo)
  panel:    "rgba(24,26,32,0.78)",  // translucent zinc-900 glass card
  panelBg:  "rgba(24,26,32,0.92)",  // less-translucent variant for opaque-feeling surfaces (inputs, header)
  ink:      "#F1F5F9",              // near-white primary text
  faint:    "#94A3B8",              // slate-400 secondary text
  line:     "rgba(255,255,255,0.09)", // hairline border on dark glass
  blue:     "#60A5FA",              // structural / headings accent
  diy:      "#34D399",              // DIY side (bright emerald)
  diySoft:  "rgba(52,211,153,0.14)",
  pro:      "#FB923C",              // PRO side (bright orange)
  proSoft:  "rgba(251,146,60,0.14)",
  danger:   "#F87171",
  amber:    "#FBBF24",
  amberSoft:"rgba(251,191,36,0.14)",
  dangerSoft:"rgba(248,113,113,0.14)",
  inputBg:  "#1C2027",              // dark input/select field background
  headerBg: "rgba(9,10,13,0.85)",   // solid-feeling glass cover bar for the masthead
};
const money = (n) =>
  "£" + (isFinite(n) ? n : 0).toLocaleString("en-GB", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
const num = (v) => { const n = parseFloat(v); return isFinite(n) ? n : 0; };

/* ------------------- MOCK DATABASE (would live in Supabase) -------------- */

// Regional labour multipliers keyed on UK postcode *area* letters.
const REGION_MULTIPLIERS = {
  // London
  EC: 1.30, WC: 1.30, E: 1.30, N: 1.30, NW: 1.30, SE: 1.30, SW: 1.30, W: 1.30,
  // South East commuter belt
  KT: 1.20, TW: 1.20, CR: 1.18, BR: 1.18, SM: 1.18, GU: 1.20, RG: 1.18, SL: 1.20, OX: 1.15, BN: 1.12, ME: 1.10,
  // Midlands — baseline
  B: 1.00, CV: 1.00, LE: 1.00, NG: 1.00, DE: 1.00, ST: 0.98, WS: 1.00, WV: 0.98, NN: 1.02,
  // North
  L: 0.90, M: 0.95, LS: 0.93, S: 0.90, NE: 0.88, SR: 0.88, DH: 0.88, BD: 0.88,
  HD: 0.90, PR: 0.90, BL: 0.90, WN: 0.90, CH: 0.92, WA: 0.93, HU: 0.88, YO: 0.92, CA: 0.88,
  // Wales
  CF: 0.95, SA: 0.90, NP: 0.95, LL: 0.90,
  // Scotland
  G: 0.98, EH: 1.05, AB: 1.00, DD: 0.95,
  // Northern Ireland
  BT: 0.85,
};

// Typical UK petrol/diesel car combined-cycle economy — used as the travel
// cost fallback whenever the user hasn't entered their own vehicle's mpg.
const DEFAULT_MPG = 40;

// Baseline national trade day rates (£/day). "regulated" flags safety-critical trades.
const TRADES = [
  { id: "general",     name: "General Builder",          rate: 230, regulated: false },
  { id: "bricklayer",  name: "Bricklayer",               rate: 240, regulated: false },
  { id: "plasterer",   name: "Plasterer",                rate: 220, regulated: false },
  { id: "tiler",       name: "Tiler",                    rate: 220, regulated: false },
  { id: "groundwork",  name: "Groundworker",             rate: 210, regulated: false },
  { id: "landscaper",  name: "Landscaper",               rate: 190, regulated: false },
  { id: "roofer",      name: "Roofer",                   rate: 250, regulated: false },
  { id: "damp",        name: "Damp Specialist",          rate: 260, regulated: false },
  { id: "electrician", name: "Electrician (Part P)",     rate: 280, regulated: true  },
  { id: "gas",         name: "Gas Engineer (Gas Safe)",  rate: 300, regulated: true  },
];

// Keyword -> icon/colour lookup so material & tool cards get a relevant glyph
// without depending on hotlinked retailer product photos.
const MATERIAL_ICON_RULES = [
  { test: /tile|grout/i,                       icon: Layers,      color: T.blue },
  { test: /plaster|render|skim|paint/i,        icon: PaintBucket, color: T.blue },
  { test: /membrane|damp|dpc|waterproof/i,     icon: Droplets,    color: T.pro },
  { test: /pva|sbr|bond|adhesive|glue|sealant/i,icon: Droplets,   color: T.amber },
  { test: /insulation|board|sheet/i,           icon: Layers,      color: T.diy },
  { test: /brick|block|mortar|cement|sand/i,   icon: Boxes,       color: T.faint },
];
function materialIcon(name = "") {
  const hit = MATERIAL_ICON_RULES.find((r) => r.test.test(name));
  return hit || { icon: Package, color: T.faint };
}

const TOOL_ICON_RULES = [
  { test: /drill/i,                                 icon: Drill },
  { test: /trowel|float|scraper|filling knife|paint/i, icon: PaintBucket },
  { test: /saw|cutter|disc|scissors/i,               icon: Scissors },
  { test: /meter|gauge|thermo|hygrometer/i,          icon: Gauge },
  { test: /dehumidifier|fan|blower|extract/i,        icon: Fan },
  { test: /mixer|bucket|paddle/i,                    icon: Boxes },
  { test: /level|ruler|tape|square/i,                icon: Ruler },
  { test: /electric|plug|cable|socket/i,              icon: Plug },
];
function toolIcon(name = "") {
  const hit = TOOL_ICON_RULES.find((r) => r.test.test(name));
  return (hit && hit.icon) || Wrench;
}

// Drop-in replacement for useState that persists to localStorage under `key`
// and restores from it on mount — used for every piece of "research" state
// (diagnosis, guides, materials, design concepts) so closing the tab or
// refreshing doesn't lose a session. Never used for ephemeral UI/paywall
// state (access, modals, busy/error flags). Silently no-ops on quota errors
// or when storage is unavailable rather than breaking the app.
//
// Always initializes to `defaultValue` (matching what the server rendered —
// localStorage doesn't exist there) and only reads the persisted value in a
// post-mount effect. Reading it during the initializer instead would make
// the client's first render disagree with the server-rendered HTML whenever
// something was actually persisted, which React surfaces as a hydration
// mismatch and recovers from by discarding the mismatched subtree — exactly
// the kind of bug this two-phase approach avoids. The one-render flash from
// default -> restored value is the standard, accepted trade-off.
function usePersistentState(key, defaultValue) {
  const [state, setState] = useState(defaultValue);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) setState(JSON.parse(raw));
    } catch {
      // Storage unavailable or corrupt — just keep the default.
    }
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // read only once, on mount

  useEffect(() => {
    if (!hydrated) return; // don't clobber the persisted value with the default before we've read it
    try {
      window.localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Storage full or unavailable — this session just won't survive a
      // reload; never let a quota error break the app.
    }
  }, [key, state, hydrated]);

  return [state, setState];
}

/* --------------------------- SMALL UI ATOMS ------------------------------ */

// Uppercase blueprint-style label above a field or block.
function Eyebrow({ children, color = T.blue }) {
  return (
    <div className="text-xs font-bold uppercase" style={{ color, letterSpacing: "0.14em", fontFamily: "'Archivo', sans-serif" }}>
      {children}
    </div>
  );
}

// Matches any valid (possibly incomplete) decimal the user could be mid-way
// through typing — "", "-", ".", "0.", "0.63" — so partial states never get
// rejected/reset while still blocking stray non-numeric characters.
const PARTIAL_DECIMAL_RE = /^-?\d*\.?\d*$/;

// Numeric input with £ / unit adornment. All money edits flow through here.
// Deliberately type="text" rather than type="number": native number inputs
// have finicky, browser-inconsistent handling of in-progress decimals
// (typing "." or ".6" could get silently reset), which showed up as visible
// glitches while editing. Validating the string ourselves keeps every
// intermediate typing state under our control.
function Field({ label, value, onChange, prefix, suffix, step = 1, width = "w-full" }) {
  return (
    <label className={`block ${width}`}>
      <span className="block text-xs mb-1" style={{ color: T.faint }}>{label}</span>
      <div className="flex items-center rounded border overflow-hidden focus-within:ring-2"
           style={{ borderColor: T.line, background: T.inputBg }}>
        {prefix && <span className="px-2 text-sm" style={{ color: T.faint }}>{prefix}</span>}
        <input
          type="text" inputMode="decimal" step={step} value={value}
          onChange={(e) => { if (PARTIAL_DECIMAL_RE.test(e.target.value)) onChange(e.target.value); }}
          className="w-full px-2 py-1.5 text-sm outline-none"
          style={{ fontFamily: "'IBM Plex Mono', monospace", color: T.ink, background: "transparent" }}
        />
        {suffix && <span className="px-2 text-xs whitespace-nowrap" style={{ color: T.faint }}>{suffix}</span>}
      </div>
    </label>
  );
}

function Panel({ title, icon: Icon, accent = T.blue, children, subtitle }) {
  return (
    <section className="rounded-xl border shadow-xl overflow-hidden backdrop-blur-md" style={{ background: T.panel, borderColor: T.line }}>
      <header className="flex items-center gap-2 px-4 py-3 border-b" style={{ borderColor: T.line }}>
        {Icon && <Icon size={16} style={{ color: accent }} />}
        <h3 className="font-bold text-sm uppercase" style={{ color: T.ink, letterSpacing: "0.08em", fontFamily: "'Archivo', sans-serif" }}>
          {title}
        </h3>
        {subtitle && <span className="ml-auto text-xs" style={{ color: T.faint }}>{subtitle}</span>}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

// Pre-emptive PRO gate — blurs its children and shows an upgrade CTA when
// the device isn't PRO/CONTRACTOR yet, instead of only surfacing a paywall
// reactively after a 402. Shared across every PRO-only feature panel.
function ProGate({ isPro, title, description, onUpgrade, badge = "PRO", children }) {
  return (
    <div className="space-y-4 relative">
      {!isPro && (
        <div className="absolute inset-0 z-10 rounded-xl flex flex-col items-center justify-center p-6 text-center backdrop-blur-md"
             style={{ background: "rgba(11,13,16,0.6)", border: `1px solid ${T.line}` }}>
          <div className="w-12 h-12 rounded-full flex items-center justify-center mb-3"
               style={{ background: "rgba(96,165,250,0.12)", border: `1px solid ${T.blue}` }}>
            <Sparkles size={22} style={{ color: T.blue }} />
          </div>
          <h3 className="text-base font-bold" style={{ color: T.ink, fontFamily: "'Archivo', sans-serif" }}>{title}</h3>
          <p className="text-xs mt-1 mb-4 max-w-xs" style={{ color: T.faint }}>{description}</p>
          <button onClick={onUpgrade}
                  className="rounded-lg py-2 px-4 font-bold text-xs text-white"
                  style={{ background: T.blue, fontFamily: "'Archivo', sans-serif", letterSpacing: "0.06em" }}>
            UPGRADE TO {badge}
          </button>
        </div>
      )}
      <div className={!isPro ? "opacity-30 pointer-events-none select-none" : ""}>
        {children}
      </div>
    </div>
  );
}

/* ====================== MODULE A — VISUAL ASSESSOR ======================= */

function VisualAssessor({ onMaterials, onAnalysis, deviceId, onPaywall, onAccessChange, isPro, onUpgrade }) {
  const [image, setImage] = usePersistentState("diyvspro_session_assess_image", null); // { data, mediaType, previewUrl }
  const [description, setDescription] = usePersistentState("diyvspro_session_assess_description", "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = usePersistentState("diyvspro_session_assess_result", null);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);
  const [mockupBusy, setMockupBusy] = useState(false);
  const [mockupError, setMockupError] = useState("");
  const [mockupImage, setMockupImage] = usePersistentState("diyvspro_session_assess_mockup", null);

  const visualizeFix = async () => {
    if (!image || !result) return;
    if (!isPro) { onUpgrade?.(); return; }
    setMockupBusy(true); setMockupError(""); setMockupImage(null);
    try {
      const response = await fetch("/api/design-mockup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageData: image.data, mediaType: image.mediaType,
          issue: result.issue, rootCause: result.rootCause, deviceId,
        }),
      });
      const data = await response.json();
      onAccessChange?.();
      if (!response.ok) {
        if (onPaywall?.(response, data)) return;
        throw new Error(data.error || "Mockup generation failed");
      }
      setMockupImage(data.image);
    } catch (e) {
      setMockupError(e.message || "Couldn't generate a mockup — try again.");
    } finally {
      setMockupBusy(false);
    }
  };

  // Read a File into base64 for the vision request + object URL for preview.
  const loadFile = (file) => {
    if (!file || !file.type.startsWith("image/")) { setError("Please drop a JPG or PNG photo."); return; }
    setError("");
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      // Downscale to keep the base64 payload well under the platform's ~4.5MB
      // request body limit — full-res phone photos routinely blow past it.
      const MAX_DIMENSION = 1600;
      const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      URL.revokeObjectURL(objectUrl);
      // previewUrl is the same data URL used for the API payload — plain
      // JSON (unlike an object URL), so it survives localStorage persistence.
      setImage({ data: dataUrl.split(",")[1], mediaType: "image/jpeg", previewUrl: dataUrl });
    };
    img.onerror = () => { setError("Couldn't read that photo — try a different file."); URL.revokeObjectURL(objectUrl); };
    img.src = objectUrl;
  };

  // Vision analysis: strict-JSON prompt so the response can drive the estimator.
  // A photo, a description, or both are accepted — the API just needs at least one.
  const analyse = async () => {
    if (!image && !description.trim()) return;
    setBusy(true); setError(""); setResult(null);
    try {
      const response = await fetch("/api/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageData: image?.data, mediaType: image?.mediaType,
          description: description.trim(), deviceId,
        }),
      });
      let parsed;
      try {
        parsed = await response.json();
      } catch {
        throw new Error(`Server error (${response.status}) — the photo may be too large. Try a smaller image.`);
      }
      onAccessChange?.();
      if (!response.ok) {
        if (onPaywall?.(response, parsed)) return;
        throw new Error(parsed.error || "Analysis failed");
      }
      setResult(parsed);
      onAnalysis(parsed);                                   // feeds labour tab + verdict safety flag
      onMaterials(                                          // feeds material engine
        (parsed.materials || []).map((m, i) => ({
          id: Date.now() + i, name: m.name, qty: num(m.qty) || 1,
          unit: m.unit || "each", budget: num(m.budget), high: num(m.high),
        }))
      );
    } catch (e) {
      setError(e.message || "Analysis failed — try a clearer photo or re-run.");
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <Panel title="What DIY vs PRO does" icon={HardHat} subtitle="photo → diagnosis → costed verdict">
        <p className="text-sm" style={{ color: T.ink }}>
          Upload a photo (or just describe the problem) and an AI surveyor identifies the issue, explains the root
          cause, and builds a fix plan — flagging anything that legally needs a certified trade. From there the
          app prices materials at both trade and retail rates, estimates regional labour costs from your postcode,
          and lays out a straight DIY-vs-PRO cost comparison. PRO unlocks step-by-step guides with UK building-regs
          and safety notes, a materials & tools shopping guide, and Design Studio for room/garden redesign concepts.
        </p>
      </Panel>

    <div className="grid md:grid-cols-2 gap-4">
      {/* Upload zone */}
      <Panel title="Photo Upload" icon={Camera} subtitle="damp, cracks, subfloors, gardens…">
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); loadFile(e.dataTransfer.files[0]); }}
          onClick={() => fileRef.current?.click()}
          role="button" tabIndex={0}
          onKeyDown={(e) => e.key === "Enter" && fileRef.current?.click()}
          className="rounded-lg border-2 border-dashed flex flex-col items-center justify-center text-center cursor-pointer p-6 transition-colors"
          style={{ minHeight: "14rem", borderColor: dragOver ? T.blue : T.line, background: dragOver ? "rgba(96,165,250,0.10)" : "transparent" }}
        >
          {image ? (
            <img src={image.previewUrl} alt="Uploaded issue" className="max-h-64 rounded shadow" />
          ) : (
            <>
              <Upload size={28} style={{ color: T.blue }} />
              <p className="mt-2 text-sm font-medium" style={{ color: T.ink }}>Drag & drop a photo of the problem</p>
              <p className="text-xs mt-1" style={{ color: T.faint }}>or click to browse — JPG / PNG</p>
            </>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="hidden"
                 onChange={(e) => loadFile(e.target.files[0])} />
        </div>

        <label className="block mt-3">
          <span className="block text-xs mb-1" style={{ color: T.faint }}>
            {image ? "Add extra detail (optional)" : "…or just describe the issue"}
          </span>
          <textarea
            value={description} onChange={(e) => setDescription(e.target.value)} rows={3}
            placeholder="e.g. Damp patch on the north wall, musty smell, gets worse after heavy rain…"
            className="w-full rounded border px-2 py-1.5 text-sm outline-none" style={{ borderColor: T.line, background: T.inputBg, color: T.ink }}
          />
        </label>

        <button
          onClick={analyse} disabled={(!image && !description.trim()) || busy}
          className="mt-3 w-full rounded py-2.5 font-bold text-sm text-white flex items-center justify-center gap-2 disabled:opacity-40"
          style={{ background: T.blue, fontFamily: "'Archivo', sans-serif", letterSpacing: "0.06em" }}
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <ClipboardList size={16} />}
          {busy ? "SURVEYING…" : "IDENTIFY PROBLEM & BUILD FIX PLAN"}
        </button>
        {error && <p className="mt-2 text-xs" style={{ color: T.danger }}>{error}</p>}
      </Panel>

      {/* Diagnosis output */}
      <Panel title="Surveyor's Report" icon={HardHat}
             subtitle={result ? `severity: ${result.severity}` : "awaiting photo or description"}>
        {!result && !busy && (
          <p className="text-sm" style={{ color: T.faint }}>
            Upload a photo, describe the issue in words, or both — the assessor will identify the issue,
            explain the root cause, write a step-by-step fix guide and push the exact material list into
            the price engine. A photo gives the most accurate diagnosis, but a good description works too.
          </p>
        )}
        {busy && <p className="text-sm animate-pulse" style={{ color: T.faint }}>Reading brickwork, moisture patterns, levels…</p>}
        {result && (
          <div className="space-y-3 text-sm" style={{ color: T.ink }}>
            <div>
              <Eyebrow>Identified issue</Eyebrow>
              <p className="font-semibold text-base mt-0.5">{result.issue}</p>
            </div>
            <div>
              <Eyebrow>Likely root cause</Eyebrow>
              <p className="mt-0.5">{result.rootCause}</p>
            </div>
            {result.regulated && (
              <div className="flex items-start gap-2 rounded p-2 text-xs font-semibold"
                   style={{ background: T.dangerSoft, color: T.danger }}>
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                Regulated work — a certified {result.trade} is required by law. The verdict will enforce this.
              </div>
            )}
            <div>
              <Eyebrow>Fix guide</Eyebrow>
              <ol className="mt-1 space-y-1 list-decimal list-inside">
                {(result.steps || []).map((s, i) => <li key={i}>{s}</li>)}
              </ol>
            </div>
            <div className="flex items-center gap-2 rounded p-2 text-xs font-semibold"
                 style={{ background: T.diySoft, color: T.diy }}>
              <CheckCircle2 size={14} />
              {result.materials?.length || 0} materials sent to the price engine · trade &amp; days sent to labour estimator
            </div>

            {image && (
              <div className="pt-2 border-t" style={{ borderColor: T.line }}>
                <button onClick={visualizeFix} disabled={mockupBusy}
                        className="w-full rounded py-2 text-xs font-bold text-white flex items-center justify-center gap-2 disabled:opacity-40"
                        style={{ background: T.blue, fontFamily: "'Archivo', sans-serif", letterSpacing: "0.05em" }}>
                  {mockupBusy ? <Loader2 size={14} className="animate-spin" /> : "🎨"}
                  {mockupBusy ? "GENERATING MOCKUP…" : "VISUALIZE THE FIX (AI MOCKUP)"}
                  {!isPro && !mockupBusy && (
                    <span className="text-[9px] font-bold uppercase rounded-full px-1.5 py-0.5" style={{ background: "rgba(255,255,255,0.2)" }}>PRO</span>
                  )}
                </button>
                {mockupError && <p className="mt-1 text-xs" style={{ color: T.danger }}>{mockupError}</p>}
                {mockupImage && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <div>
                      <Eyebrow>Before</Eyebrow>
                      <img src={image.previewUrl} alt="Before" className="mt-1 rounded w-full object-cover" style={{ aspectRatio: "1/1" }} />
                    </div>
                    <div>
                      <Eyebrow color={T.diy}>After (AI mockup)</Eyebrow>
                      <img src={mockupImage} alt="After — AI generated mockup" className="mt-1 rounded w-full object-cover" style={{ aspectRatio: "1/1" }} />
                    </div>
                  </div>
                )}
                {mockupImage && (
                  <p className="mt-1 text-[11px]" style={{ color: T.faint }}>
                    AI-generated impression only — not a guarantee of the actual finished result.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </Panel>
    </div>
    </div>
  );
}

// A numeric table cell that owns its own draft text, independent of the
// parent's numeric echo-back. Without this, every keystroke round-trips
// through `num()` and back into `value`, which silently drops a trailing
// "." (typing "1." would render back as "1", so the next digit typed
// produces "15" instead of "1.5") — the exact glitch this fixes. The parent
// still gets a live `onCommit` on every keystroke for totals to recalculate
// as you type; only the displayed text stays locally authoritative.
function NumberCell({ value, onCommit, className, style }) {
  const [draft, setDraft] = useState(() => String(value));
  return (
    <input
      type="text" inputMode="decimal" value={draft}
      onChange={(e) => {
        const v = e.target.value;
        if (!PARTIAL_DECIMAL_RE.test(v)) return;
        setDraft(v);
        onCommit(v);
      }}
      className={className} style={style}
    />
  );
}

/* ================ MODULE B — DUAL-TIER MATERIAL PRICE ENGINE ============== */

function MaterialEngine({ materials, setMaterials, tier, setTier, travel, setTravel, travelCost }) {
  const edit = (id, key, val) =>
    setMaterials(materials.map((m) => (m.id === id ? { ...m, [key]: key === "name" || key === "unit" ? val : num(val) } : m)));
  const addRow = () =>
    setMaterials([...materials, { id: Date.now(), name: "New material", qty: 1, unit: "each", budget: 0, high: 0 }]);
  const remove = (id) => setMaterials(materials.filter((m) => m.id !== id));

  const totals = useMemo(() => ({
    budget: materials.reduce((s, m) => s + m.qty * m.budget, 0),
    high:   materials.reduce((s, m) => s + m.qty * m.high, 0),
  }), [materials]);

  return (
    <div className="space-y-4">
      <Panel title="Dual-Tier Material Pricing" icon={PoundSterling}
             subtitle="Trade Merchant = bulk/trade pricing · Retail = B&Q / Travis Perkins / Screwfix shelf price">
        {/* Tier toggle drives which column feeds the DIY & PRO totals */}
        <div className="flex rounded overflow-hidden border mb-3 w-full sm:w-auto" style={{ borderColor: T.line }}>
          {[
            { id: "budget", label: `Trade Merchant · ${money(totals.budget)}` },
            { id: "high",   label: `Retail (B&Q/Travis/Screwfix) · ${money(totals.high)}` },
          ].map((t) => (
            <button key={t.id} onClick={() => setTier(t.id)}
              className="flex-1 px-4 py-2 text-xs font-bold uppercase"
              style={{
                fontFamily: "'Archivo', sans-serif", letterSpacing: "0.06em",
                background: tier === t.id ? T.blue : T.inputBg,
                color: tier === t.id ? "white" : T.faint,
              }}>
              {t.label}
            </button>
          ))}
        </div>

        {/* Editable ledger — every cell live-updates the Decision Matrix */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
            <thead>
              <tr className="text-left text-xs uppercase" style={{ color: T.faint }}>
                <th className="py-1 pr-2 font-semibold">Material</th>
                <th className="py-1 pr-2 font-semibold w-20">Qty</th>
                <th className="py-1 pr-2 font-semibold w-24">Unit</th>
                <th className="py-1 pr-2 font-semibold w-28" style={{ color: tier === "budget" ? T.blue : T.faint }}>Trade £</th>
                <th className="py-1 pr-2 font-semibold w-28" style={{ color: tier === "high" ? T.blue : T.faint }}>Retail £</th>
                <th className="py-1 pr-2 font-semibold w-24 text-right">Line</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {materials.map((m) => {
                const line = m.qty * (tier === "budget" ? m.budget : m.high);
                return (
                  <tr key={m.id} className="border-t" style={{ borderColor: T.line }}>
                    <td className="py-1 pr-2">
                      <input value={m.name} onChange={(e) => edit(m.id, "name", e.target.value)}
                             className="w-full bg-transparent outline-none" style={{ minWidth: "10rem", color: T.ink }} />
                    </td>
                    <td><NumberCell value={m.qty} onCommit={(v) => edit(m.id, "qty", v)}
                               className="w-16 rounded border px-1 py-0.5" style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} /></td>
                    <td><input value={m.unit} onChange={(e) => edit(m.id, "unit", e.target.value)}
                               className="w-20 rounded border px-1 py-0.5" style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} /></td>
                    <td><NumberCell value={m.budget} onCommit={(v) => edit(m.id, "budget", v)}
                               className="w-24 rounded border px-1 py-0.5" style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} /></td>
                    <td><NumberCell value={m.high} onCommit={(v) => edit(m.id, "high", v)}
                               className="w-24 rounded border px-1 py-0.5" style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} /></td>
                    <td className="text-right font-semibold" style={{ color: T.ink }}>{money(line)}</td>
                    <td className="text-right">
                      <button onClick={() => remove(m.id)} aria-label={`Remove ${m.name}`}>
                        <Trash2 size={14} style={{ color: T.faint }} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <button onClick={addRow} className="mt-3 flex items-center gap-1 text-xs font-bold" style={{ color: T.blue }}>
          <Plus size={14} /> Add material row
        </button>
      </Panel>

      {/* DIY travel overheads — merchant runs are a real hidden cost */}
      <Panel title="DIY Travel Expenses" icon={Fuel} accent={T.diy}
             subtitle="merchant runs are where DIY budgets quietly leak">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Field label={`Vehicle economy (defaults to ${DEFAULT_MPG} if blank)`} suffix="mpg" value={travel.mpg} onChange={(v) => setTravel({ ...travel, mpg: v })} />
          <Field label="Distance to merchant (one way)" suffix="miles" value={travel.miles} onChange={(v) => setTravel({ ...travel, miles: v })} />
          <Field label="Number of trips" suffix="trips" value={travel.trips} onChange={(v) => setTravel({ ...travel, trips: v })} />
          <Field label="Fuel price" prefix="£" suffix="/litre" step={0.01} value={travel.fuelPrice} onChange={(v) => setTravel({ ...travel, fuelPrice: v })} />
        </div>
        <p className="mt-3 text-sm" style={{ color: T.ink, fontFamily: "'IBM Plex Mono', monospace" }}>
          {num(travel.trips)} round trips × {num(travel.miles) * 2} mi ÷ {num(travel.mpg) > 0 ? num(travel.mpg) : DEFAULT_MPG} mpg
          {num(travel.mpg) <= 0 && <span style={{ color: T.faint }}> (assumed)</span>} →
          <span className="font-bold" style={{ color: T.diy }}> {money(travelCost)}</span> added to the DIY column.
        </p>
      </Panel>
    </div>
  );
}

/* ================ MODULE C — REGIONAL LABOUR COST ESTIMATOR =============== */

// Extract the letter prefix of a UK postcode ("SW1A 1AA" -> "SW").
const postcodeArea = (pc) => (pc.trim().toUpperCase().match(/^[A-Z]{1,2}/) || [""])[0];

function LabourEstimator({ labour, setLabour, region, proLabour }) {
  const trade = TRADES.find((t) => t.id === labour.tradeId) || TRADES[0];
  return (
    <Panel title="Regional Labour Estimator" icon={MapPin} accent={T.pro}
           subtitle="baseline UK day rates × postcode multiplier">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <label className="block">
          <span className="block text-xs mb-1" style={{ color: T.faint }}>UK postcode</span>
          <input value={labour.postcode} onChange={(e) => setLabour({ ...labour, postcode: e.target.value })}
                 placeholder="e.g. L1, M4, SW11"
                 className="w-full rounded border px-2 py-1.5 text-sm uppercase outline-none"
                 style={{ borderColor: T.line, fontFamily: "'IBM Plex Mono', monospace", background: T.inputBg, color: T.ink }} />
        </label>
        <label className="block">
          <span className="block text-xs mb-1" style={{ color: T.faint }}>Trade required</span>
          <select value={labour.tradeId}
                  onChange={(e) => {
                    const t = TRADES.find((x) => x.id === e.target.value);
                    setLabour({ ...labour, tradeId: e.target.value, dayRate: t ? t.rate : 0 });
                  }}
                  className="w-full rounded border px-2 py-1.5 text-sm" style={{ borderColor: T.line, background: T.inputBg, color: T.ink }}>
          <option value="" disabled>Select a trade…</option>
          {TRADES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <Field label="Day rate (editable)" prefix="£" suffix="/day" value={labour.dayRate}
               onChange={(v) => setLabour({ ...labour, dayRate: v })} />
        <Field label="Estimated days" suffix="days" step={0.5} value={labour.days}
               onChange={(v) => setLabour({ ...labour, days: v })} />
      </div>

      {/* Region readout */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"
           style={{ fontFamily: "'IBM Plex Mono', monospace", color: T.ink }}>
        <span>Area <b>{region.area || "—"}</b></span>
        <span>multiplier <b style={{ color: region.mult > 1 ? T.pro : T.diy }}>×{region.mult.toFixed(2)}</b></span>
        <span>{money(num(labour.dayRate))} × {num(labour.days)}d × {region.mult.toFixed(2)} =
          <b style={{ color: T.pro }}> {money(proLabour)}</b></span>
        {trade.regulated && (
          <span className="flex items-center gap-1 font-bold" style={{ color: T.danger }}>
            <AlertTriangle size={13} /> regulated trade
          </span>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 md:grid-cols-3 gap-3">
        <Field label="Actual quote received (overrides estimate)" prefix="£" value={labour.actualQuote}
               onChange={(v) => setLabour({ ...labour, actualQuote: v })} />
        <Field label="Builder material markup" suffix="%" value={labour.markup}
               onChange={(v) => setLabour({ ...labour, markup: v })} />
      </div>
      <p className="mt-2 text-xs" style={{ color: T.faint }}>
        Leave "actual quote" at 0 to use the regional estimate. Builders typically add 10–15% on materials they supply.
      </p>
    </Panel>
  );
}

/* ==================== MODULE D — DECISION MATRIX + VERDICT ================ */

function DecisionMatrix({ diy, pro, verdict, timeValue, setTimeValue, diyHours, setDiyHours }) {
  // Balance beam: share of total cost on each side (the signature live gauge).
  const total = diy.total + pro.total || 1;
  const diyShare = (diy.total / total) * 100;

  return (
    <div className="space-y-4">
      {/* The beam — tilts live as any number on any tab changes */}
      <div className="rounded-lg border p-4" style={{ background: T.panel, borderColor: T.line }}>
        <div className="flex items-center justify-between text-xs font-bold uppercase"
             style={{ fontFamily: "'Archivo', sans-serif", letterSpacing: "0.1em" }}>
          <span style={{ color: T.diy }}>DIY {money(diy.total)}</span>
          <Scale size={16} style={{ color: T.blue }} />
          <span style={{ color: T.pro }}>PRO {money(pro.total)}</span>
        </div>
        <div className="mt-2 h-3 rounded-full overflow-hidden flex" role="img"
             aria-label={`DIY ${money(diy.total)} versus professional ${money(pro.total)}`}>
          <div style={{ width: `${diyShare}%`, background: T.diy, transition: "width 300ms ease" }} />
          <div style={{ width: `${100 - diyShare}%`, background: T.pro, transition: "width 300ms ease" }} />
        </div>
      </div>

      {/* Two-column ledger */}
      <div className="grid md:grid-cols-2 gap-4">
        {/* LEFT — DIY */}
        <Panel title="DIY Estimator" icon={Hammer} accent={T.diy}>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <Field label="Your time value" prefix="£" suffix="/hr" value={timeValue} onChange={setTimeValue} />
            <Field label="Your hours on the job" suffix="hrs" step={0.5} value={diyHours} onChange={setDiyHours} />
          </div>
          <dl className="text-sm space-y-1.5" style={{ fontFamily: "'IBM Plex Mono', monospace", color: T.ink }}>
            {[
              ["Materials (" + diy.tierLabel + ")", diy.materials],
              ["Travel & fuel", diy.travel],
              ["Value of your time", diy.time],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between border-b pb-1" style={{ borderColor: T.line }}>
                <dt style={{ color: T.faint }}>{k}</dt><dd className="font-semibold">{money(v)}</dd>
              </div>
            ))}
            <div className="flex justify-between pt-1 text-base font-bold" style={{ color: T.diy }}>
              <dt>DIY TOTAL</dt><dd>{money(diy.total)}</dd>
            </div>
          </dl>
        </Panel>

        {/* RIGHT — PRO */}
        <Panel title="Professional Quote" icon={HardHat} accent={T.pro}>
          <dl className="text-sm space-y-1.5 mt-1" style={{ fontFamily: "'IBM Plex Mono', monospace", color: T.ink }}>
            {[
              [pro.usingActual ? "Labour (your real quote)" : "Labour (regional estimate)", pro.labour],
              [`Materials + ${pro.markupPct}% builder markup`, pro.materials],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between border-b pb-1" style={{ borderColor: T.line }}>
                <dt style={{ color: T.faint }}>{k}</dt><dd className="font-semibold">{money(v)}</dd>
              </div>
            ))}
            <div className="flex justify-between pt-1 text-base font-bold" style={{ color: T.pro }}>
              <dt>PRO TOTAL</dt><dd>{money(pro.total)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs" style={{ color: T.faint }}>
            Set postcode, trade and days in the Labour tab — or type a real quote to override.
          </p>
        </Panel>
      </div>

      {/* VERDICT CARD — stamped site-sign, hazard striped when safety forces PRO */}
      <div
        className="rounded-lg p-5 text-center border-2"
        style={{
          borderColor: verdict.color,
          background: verdict.hazard
            ? `repeating-linear-gradient(45deg, ${T.proSoft}, ${T.proSoft} 14px, rgba(251,146,60,0.06) 14px, rgba(251,146,60,0.06) 28px)`
            : verdict.diyWins ? T.diySoft : T.proSoft,
        }}
      >
        <Eyebrow color={verdict.color}>The bottom line</Eyebrow>
        <p className="mt-1 text-2xl md:text-3xl font-black uppercase"
           style={{ color: verdict.color, fontFamily: "'Archivo', sans-serif", letterSpacing: "0.04em" }}>
          {verdict.headline}
        </p>
        <p className="mt-1 text-sm font-medium" style={{ color: T.ink }}>{verdict.detail}</p>
      </div>
    </div>
  );
}

/* ================ MODULE E — AI STEP-BY-STEP GUIDE ========================= */

const SEVERITIES = ["low", "medium", "high"];

function StepByStepGuide({ analysis, materials, trade, region, labour, roomDims, setRoomDims, deviceId, onPaywall, onAccessChange, isPro, onUpgrade }) {
  const [severity, setSeverity] = usePersistentState("diyvspro_session_guide_severity", analysis?.severity || "medium");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [guide, setGuide] = usePersistentState("diyvspro_session_guide_result", null);
  const [beginnerMode, setBeginnerMode] = usePersistentState("diyvspro_session_guide_beginner", true);

  const [showMeasure, setShowMeasure] = useState(false);
  const [measurePhoto, setMeasurePhoto] = usePersistentState("diyvspro_session_guide_measurephoto", null); // { data, mediaType, previewUrl }
  const [refObject, setRefObject] = usePersistentState("diyvspro_session_guide_refobject", "a4");
  const [measureBusy, setMeasureBusy] = useState(false);
  const [measureError, setMeasureError] = useState("");
  const [measureResult, setMeasureResult] = usePersistentState("diyvspro_session_guide_measureresult", null); // { confidence, notes }
  const measureFileRef = useRef(null);

  const loadMeasurePhoto = (file) => {
    if (!file || !file.type.startsWith("image/")) { setMeasureError("Please choose a JPG or PNG photo."); return; }
    setMeasureError("");
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      // Downscale to keep the base64 payload well under the platform's ~4.5MB
      // request body limit — full-res phone photos routinely blow past it.
      const MAX_DIMENSION = 1600;
      const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      URL.revokeObjectURL(objectUrl);
      setMeasurePhoto({ data: dataUrl.split(",")[1], mediaType: "image/jpeg", previewUrl: dataUrl });
    };
    img.onerror = () => { setMeasureError("Couldn't read that photo — try a different file."); URL.revokeObjectURL(objectUrl); };
    img.src = objectUrl;
  };

  const estimateFromPhoto = async () => {
    if (!measurePhoto) return;
    setMeasureBusy(true); setMeasureError(""); setMeasureResult(null);
    try {
      const response = await fetch("/api/measure-room", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageData: measurePhoto.data, mediaType: measurePhoto.mediaType, referenceObject: refObject, deviceId }),
      });
      let parsed;
      try {
        parsed = await response.json();
      } catch {
        throw new Error(`Server error (${response.status}) — the photo may be too large. Try a smaller image.`);
      }
      onAccessChange?.();
      if (!response.ok) {
        if (onPaywall?.(response)) return;
        throw new Error(parsed.error || "Estimate failed");
      }
      setRoomDims({ length: parsed.widthM, width: parsed.heightM });
      setMeasureResult({ confidence: parsed.confidence, notes: parsed.notes });
    } catch (e) {
      setMeasureError(e.message || "Couldn't estimate from that photo — try a clearer shot with the reference object fully visible.");
    } finally {
      setMeasureBusy(false);
    }
  };

  // Keep the severity dropdown in sync the first time a photo analysis lands.
  useEffect(() => { if (analysis?.severity) setSeverity(analysis.severity); }, [analysis]);

  const generate = async () => {
    setBusy(true); setError(""); setGuide(null);
    try {
      const response = await fetch("/api/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          issue: analysis?.issue, rootCause: analysis?.rootCause,
          severity, trade: trade.name, regulated: trade.regulated || analysis?.regulated === true,
          roomLength: roomDims.length, roomWidth: roomDims.width,
          materials, postcode: labour.postcode, regionArea: region.area, deviceId,
        }),
      });
      let parsed;
      try {
        parsed = await response.json();
      } catch {
        throw new Error(`Server error (${response.status}) — the guide generation may have timed out. Try again.`);
      }
      onAccessChange?.();
      if (!response.ok) {
        if (onPaywall?.(response, parsed)) return;
        throw new Error(parsed.error || "Guide generation failed");
      }
      setGuide(parsed);
    } catch (e) {
      setError(e.message || "Couldn't generate the guide — try again in a moment.");
    } finally { setBusy(false); }
  };

  return (
    <ProGate isPro={isPro} onUpgrade={onUpgrade}
             title="Step-by-Step Guides"
             description="Generate a phased, beginner-friendly fix plan with UK building regs, safety warnings, and pro-finder links.">
      <Panel title="Job Details" icon={Ruler} subtitle="feeds the AI-generated fix plan">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Field label="Room length" suffix="m" step={0.1} value={roomDims.length}
                 onChange={(v) => setRoomDims({ ...roomDims, length: v })} />
          <Field label="Room width" suffix="m" step={0.1} value={roomDims.width}
                 onChange={(v) => setRoomDims({ ...roomDims, width: v })} />
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: T.faint }}>Damage severity</span>
            <select value={severity} onChange={(e) => setSeverity(e.target.value)}
                    className="w-full rounded border px-2 py-1.5 text-sm capitalize" style={{ borderColor: T.line, background: T.inputBg, color: T.ink }}>
              {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <div className="flex flex-col justify-end">
            <span className="block text-xs mb-1" style={{ color: T.faint }}>Room area</span>
            <div className="rounded border px-2 py-1.5 text-sm" style={{ borderColor: T.line, fontFamily: "'IBM Plex Mono', monospace" }}>
              {(num(roomDims.length) * num(roomDims.width)).toFixed(1)} m²
            </div>
          </div>
        </div>

        <button onClick={() => setShowMeasure((s) => !s)}
                className="mt-3 text-xs font-bold flex items-center gap-1" style={{ color: T.blue }}>
          <Camera size={13} /> {showMeasure ? "Hide photo estimate" : "No tape measure? Estimate from a photo"}
        </button>

        {showMeasure && (
          <div className="mt-3 rounded-lg border p-3" style={{ borderColor: T.line, background: T.paper }}>
            <p className="text-xs" style={{ color: T.faint }}>
              Place an A4 sheet or a card flat against the wall, photograph the wall so the object is fully visible,
              and we'll estimate the width/height from it. This is a rough estimate — not a substitute for a tape measure.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <select value={refObject} onChange={(e) => setRefObject(e.target.value)}
                      className="rounded border px-2 py-1.5 text-sm" style={{ borderColor: T.line, background: T.inputBg, color: T.ink }}>
                <option value="a4">Reference: A4 sheet of paper</option>
                <option value="card">Reference: credit/debit card</option>
              </select>
              <button onClick={() => measureFileRef.current?.click()}
                      className="rounded border px-3 py-1.5 text-xs font-bold" style={{ borderColor: T.line, color: T.ink }}>
                {measurePhoto ? "Change photo" : "Choose photo"}
              </button>
              <input ref={measureFileRef} type="file" accept="image/*" capture="environment" className="hidden"
                     onChange={(e) => loadMeasurePhoto(e.target.files[0])} />
            </div>
            {measurePhoto && <img src={measurePhoto.previewUrl} alt="Room reference" className="mt-2 max-h-40 rounded" />}
            <button onClick={estimateFromPhoto} disabled={!measurePhoto || measureBusy}
                    className="mt-2 w-full rounded py-2 text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-40"
                    style={{ background: T.blue, fontFamily: "'Archivo', sans-serif" }}>
              {measureBusy ? <Loader2 size={14} className="animate-spin" /> : <Ruler size={14} />}
              {measureBusy ? "ESTIMATING…" : "ESTIMATE DIMENSIONS"}
            </button>
            {measureError && <p className="mt-2 text-xs" style={{ color: T.danger }}>{measureError}</p>}
            {measureResult && (
              <div className="mt-2 flex items-start gap-1.5 text-xs rounded p-1.5"
                   style={{ background: measureResult.confidence === "high" ? T.diySoft : T.amberSoft,
                            color: measureResult.confidence === "high" ? T.diy : T.amber }}>
                <Info size={12} className="mt-0.5 shrink-0" />
                <span><b className="uppercase">{measureResult.confidence} confidence</b> — {measureResult.notes}</span>
              </div>
            )}
          </div>
        )}

        <p className="mt-3 text-xs" style={{ color: T.faint }}>
          Issue: <b>{analysis?.issue || "no photo analysed yet — plan will be generic"}</b> ·
          Trade: <b>{trade.name}</b> · Materials: <b>{materials.length}</b> rows · Area: <b>{region.area || "—"}</b>
        </p>
        <label className="mt-3 flex items-center gap-2 text-xs font-semibold cursor-pointer select-none" style={{ color: T.ink }}>
          <input type="checkbox" checked={beginnerMode} onChange={(e) => setBeginnerMode(e.target.checked)} />
          Beginner Mode — difficulty rating, confidence booster & common mistakes
        </label>
        <button
          onClick={generate} disabled={busy}
          className="mt-3 w-full rounded py-2.5 font-bold text-sm text-white flex items-center justify-center gap-2 disabled:opacity-40"
          style={{ background: T.blue, fontFamily: "'Archivo', sans-serif", letterSpacing: "0.06em" }}
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <ListChecks size={16} />}
          {busy ? "BUILDING FIX PLAN…" : "GENERATE STEP-BY-STEP GUIDE"}
        </button>
        {error && <p className="mt-2 text-xs" style={{ color: T.danger }}>{error}</p>}
      </Panel>

      {guide && (
        <>
          {guide.professionalRequired?.mustCallPro && (
            <div className="rounded-lg p-4 border-2 flex items-start gap-3"
                 style={{ borderColor: T.danger, background: T.dangerSoft }}>
              <ShieldAlert size={20} style={{ color: T.danger }} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-black uppercase text-sm" style={{ color: T.danger, fontFamily: "'Archivo', sans-serif", letterSpacing: "0.05em" }}>
                  Call a professional
                </p>
                <p className="text-sm mt-0.5" style={{ color: T.ink }}>{guide.professionalRequired.reason}</p>
              </div>
            </div>
          )}

          {beginnerMode && guide.difficulty && (
            <div className="rounded-lg border p-3 flex items-center gap-3" style={{ borderColor: T.line, background: T.panel }}>
              <div className="shrink-0 rounded-full flex items-center justify-center font-black text-xs"
                   style={{ width: 44, height: 44, background: T.diySoft, color: T.diy, fontFamily: "'Archivo', sans-serif" }}>
                {guide.difficulty.rating}/10
              </div>
              <div>
                <Eyebrow color={T.diy}>Difficulty</Eyebrow>
                <p className="text-sm mt-0.5" style={{ color: T.ink }}>{guide.difficulty.summary}</p>
              </div>
            </div>
          )}

          {beginnerMode && guide.confidenceBooster && (
            <div className="rounded-lg p-3 text-sm flex items-start gap-2" style={{ background: T.diySoft, color: T.diy }}>
              <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
              <span>{guide.confidenceBooster}</span>
            </div>
          )}

          <Panel title="Overview" icon={ListChecks} subtitle={guide.totalEstimatedTime}>
            <p className="text-sm" style={{ color: T.ink }}>{guide.overview}</p>
          </Panel>

          <Panel title="Phased Fix Plan" icon={Clock}>
            <ol className="space-y-4">
              {(guide.phases || []).map((phase, i) => (
                <li key={i} className="border-l-2 pl-4" style={{ borderColor: T.blue }}>
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-bold text-sm" style={{ color: T.ink, fontFamily: "'Archivo', sans-serif" }}>
                      {i + 1}. {phase.name}
                    </span>
                    {phase.duration && (
                      <span className="text-xs flex items-center gap-1" style={{ color: T.faint }}>
                        <Clock size={12} /> {phase.duration}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 space-y-2">
                    {(phase.steps || []).map((s, j) => {
                      const stepText = typeof s === "string" ? s : s.text;
                      const imageQuery = typeof s === "object" ? s.techniqueImageQuery : null;
                      return (
                        <div key={j} className="flex items-start gap-3">
                          <span className="shrink-0 mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold"
                                style={{ background: T.inputBg, color: T.faint }}>{j + 1}</span>
                          <p className="text-sm flex-1" style={{ color: T.ink }}>{stepText}</p>
                          {imageQuery && (
                            <div className="shrink-0 w-16 h-16 rounded-lg overflow-hidden border" style={{ borderColor: T.line }}>
                              <ProductImage query={imageQuery} height="h-16" fallbackColor={T.blue} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {(phase.safetyWarnings || []).length > 0 && (
                    <div className="mt-2 space-y-1">
                      {phase.safetyWarnings.map((w, j) => (
                        <div key={j} className="flex items-start gap-1.5 text-xs font-semibold rounded p-1.5"
                             style={{ background: T.dangerSoft, color: T.danger }}>
                          <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {w}
                        </div>
                      ))}
                    </div>
                  )}
                  {beginnerMode && (phase.commonMistakes || []).length > 0 && (
                    <div className="mt-2 space-y-1">
                      {phase.commonMistakes.map((m, j) => (
                        <div key={j} className="flex items-start gap-1.5 text-xs rounded p-1.5"
                             style={{ background: T.amberSoft, color: T.amber }}>
                          <Info size={12} className="mt-0.5 shrink-0" /> {m}
                        </div>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </Panel>

          <div className="grid md:grid-cols-2 gap-4">
            <Panel title="UK Building Regulations" icon={ShieldAlert} accent={T.amber}>
              {(guide.buildingRegs || []).length === 0 ? (
                <p className="text-sm" style={{ color: T.faint }}>No specific regulations flagged for this job.</p>
              ) : (
                <div className="space-y-2">
                  {guide.buildingRegs.map((r, i) => (
                    <div key={i} className="text-sm">
                      <p className="font-semibold" style={{ color: T.ink }}>{r.reference}</p>
                      <p className="text-xs mt-0.5" style={{ color: T.faint }}>{r.why}</p>
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <Panel title="PPE Required" icon={AlertTriangle} accent={T.pro}>
              <div className="flex flex-wrap gap-1.5">
                {(guide.ppeRequired || []).map((p, i) => (
                  <span key={i} className="text-xs font-semibold rounded-full px-2.5 py-1"
                        style={{ background: T.proSoft, color: T.pro }}>
                    {p}
                  </span>
                ))}
                {(guide.ppeRequired || []).length === 0 && (
                  <p className="text-sm" style={{ color: T.faint }}>None specified.</p>
                )}
              </div>
            </Panel>
          </div>

          <Panel title="Find a Certified Professional" icon={PhoneCall} accent={T.pro}
                 subtitle={labour.postcode ? `search by postcode ${labour.postcode.toUpperCase()}` : "enter a postcode in the Labour tab"}>
            <p className="text-xs mb-3" style={{ color: T.faint }}>
              We don't invent tradesperson names or phone numbers — here are the official UK registers/directories
              for <b>{trade.name}</b>. Search each one using your postcode.
            </p>
            <div className="space-y-2">
              {(guide.findAProfessional || []).map((d, i) => (
                <a key={i} href={d.url} target="_blank" rel="noopener noreferrer"
                   className="flex items-start gap-2 rounded border p-2.5 text-sm hover:bg-white/5 transition-colors"
                   style={{ borderColor: T.line }}>
                  <ExternalLink size={14} className="mt-0.5 shrink-0" style={{ color: T.blue }} />
                  <span>
                    <span className="font-semibold" style={{ color: T.ink }}>{d.body}</span>
                    <span className="block text-xs mt-0.5" style={{ color: T.faint }}>{d.notes}</span>
                  </span>
                </a>
              ))}
            </div>
          </Panel>
        </>
      )}
    </ProGate>
  );
}

/* ================ MODULE F — MATERIALS & TOOLS GUIDE ======================= */

// Real product photo via our Pexels proxy, with a session-lifetime cache so
// switching tabs (which remounts the cards) doesn't re-fetch the same query.
// Falls back to the existing icon-tile look if there's no key / no result yet.
const imageCache = new Map();

function ProductImage({ query, fallbackIcon: FallbackIcon, fallbackColor = T.faint, height = "h-44" }) {
  const [state, setState] = useState(() => (imageCache.has(query) ? imageCache.get(query) : null));

  useEffect(() => {
    if (!query || imageCache.has(query)) { setState(imageCache.get(query) ?? null); return; }
    let cancelled = false;
    fetch(`/api/image-search?q=${encodeURIComponent(query)}`)
      .then((r) => r.json())
      .then((data) => { imageCache.set(query, data); if (!cancelled) setState(data); })
      .catch(() => { const fallback = { url: null }; imageCache.set(query, fallback); if (!cancelled) setState(fallback); });
    return () => { cancelled = true; };
  }, [query]);

  if (state?.url) {
    return (
      <div className={`relative ${height} overflow-hidden`} style={{ background: T.inputBg }}>
        <img src={state.url} alt={query} className="w-full h-full object-cover" />
        {state.photographer && (
          <span className="absolute bottom-1 right-1 text-[9px] px-1.5 py-0.5 rounded"
                style={{ background: "rgba(22,33,46,0.6)", color: "white" }}>
            📷 {state.photographer} / Pexels
          </span>
        )}
      </div>
    );
  }
  return (
    <div className={`${height} flex items-center justify-center`} style={{ background: fallbackColor + "1A" }}>
      {state === null
        ? <Loader2 size={22} className="animate-spin" style={{ color: fallbackColor }} />
        : (FallbackIcon ? <FallbackIcon size={30} style={{ color: fallbackColor }} /> : <Package size={30} style={{ color: fallbackColor }} />)}
    </div>
  );
}

// Material card: real photo + trade/retail price & supplier + AI quality note + when-to-use-which.
function MaterialCard({ material, tier, note }) {
  const { icon: Icon, color } = materialIcon(material.name);
  const delta = num(material.high) - num(material.budget);
  return (
    <div className="rounded-lg border overflow-hidden flex flex-col" style={{ borderColor: T.line, background: T.panel }}>
      <ProductImage query={`${material.name} building material`} fallbackIcon={Icon} fallbackColor={color} />
      <div className="p-3 flex flex-col grow">
        <p className="font-semibold text-sm" style={{ color: T.ink }}>{material.name}</p>
        <p className="text-xs" style={{ color: T.faint }}>{material.qty} × {material.unit}</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div className="rounded p-2 border" style={{ borderColor: tier === "budget" ? T.blue : T.line, background: tier === "budget" ? "rgba(96,165,250,0.12)" : T.inputBg }}>
            <span className="text-[10px] uppercase font-bold" style={{ color: T.faint }}>Trade</span>
            <b className="block text-sm" style={{ color: T.ink, fontFamily: "'IBM Plex Mono', monospace" }}>{money(material.budget)}</b>
            <span className="text-[10px]" style={{ color: T.faint }}>@ {note?.budgetSupplier || "trade counter"}</span>
          </div>
          <div className="rounded p-2 border" style={{ borderColor: tier === "high" ? T.blue : T.line, background: tier === "high" ? "rgba(96,165,250,0.12)" : T.inputBg }}>
            <span className="text-[10px] uppercase font-bold" style={{ color: T.faint }}>Retail</span>
            <b className="block text-sm" style={{ color: T.ink, fontFamily: "'IBM Plex Mono', monospace" }}>{money(material.high)}</b>
            <span className="text-[10px]" style={{ color: T.faint }}>@ {note?.highSupplier || "DIY retailer"}</span>
          </div>
        </div>
        {delta > 0 && (
          <p className="mt-1 text-[11px]" style={{ color: T.faint }}>+{money(delta)} retail markup</p>
        )}
        <p className="mt-2 text-xs leading-snug" style={{ color: T.ink }}>
          {note?.qualityNote || "Generate the guide below for a like-for-like quality comparison."}
        </p>
        {note?.whenToUse && (
          <div className="mt-2 flex items-start gap-1.5 text-xs rounded p-1.5" style={{ background: T.diySoft, color: T.diy }}>
            <ListChecks size={12} className="mt-0.5 shrink-0" /> {note.whenToUse}
          </div>
        )}
      </div>
    </div>
  );
}

// Tool card: real photo + budget/pro buy price & supplier + hire price + buy-vs-rent verdict.
function ToolCard({ tool }) {
  const Icon = toolIcon(tool.name);
  const buy = tool.recommendation !== "rent";
  return (
    <div className="rounded-lg border overflow-hidden flex flex-col" style={{ borderColor: T.line, background: T.panel }}>
      <ProductImage query={`${tool.name} tool`} fallbackIcon={Icon} fallbackColor={T.diy} />
      <div className="p-3 flex flex-col grow">
        <div className="flex items-start justify-between gap-2">
          <p className="font-semibold text-sm" style={{ color: T.ink }}>{tool.name}</p>
          <span className="text-[10px] font-bold uppercase rounded-full px-2 py-0.5 shrink-0"
                style={{ background: buy ? T.diySoft : T.proSoft, color: buy ? T.diy : T.pro }}>
            {buy ? "Buy" : "Rent"}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div className="rounded p-2 border" style={{ borderColor: T.line, background: T.paper }}>
            <span className="text-[10px] uppercase font-bold" style={{ color: T.faint }}>Budget</span>
            <b className="block text-sm" style={{ color: T.ink, fontFamily: "'IBM Plex Mono', monospace" }}>{money(tool.budgetPrice)}</b>
            <span className="text-[10px]" style={{ color: T.faint }}>@ {tool.budgetSupplier || "B&Q"}</span>
          </div>
          <div className="rounded p-2 border" style={{ borderColor: T.line, background: T.paper }}>
            <span className="text-[10px] uppercase font-bold" style={{ color: T.faint }}>Pro-grade</span>
            <b className="block text-sm" style={{ color: T.ink, fontFamily: "'IBM Plex Mono', monospace" }}>{money(tool.proPrice)}</b>
            <span className="text-[10px]" style={{ color: T.faint }}>@ {tool.proSupplier || "trade merchant"}</span>
          </div>
        </div>
        {tool.rentPerDay ? (
          <p className="mt-1 text-xs" style={{ color: T.faint }}>
            Hire: <b style={{ color: T.ink }}>{money(tool.rentPerDay)}/day</b>
          </p>
        ) : null}
        <p className="mt-2 text-xs leading-snug" style={{ color: T.ink }}>{tool.whyItMatters}</p>
        {tool.rentReason && <p className="mt-1 text-xs" style={{ color: T.faint }}>{tool.rentReason}</p>}
      </div>
    </div>
  );
}

function MaterialsToolsGuide({ materials, tier, analysis, trade, deviceId, onPaywall, onAccessChange, isPro, onUpgrade }) {
  const [tools, setTools] = usePersistentState("diyvspro_session_shopping_tools", []);
  const [notes, setNotes] = usePersistentState("diyvspro_session_shopping_notes", {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [generated, setGenerated] = usePersistentState("diyvspro_session_shopping_generated", false);

  const generate = async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/shopping-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          issue: analysis?.issue, trade: trade.name,
          materials: materials.map((m) => ({ name: m.name, qty: m.qty, unit: m.unit, budget: m.budget, high: m.high })),
          deviceId,
        }),
      });
      let parsed;
      try {
        parsed = await response.json();
      } catch {
        throw new Error(`Server error (${response.status}) — the guide generation may have timed out. Try again.`);
      }
      onAccessChange?.();
      if (!response.ok) {
        if (onPaywall?.(response, parsed)) return;
        throw new Error(parsed.error || "Guide generation failed");
      }
      const noteMap = {};
      (parsed.materialNotes || []).forEach((n) => { noteMap[n.name] = n; });
      setNotes(noteMap);
      if (parsed.tools?.length) setTools(parsed.tools);
      setGenerated(true);
    } catch (e) {
      setError(e.message || "Couldn't generate the guide — try again in a moment.");
    } finally { setBusy(false); }
  };

  return (
    <ProGate isPro={isPro} onUpgrade={onUpgrade}
             title="Materials & Tools Guide"
             description="A visual shopping list with quality notes, supplier names, and buy-vs-rent guidance for every material and tool.">
      <Panel title="Materials & Tools Guide" icon={ShoppingCart}
             subtitle="visual shopping list — what to buy, what to rent, and why">
        <p className="text-sm" style={{ color: T.ink }}>
          Every material and tool for this job in one visual list, with a plain-English note on when the
          cheaper option is fine and when the extra spend is worth it.
        </p>
        <button
          onClick={generate} disabled={busy}
          className="mt-3 rounded py-2.5 px-4 font-bold text-sm text-white flex items-center justify-center gap-2 disabled:opacity-40"
          style={{ background: T.blue, fontFamily: "'Archivo', sans-serif", letterSpacing: "0.06em" }}
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <ShoppingCart size={16} />}
          {busy ? "BUILDING GUIDE…" : generated ? "REGENERATE GUIDE" : "GENERATE QUALITY & TOOLS GUIDE"}
        </button>
        {error && <p className="mt-2 text-xs" style={{ color: T.danger }}>{error}</p>}
      </Panel>

      <div>
        <Eyebrow>Materials</Eyebrow>
        {materials.length === 0 ? (
          <p className="mt-2 text-sm" style={{ color: T.faint }}>Add materials in the Materials & Travel tab first.</p>
        ) : (
          <div className="mt-2 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {materials.map((m) => <MaterialCard key={m.id} material={m} tier={tier} note={notes[m.name]} />)}
          </div>
        )}
      </div>

      <div>
        <Eyebrow>Tools you'll need</Eyebrow>
        <div className="mt-2 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {tools.map((t, i) => <ToolCard key={i} tool={t} />)}
        </div>
      </div>
    </ProGate>
  );
}

/* ================ MODULE G — DESIGN STUDIO (ROOM & LANDSCAPE) ============== */

const DESIGN_SCOPES = [
  { id: "room",      label: "Room",      icon: Home },
  { id: "landscape", label: "Landscape", icon: MapPin },
];

const DESIGN_STYLES = [
  { id: "modern",      label: "Modern minimalist" },
  { id: "futuristic",  label: "Futuristic" },
  { id: "classic",     label: "Classic British" },
  { id: "oriental",    label: "Oriental-influenced" },
];

function SpecRow({ label, children }) {
  return (
    <div className="py-2 border-b last:border-b-0" style={{ borderColor: T.line }}>
      <span className="block text-[10px] uppercase font-bold mb-0.5" style={{ color: T.faint }}>{label}</span>
      <div className="text-sm" style={{ color: T.ink }}>{children}</div>
    </div>
  );
}

function DesignStudio({ deviceId, onPaywall, onAccessChange, isPro, onUpgrade }) {
  const [scope, setScope] = usePersistentState("diyvspro_session_design_scope", "room");
  const [style, setStyle] = usePersistentState("diyvspro_session_design_style", "modern");
  const [notes, setNotes] = usePersistentState("diyvspro_session_design_notes", "");
  const [photo, setPhoto] = usePersistentState("diyvspro_session_design_photo", null); // { data, mediaType, previewUrl }
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [spec, setSpec] = usePersistentState("diyvspro_session_design_spec", null);
  const [image, setImage] = usePersistentState("diyvspro_session_design_image", null);

  const loadPhoto = (file) => {
    if (!file || !file.type.startsWith("image/")) { setError("Please drop a JPG or PNG photo."); return; }
    setError("");
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      // Downscale to keep the base64 payload well under the platform's ~4.5MB
      // request body limit — full-res outdoor/garden photos routinely blow past
      // it (more detail than a cropped indoor shot) even though room photos don't.
      const MAX_DIMENSION = 1600;
      const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      URL.revokeObjectURL(objectUrl);
      setPhoto({ data: dataUrl.split(",")[1], mediaType: "image/jpeg", previewUrl: dataUrl });
    };
    img.onerror = () => { setError("Couldn't read that photo — try a different file."); URL.revokeObjectURL(objectUrl); };
    img.src = objectUrl;
  };

  const generate = async () => {
    if (!photo) { setError("Upload a photo of the room or garden first."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/design-engine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, imageData: photo.data, mediaType: photo.mediaType, style, notes, deviceId }),
      });
      let parsed;
      try {
        parsed = await response.json();
      } catch {
        throw new Error(`Server error (${response.status}) — the photo may be too large. Try a smaller image.`);
      }
      onAccessChange?.();
      if (!response.ok) {
        if (onPaywall?.(response, parsed)) return;
        throw new Error(parsed.error || "Design generation failed");
      }
      setSpec(parsed.spec);
      setImage(parsed.image);
    } catch (e) {
      setError(e.message || "Couldn't generate the design — try again in a moment.");
    } finally { setBusy(false); }
  };

  return (
    <ProGate isPro={isPro} onUpgrade={onUpgrade}
             title="AI Design Studio"
             description="Upload a photo of your room or garden and get an AI redesign concept — a generated &ldquo;what it could look like&rdquo; render plus an early-concept spec. Bundled into PRO.">
      <Panel title="Design Studio" icon={Building2}
             subtitle="your room/garden photo -> AI redesign concept + generated render">
        <p className="text-sm" style={{ color: T.ink }}>
          Upload a photo of the actual room or garden you want to reimagine, pick a scope and style, and the
          engine will produce a redesign concept spec alongside an edited "what it could look like" render of
          your own space.
        </p>

        <div className="mt-4 flex gap-2">
          {DESIGN_SCOPES.map((s) => {
            const Icon = s.icon;
            const active = scope === s.id;
            return (
              <button key={s.id} onClick={() => setScope(s.id)}
                      className="flex-1 rounded-lg border py-2.5 text-sm font-bold flex items-center justify-center gap-2"
                      style={{ borderColor: active ? T.blue : T.line, background: active ? "rgba(96,165,250,0.12)" : T.inputBg, color: active ? T.blue : T.faint }}>
                <Icon size={15} /> {s.label}
              </button>
            );
          })}
        </div>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); loadPhoto(e.dataTransfer.files[0]); }}
          onClick={() => fileRef.current?.click()}
          role="button" tabIndex={0}
          onKeyDown={(e) => e.key === "Enter" && fileRef.current?.click()}
          className="mt-3 rounded-lg border-2 border-dashed flex flex-col items-center justify-center text-center cursor-pointer p-6 transition-colors"
          style={{ minHeight: "10rem", borderColor: dragOver ? T.blue : T.line, background: dragOver ? "rgba(96,165,250,0.10)" : "transparent" }}
        >
          {photo ? (
            <img src={photo.previewUrl} alt={`Uploaded ${scope}`} className="max-h-56 rounded shadow" />
          ) : (
            <>
              <Upload size={26} style={{ color: T.blue }} />
              <p className="mt-2 text-sm font-medium" style={{ color: T.ink }}>
                Drag & drop a photo of your {scope === "room" ? "room" : "garden"}
              </p>
              <p className="text-xs mt-1" style={{ color: T.faint }}>or click to browse — JPG / PNG</p>
            </>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="hidden"
                 onChange={(e) => loadPhoto(e.target.files[0])} />
        </div>

        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: T.faint }}>Style direction</span>
            <select value={style} onChange={(e) => setStyle(e.target.value)}
                    className="w-full rounded border px-2 py-1.5 text-sm" style={{ borderColor: T.line, background: T.inputBg, color: T.ink }}>
              {DESIGN_STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: T.faint }}>Anything specific? (optional)</span>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={1}
                      placeholder={scope === "room" ? "e.g. open up to the kitchen, add storage…" : "e.g. add a deck, low-maintenance planting…"}
                      className="w-full rounded border px-2 py-1.5 text-sm outline-none resize-none"
                      style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} />
          </label>
        </div>

        <button
          onClick={generate} disabled={busy}
          className="mt-3 rounded py-2.5 px-4 font-bold text-sm text-white flex items-center justify-center gap-2 disabled:opacity-40"
          style={{ background: T.blue, fontFamily: "'Archivo', sans-serif", letterSpacing: "0.06em" }}
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
          {busy ? "DESIGNING…" : spec ? "REGENERATE DESIGN" : "GENERATE DESIGN CONCEPT"}
        </button>
        {error && <p className="mt-2 text-xs" style={{ color: T.danger }}>{error}</p>}
      </Panel>

      {(spec || image) && (
        <div className="grid md:grid-cols-2 gap-4">
          <Panel title="Concept Render" icon={Home} subtitle="AI-edited version of your own photo">
            {image ? (
              <img src={image} alt="Redesign concept" className="w-full rounded-lg" style={{ border: `1px solid ${T.line}` }} />
            ) : (
              <div className="h-64 flex items-center justify-center rounded-lg" style={{ background: T.inputBg }}>
                <Loader2 size={24} className="animate-spin" style={{ color: T.faint }} />
              </div>
            )}
          </Panel>

          <Panel title="Redesign Spec" icon={ClipboardList} subtitle="early-concept level brief">
            {spec ? (
              <div>
                <p className="text-sm mb-2" style={{ color: T.ink }}>{spec.overview}</p>
                {spec.keyChanges?.length > 0 && (
                  <SpecRow label="Key changes">
                    <ul className="list-disc list-inside text-xs space-y-0.5">
                      {spec.keyChanges.map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                  </SpecRow>
                )}
                <SpecRow label="Materials">
                  <p className="text-xs"><b>Primary:</b> {spec.materials?.primary}</p>
                  <p className="text-xs mt-1"><b>Secondary:</b> {spec.materials?.secondary}</p>
                  <p className="text-xs mt-1"><b>Features:</b> {spec.materials?.features}</p>
                </SpecRow>
                {spec.structuralNotes?.length > 0 && (
                  <SpecRow label="Structural notes">
                    <ul className="list-disc list-inside text-xs space-y-0.5">
                      {spec.structuralNotes.map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                  </SpecRow>
                )}
                {spec.regulatoryNotes?.length > 0 && (
                  <SpecRow label="UK regulatory notes">
                    <ul className="list-disc list-inside text-xs space-y-0.5">
                      {spec.regulatoryNotes.map((r, i) => <li key={i}>{r.reference}{r.why ? ` — ${r.why}` : ""}</li>)}
                    </ul>
                  </SpecRow>
                )}
                {spec.estimatedCostGBP && (
                  <SpecRow label="Estimated UK cost">
                    <b style={{ color: T.blue, fontFamily: "'IBM Plex Mono', monospace" }}>
                      {money(spec.estimatedCostGBP.low)} – {money(spec.estimatedCostGBP.high)}
                    </b>
                    <p className="text-xs mt-1" style={{ color: T.faint }}>{spec.estimatedCostGBP.basis}</p>
                  </SpecRow>
                )}
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center rounded-lg" style={{ background: T.inputBg }}>
                <Loader2 size={24} className="animate-spin" style={{ color: T.faint }} />
              </div>
            )}
          </Panel>
        </div>
      )}
    </ProGate>
  );
}

/* ===================== MODULE H — CLIENT INVOICING ========================= */

// Separate from the app-wide `money()` (which rounds to whole pounds for
// on-screen estimates) — an actual invoice needs proper pence precision.
const gbp = (n) =>
  "£" + (isFinite(n) ? n : 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// UK standard VAT rate. Anything else charged on an invoice is flagged so a
// typo (e.g. 10 instead of 20) never reaches a client.
const UK_STANDARD_VAT = 20;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ISO yyyy-mm-dd -> UK dd/mm/yyyy for the printed invoice.
const ukDate = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso || "-";
};
// jsPDF's built-in Helvetica drops some glyphs (e.g. "m²" prints as "m ").
const pdfSafe = (t) => String(t ?? "").replace(/²/g, "2").replace(/³/g, "3");
const todayIso = () => new Date().toISOString().slice(0, 10);

const BUSINESS_DEFAULTS = {
  name: "", legalName: "", email: "", phone: "", address: "",
  vatNumber: "", companyNumber: "",
  accountName: "", sortCode: "", accountNumber: "",
};

// Everything that would make the invoice wrong or unpayable. "error" blocks
// export; "warn" is shown but doesn't stop you.
function invoiceIssues({ business, client, meta, items, tax }) {
  const out = [];
  const err = (msg) => out.push({ level: "error", msg });
  const warn = (msg) => out.push({ level: "warn", msg });

  if (!business.name.trim()) err("Add your business name.");
  if (!client.name.trim()) err("Add who the invoice is for.");
  if (business.email && !EMAIL_RE.test(business.email.trim())) err(`Your email "${business.email}" isn't a valid address.`);
  if (client.email && !EMAIL_RE.test(client.email.trim())) err(`Client email "${client.email}" isn't a valid address.`);
  if (!items.some((it) => num(it.qty) * num(it.rate) > 0)) err("Add at least one line item with a price.");

  const rate = num(meta.taxRate);
  if (rate > 0 && !business.vatNumber.trim())
    err("You're charging VAT but haven't entered a VAT number. Only VAT-registered businesses can charge VAT — set VAT to 0 or add your number.");
  if (rate > 0 && rate !== UK_STANDARD_VAT)
    warn(`VAT is set to ${rate}%. The UK standard rate is ${UK_STANDARD_VAT}% — double-check this is right.`);
  if (business.vatNumber.trim() && rate === 0 && tax === 0)
    warn("You've entered a VAT number but aren't charging VAT.");

  if (meta.invoiceDate && meta.invoiceDate > todayIso()) warn(`Invoice date ${ukDate(meta.invoiceDate)} is in the future.`);
  if (meta.dueDate && meta.invoiceDate && meta.dueDate < meta.invoiceDate) err("Due date is before the invoice date.");
  if (!meta.dueDate) warn("No due date set.");
  if (!meta.invoiceNumber.trim()) warn("No invoice number set.");

  const hasBank = business.sortCode.trim() && business.accountNumber.trim();
  if (!hasBank) warn("No bank details — the client won't know how to pay you.");
  if (business.sortCode && !/^\d{2}-?\d{2}-?\d{2}$/.test(business.sortCode.replace(/\s/g, "")))
    warn("Sort code should be 6 digits (00-00-00).");
  if (business.accountNumber && !/^\d{8}$/.test(business.accountNumber.replace(/\s/g, "")))
    warn("UK account numbers are 8 digits.");

  return out;
}

function TextInput({ value, onChange, placeholder, rows, type = "text", invalid }) {
  const cls = "w-full rounded border px-2 py-1.5 text-sm outline-none";
  const style = { borderColor: invalid ? T.danger : T.line, background: T.inputBg, color: T.ink };
  return rows ? (
    <textarea value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
              rows={rows} className={cls} style={style} />
  ) : (
    <input type={type} value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
           className={cls} style={style} />
  );
}

function InvoiceLineRow({ item, onEdit, onRemove }) {
  const line = num(item.qty) * num(item.rate);
  return (
    <tr className="border-t" style={{ borderColor: T.line }}>
      <td className="py-1 pr-2">
        <input value={item.description} onChange={(e) => onEdit(item.id, "description", e.target.value)}
               placeholder="Description"
               className="w-full bg-transparent outline-none" style={{ minWidth: "12rem", color: T.ink }} />
      </td>
      <td><NumberCell value={item.qty} onCommit={(v) => onEdit(item.id, "qty", v)}
                 className="w-16 rounded border px-1 py-0.5" style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} /></td>
      <td><NumberCell value={item.rate} onCommit={(v) => onEdit(item.id, "rate", v)}
                 className="w-24 rounded border px-1 py-0.5" style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} /></td>
      <td className="text-right font-semibold" style={{ color: T.ink }}>{gbp(line)}</td>
      <td className="text-right">
        <button onClick={() => onRemove(item.id)} aria-label={`Remove ${item.description || "line item"}`}>
          <Trash2 size={14} style={{ color: T.faint }} />
        </button>
      </td>
    </tr>
  );
}

// Gated to CONTRACTOR (not just PRO) — this turns the job you've already
// costed out into a bill you send to the client, which is a contractor-facing
// action rather than a homeowner-facing DIY-vs-PRO decision.
function InvoiceBuilder({ isContractor, onUpgrade, materials, tier, labour, trade, region, pro }) {
  const [storedBusiness, setBusiness] = usePersistentState("diyvspro_session_invoice_business", BUSINESS_DEFAULTS);
  // Older saved sessions only had name/email/address — fill the new fields.
  const business = { ...BUSINESS_DEFAULTS, ...storedBusiness };
  const setBiz = (key) => (v) => setBusiness({ ...business, [key]: v });
  const [client, setClient] = usePersistentState("diyvspro_session_invoice_client", { name: "", email: "", address: "" });
  const [meta, setMeta] = usePersistentState("diyvspro_session_invoice_meta", {
    invoiceNumber: "", invoiceDate: "", dueDate: "", workDate: "", taxRate: 0, discountRate: 0, notes: "",
  });
  const [items, setItems] = usePersistentState("diyvspro_session_invoice_items", [
    { id: 1, description: "", qty: 1, rate: 0 },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Client templates — saved "Bill to" details plus that client's usual VAT,
  // discount and payment-terms notes, so repeat clients are one click away.
  // Deliberately NOT under the diyvspro_session_ prefix: "Clear session" wipes
  // the current job, but a contractor's client list should survive that.
  const [templates, setTemplates] = usePersistentState("diyvspro_invoice_templates", []);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");

  const saveTemplate = () => {
    const name = window.prompt("Template name (e.g. the client's name):", client.name || "");
    if (!name || !name.trim()) return;
    const trimmed = name.trim();
    const existing = templates.find((t) => t.name.toLowerCase() === trimmed.toLowerCase());
    if (existing && !window.confirm(`Overwrite the existing "${existing.name}" template?`)) return;
    const tpl = {
      id: existing ? existing.id : String(Date.now()),
      name: trimmed,
      client: { ...client },
      taxRate: meta.taxRate,
      discountRate: meta.discountRate,
      notes: meta.notes,
    };
    setTemplates(existing ? templates.map((t) => (t.id === existing.id ? tpl : t)) : [...templates, tpl]);
    setSelectedTemplateId(tpl.id);
  };

  const loadTemplate = (id) => {
    setSelectedTemplateId(id);
    const tpl = templates.find((t) => t.id === id);
    if (!tpl) return;
    setClient({ name: "", email: "", address: "", ...tpl.client });
    setMeta((m) => ({ ...m, taxRate: tpl.taxRate ?? m.taxRate, discountRate: tpl.discountRate ?? m.discountRate, notes: tpl.notes ?? m.notes }));
  };

  const deleteTemplate = () => {
    const tpl = templates.find((t) => t.id === selectedTemplateId);
    if (!tpl || !window.confirm(`Delete the "${tpl.name}" template?`)) return;
    setTemplates(templates.filter((t) => t.id !== tpl.id));
    setSelectedTemplateId("");
  };

  // Default the invoice date to today on first mount — deferred to an effect
  // (not the initializer) for the same server/client hydration reason every
  // other usePersistentState field defers its "now"-dependent defaults.
  useEffect(() => {
    setMeta((m) => {
      if (m.invoiceDate && m.dueDate) return m;
      const invoiceDate = m.invoiceDate || todayIso();
      // Default terms: 14 days from the invoice date.
      const due = new Date(invoiceDate); due.setDate(due.getDate() + 14);
      return { ...m, invoiceDate, dueDate: m.dueDate || due.toISOString().slice(0, 10) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const editItem = (id, key, val) =>
    setItems(items.map((it) => (it.id === id ? { ...it, [key]: key === "description" ? val : num(val) } : it)));
  const addItem = () => setItems([...items, { id: Date.now(), description: "", qty: 1, rate: 0 }]);
  const removeItem = (id) => setItems(items.length > 1 ? items.filter((it) => it.id !== id) : items);

  // One-click bridge from Modules B/C (materials + labour) into invoice line
  // items — the whole point of putting invoicing here instead of a standalone
  // tool. Materials carry the same markup the Decision Matrix already applies
  // to the PRO route, so the invoice total matches what Module D quoted.
  const prefillFromEstimate = () => {
    const hasContent = items.some((it) => it.description || num(it.qty) !== 1 || num(it.rate) !== 0);
    if (hasContent && !window.confirm("Replace the current line items with the latest labour + materials estimate?")) return;

    const next = [];
    if (num(pro.labour) > 0) {
      next.push({
        id: Date.now(),
        description: `${trade.name} labour — ${num(labour.days)} day(s)${region.area ? ` (${region.area})` : ""}`,
        qty: 1,
        rate: Math.round(num(pro.labour) * 100) / 100,
      });
    }
    materials.forEach((m, i) => {
      if (num(m.qty) <= 0) return;
      const unitRate = (tier === "budget" ? num(m.budget) : num(m.high)) * (1 + num(labour.markup) / 100);
      next.push({ id: Date.now() + i + 1, description: m.name, qty: num(m.qty), rate: Math.round(unitRate * 100) / 100 });
    });
    setItems(next.length ? next : [{ id: Date.now(), description: "", qty: 1, rate: 0 }]);
  };

  const subtotal = items.reduce((s, it) => s + num(it.qty) * num(it.rate), 0);
  const discount = subtotal * (num(meta.discountRate) / 100);
  const taxable = subtotal - discount;
  const tax = taxable * (num(meta.taxRate) / 100);
  const total = taxable + tax;
  const issues = invoiceIssues({ business, client, meta, items, tax });
  const blocking = issues.filter((i) => i.level === "error");
  const vatLabel = `VAT @ ${num(meta.taxRate)}%`;

  const exportPdf = async () => {
    if (blocking.length) { setError("Fix the issues above before exporting."); return; }
    setBusy(true); setError("");
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const marginX = 48;
      const right = 545;
      const pageBottom = 780;
      let y = 56;
      const ensureSpace = (needed) => { if (y + needed > pageBottom) { doc.addPage(); y = 56; } };

      // Header
      doc.setFont("helvetica", "bold");
      doc.setFontSize(22);
      doc.text("INVOICE", marginX, y);
      doc.setFontSize(11);
      doc.setFont("helvetica", "normal");
      const metaLines = [
        meta.invoiceNumber && `Invoice no: ${meta.invoiceNumber}`,
        `Date: ${ukDate(meta.invoiceDate)}`,
        meta.dueDate && `Due: ${ukDate(meta.dueDate)}`,
        meta.workDate && `Work carried out: ${meta.workDate}`,
      ].filter(Boolean);
      let metaY = y;
      metaLines.forEach((l) => { doc.text(pdfSafe(l), right, metaY, { align: "right" }); metaY += 14; });

      // Parties
      y = Math.max(110, metaY + 16);
      doc.setFont("helvetica", "bold");
      doc.text("From", marginX, y);
      doc.text("Bill To", 320, y);
      doc.setFont("helvetica", "normal");
      const partiesY = y + 16;
      const writeWrapped = (lines, x, startY, maxWidth) => {
        let yy = startY;
        lines.filter(Boolean).forEach((line) => {
          const split = doc.splitTextToSize(pdfSafe(line), maxWidth);
          doc.text(split, x, yy);
          yy += split.length * 14;
        });
        return yy;
      };
      const fromEndY = writeWrapped([
        business.name,
        business.legalName && `${business.legalName} t/a ${business.name}`,
        business.address,
        business.phone,
        business.email,
        business.vatNumber && `VAT reg no: ${business.vatNumber}`,
        business.companyNumber && `Company no: ${business.companyNumber}`,
      ], marginX, partiesY, 240);
      const toEndY = writeWrapped([client.name, client.address, client.email], 320, partiesY, 225);

      // Line items
      y = Math.max(fromEndY, toEndY) + 20;
      doc.setDrawColor(220);
      doc.line(marginX, y, right, y);
      y += 16;
      const tableHeader = () => {
        doc.setFont("helvetica", "bold");
        doc.text("Description", marginX, y);
        doc.text("Qty", 360, y, { align: "right" });
        doc.text("Rate", 450, y, { align: "right" });
        doc.text("Amount", right, y, { align: "right" });
        y += 8;
        doc.line(marginX, y, right, y);
        y += 16;
        doc.setFont("helvetica", "normal");
      };
      tableHeader();

      items.filter((it) => it.description || num(it.qty) * num(it.rate) !== 0).forEach((it) => {
        // Wrap long descriptions instead of letting them run into the Qty column.
        const desc = doc.splitTextToSize(pdfSafe(it.description || "-"), 280);
        const rowH = desc.length * 14 + 4;
        if (y + rowH > pageBottom) { doc.addPage(); y = 56; tableHeader(); }
        doc.text(desc, marginX, y);
        doc.text(String(num(it.qty)), 360, y, { align: "right" });
        doc.text(gbp(num(it.rate)), 450, y, { align: "right" });
        doc.text(gbp(num(it.qty) * num(it.rate)), right, y, { align: "right" });
        y += rowH;
      });

      // Totals — zero discount / zero VAT rows are left off entirely.
      ensureSpace(90);
      y += 10;
      doc.line(330, y, right, y);
      y += 16;
      const rows = [["Subtotal", gbp(subtotal)]];
      if (discount > 0) rows.push([`Discount (${num(meta.discountRate)}%)`, `-${gbp(discount)}`]);
      if (tax > 0) rows.push([vatLabel, gbp(tax)]);
      rows.forEach(([label, value]) => {
        doc.text(label, 450, y, { align: "right" });
        doc.text(value, right, y, { align: "right" });
        y += 16;
      });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.text("Total due", 450, y + 2, { align: "right" });
      doc.text(gbp(total), right, y + 2, { align: "right" });
      y += 36;

      // How to pay
      doc.setFontSize(10);
      if (business.sortCode || business.accountNumber) {
        ensureSpace(80);
        doc.setFont("helvetica", "bold");
        doc.text("Payment details", marginX, y);
        doc.setFont("helvetica", "normal");
        y += 14;
        [
          `Bank transfer to: ${business.accountName || business.legalName || business.name}`,
          business.sortCode && `Sort code: ${business.sortCode}`,
          business.accountNumber && `Account no: ${business.accountNumber}`,
          meta.invoiceNumber && `Reference: ${meta.invoiceNumber}`,
        ].filter(Boolean).forEach((l) => { doc.text(l, marginX, y); y += 13; });
        y += 12;
      }

      if (meta.notes) {
        const noteLines = doc.splitTextToSize(pdfSafe(meta.notes), right - marginX);
        noteLines.forEach((l) => { ensureSpace(13); doc.text(l, marginX, y); y += 13; });
      }

      // Page numbers
      const pages = doc.getNumberOfPages();
      if (pages > 1) {
        for (let p = 1; p <= pages; p++) {
          doc.setPage(p);
          doc.setFontSize(9);
          doc.text(`Page ${p} of ${pages}`, right, 815, { align: "right" });
        }
      }

      const filename = (meta.invoiceNumber || "invoice").replace(/[^a-z0-9\-_]/gi, "_");
      doc.save(`${filename}.pdf`);
    } catch (e) {
      setError("Couldn't generate the PDF — try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProGate isPro={isContractor} onUpgrade={onUpgrade} badge="CONTRACTOR"
             title="Client Invoicing"
             description="Turn this job's materials + labour estimate into a branded, client-ready PDF invoice in one click. Bundled into CONTRACTOR.">
      <Panel title="Invoice" icon={FileText} subtitle="pulls materials + labour straight from your estimate">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button onClick={prefillFromEstimate}
                  className="flex items-center gap-1 text-xs font-bold rounded-lg py-2 px-3"
                  style={{ color: "white", background: T.pro, fontFamily: "'Archivo', sans-serif" }}>
            <Sparkles size={14} /> Prefill from estimate
          </button>
          <div className="flex items-center gap-2 sm:ml-auto">
            <select value={selectedTemplateId} onChange={(e) => loadTemplate(e.target.value)}
                    aria-label="Client templates"
                    className="rounded border px-2 py-1.5 text-xs outline-none"
                    style={{ borderColor: T.line, background: T.inputBg, color: T.ink }}>
              <option value="">{templates.length ? "Load client template…" : "No client templates yet"}</option>
              {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <button onClick={saveTemplate}
                    className="flex items-center gap-1 text-xs font-bold rounded-lg py-1.5 px-2 border"
                    style={{ color: T.blue, borderColor: T.line }}>
              <Plus size={12} /> Save client
            </button>
            {selectedTemplateId && (
              <button onClick={deleteTemplate} aria-label="Delete selected template"
                      className="p-1.5 rounded" style={{ color: T.danger }}>
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase" style={{ color: T.faint, letterSpacing: "0.06em" }}>Your business</h4>
            <TextInput value={business.name} onChange={setBiz("name")} placeholder="Trading name (e.g. DemoFix)" />
            <TextInput value={business.legalName} onChange={setBiz("legalName")}
                       placeholder="Your legal name / Ltd company name (optional)" />
            <TextInput value={business.address} onChange={setBiz("address")} placeholder="Address" rows={2} />
            <div className="grid grid-cols-2 gap-2">
              <TextInput value={business.phone} onChange={setBiz("phone")} placeholder="Phone" type="tel" />
              <TextInput value={business.email} onChange={setBiz("email")} placeholder="Email" type="email"
                         invalid={business.email && !EMAIL_RE.test(business.email.trim())} />
              <TextInput value={business.vatNumber} onChange={setBiz("vatNumber")} placeholder="VAT no (if registered)" />
              <TextInput value={business.companyNumber} onChange={setBiz("companyNumber")} placeholder="Company no (if Ltd)" />
            </div>
            <h4 className="text-xs font-bold uppercase pt-2" style={{ color: T.faint, letterSpacing: "0.06em" }}>How clients pay you</h4>
            <TextInput value={business.accountName} onChange={setBiz("accountName")} placeholder="Account name" />
            <div className="grid grid-cols-2 gap-2">
              <TextInput value={business.sortCode} onChange={setBiz("sortCode")} placeholder="Sort code 00-00-00" />
              <TextInput value={business.accountNumber} onChange={setBiz("accountNumber")} placeholder="Account no (8 digits)" />
            </div>
          </div>
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase" style={{ color: T.faint, letterSpacing: "0.06em" }}>Bill to</h4>
            <input value={client.name} onChange={(e) => setClient({ ...client, name: e.target.value })}
                   placeholder="Client / company"
                   className="w-full rounded border px-2 py-1.5 text-sm outline-none"
                   style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} />
            <input value={client.email} onChange={(e) => setClient({ ...client, email: e.target.value })}
                   placeholder="Client email" type="email"
                   className="w-full rounded border px-2 py-1.5 text-sm outline-none"
                   style={{ borderColor: client.email && !EMAIL_RE.test(client.email.trim()) ? T.danger : T.line, background: T.inputBg, color: T.ink }} />
            <textarea value={client.address} onChange={(e) => setClient({ ...client, address: e.target.value })}
                      placeholder="Client address" rows={2}
                      className="w-full rounded border px-2 py-1.5 text-sm outline-none"
                      style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: T.faint }}>Invoice #</span>
            <input value={meta.invoiceNumber} onChange={(e) => setMeta({ ...meta, invoiceNumber: e.target.value })}
                   placeholder="INV-0001"
                   className="w-full rounded border px-2 py-1.5 text-sm outline-none"
                   style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: T.faint }}>Date</span>
            <input type="date" value={meta.invoiceDate} onChange={(e) => setMeta({ ...meta, invoiceDate: e.target.value })}
                   className="w-full rounded border px-2 py-1.5 text-sm outline-none"
                   style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: T.faint }}>Due date</span>
            <input type="date" value={meta.dueDate} onChange={(e) => setMeta({ ...meta, dueDate: e.target.value })}
                   className="w-full rounded border px-2 py-1.5 text-sm outline-none"
                   style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} />
          </label>
          <Field label="VAT (0 if not registered)" suffix="%" value={meta.taxRate} onChange={(v) => setMeta({ ...meta, taxRate: v })} />
          <label className="block col-span-2">
            <span className="block text-xs mb-1" style={{ color: T.faint }}>Work carried out (dates / site)</span>
            <TextInput value={meta.workDate} onChange={(v) => setMeta({ ...meta, workDate: v })}
                       placeholder="e.g. 1–4 Dec 2026 at 19 Laburnum Rd" />
          </label>
          <Field label="Discount" suffix="%" value={meta.discountRate} onChange={(v) => setMeta({ ...meta, discountRate: v })} />
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
            <thead>
              <tr className="text-left text-xs uppercase" style={{ color: T.faint }}>
                <th className="py-1 pr-2 font-semibold">Description</th>
                <th className="py-1 pr-2 font-semibold w-20">Qty</th>
                <th className="py-1 pr-2 font-semibold w-24">Rate £</th>
                <th className="py-1 pr-2 font-semibold w-24 text-right">Amount</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <InvoiceLineRow key={it.id} item={it} onEdit={editItem} onRemove={removeItem} />
              ))}
            </tbody>
          </table>
        </div>
        <button onClick={addItem} className="mt-3 flex items-center gap-1 text-xs font-bold" style={{ color: T.blue }}>
          <Plus size={14} /> Add line item
        </button>

        <div className="mt-4 flex justify-end">
          <div className="w-full sm:w-64 space-y-1 text-sm" style={{ color: T.ink }}>
            <div className="flex justify-between"><span style={{ color: T.faint }}>Subtotal</span><span>{gbp(subtotal)}</span></div>
            {discount > 0 && (
              <div className="flex justify-between"><span style={{ color: T.faint }}>Discount</span><span>-{gbp(discount)}</span></div>
            )}
            {tax > 0 && (
              <div className="flex justify-between"><span style={{ color: T.faint }}>{vatLabel}</span><span>{gbp(tax)}</span></div>
            )}
            <div className="flex justify-between font-bold pt-1 border-t" style={{ borderColor: T.line }}>
              <span>Total due</span><span>{gbp(total)}</span>
            </div>
          </div>
        </div>

        <label className="block mt-4">
          <span className="block text-xs mb-1" style={{ color: T.faint }}>Notes</span>
          <textarea value={meta.notes} onChange={(e) => setMeta({ ...meta, notes: e.target.value })} rows={2}
                    placeholder="e.g. Payment due within 14 days. Thank you for your business."
                    className="w-full rounded border px-2 py-1.5 text-sm outline-none"
                    style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} />
        </label>

        {issues.length > 0 && (
          <ul className="mt-4 space-y-1 text-xs" aria-live="polite">
            {issues.map((i) => (
              <li key={i.msg} style={{ color: i.level === "error" ? T.danger : T.faint }}>
                {i.level === "error" ? "✕ " : "! "}{i.msg}
              </li>
            ))}
          </ul>
        )}

        {error && <p className="mt-2 text-xs" style={{ color: T.danger }}>{error}</p>}

        <button onClick={exportPdf} disabled={busy || blocking.length > 0}
                className="mt-4 rounded-lg py-2.5 px-5 text-sm font-bold text-white flex items-center gap-2 disabled:opacity-40"
                style={{ background: T.blue, fontFamily: "'Archivo', sans-serif", letterSpacing: "0.06em" }}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
          {busy ? "Generating…" : "Export PDF"}
        </button>
      </Panel>
    </ProGate>
  );
}

/* ============================== APP SHELL ================================= */

const TABS = [
  { id: "assess",   label: "1 · Visual Assessor" },
  { id: "materials",label: "2 · Materials & Travel" },
  { id: "labour",   label: "3 · Labour by Region" },
  { id: "decision", label: "4 · Decision Matrix" },
  { id: "guide",    label: "5 · Step-by-Step Guide" },
  { id: "shopping", label: "6 · Materials & Tools" },
  { id: "design",   label: "7 · Design Studio" },
  { id: "invoice",  label: "8 · Invoice" },
];

export default function DIYvsProDashboard() {
  // Research/results state (below) is persisted to localStorage via
  // usePersistentState so a demo/session survives a refresh or closed tab —
  // ephemeral UI/paywall state (access, modals, busy/error flags) stays on
  // plain useState.
  const [tab, setTab] = usePersistentState("diyvspro_session_tab", "assess");

  /* ------- shared state: every module reads/writes this single source ------ */
  const [materials, setMaterials] = usePersistentState("diyvspro_session_materials", []);
  const [tier, setTier] = usePersistentState("diyvspro_session_tier", "budget");
  const [travel, setTravel] = usePersistentState("diyvspro_session_travel", { mpg: 0, miles: 0, trips: 0, fuelPrice: 0 });
  const [labour, setLabour] = usePersistentState("diyvspro_session_labour", { postcode: "", tradeId: "", dayRate: 0, days: 0, actualQuote: 0, markup: 0 });
  const [timeValue, setTimeValue] = usePersistentState("diyvspro_session_timevalue", 0); // £/hr the user values their own time at
  const [diyHours, setDiyHours] = usePersistentState("diyvspro_session_diyhours", 0);
  const [analysis, setAnalysis] = usePersistentState("diyvspro_session_analysis", null); // last vision result (safety flag lives here)
  const [roomDims, setRoomDims] = usePersistentState("diyvspro_session_roomdims", { length: 0, width: 0 });
  const [bgImage, setBgImage] = useState(null);     // ambient background photo — purely decorative
  const [showDonate, setShowDonate] = useState(false);
  const [donateAmount, setDonateAmount] = useState(5);
  const [donateBusy, setDonateBusy] = useState(false);
  const [donateError, setDonateError] = useState("");
  const [donationBanner, setDonationBanner] = useState(null); // "success" | "cancelled" | null, from the post-checkout redirect

  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get("donation");
    if (status === "success" || status === "cancelled") {
      setDonationBanner(status);
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  // Deliberate escape hatch for the auto-saved session above — clears every
  // diyvspro_session_* key (prefix-matched, so it stays correct even as new
  // persisted fields are added) and reloads to a clean first-run state.
  const clearSession = () => {
    if (!window.confirm("Clear the saved diagnosis, guides, and design results on this device? This can't be undone.")) return;
    Object.keys(window.localStorage)
      .filter((k) => k.startsWith("diyvspro_session_"))
      .forEach((k) => window.localStorage.removeItem(k));
    window.location.reload();
  };

  /* ---------------------- FREE / PRO / CONTRACTOR paywall -------------------
     A per-browser device ID (localStorage) tracks tier state. Real
     enforcement happens server-side in each route (see src/lib/access.js) —
     this is just the UI reflecting that state and offering the upgrade
     modal when a FREE-tier limit or a PRO-only feature is hit. */
  const [deviceId, setDeviceId] = useState(null);
  const [access, setAccess] = useState(null); // { tier, is_admin, estimate_uses_remaining, configured, ... }
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [checkoutConflict, setCheckoutConflict] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalError, setPortalError] = useState("");
  const [upgradeReason, setUpgradeReason] = useState("");
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [checkoutBanner, setCheckoutBanner] = useState(null); // { status: "pending"|"success"|"delayed"|"cancelled", plan }

  const isPro = !!(access?.is_admin || (access?.tier && access.tier !== "free"));
  const isContractor = !!(access?.is_admin || access?.tier === "contractor");

  useEffect(() => {
    let id = window.localStorage.getItem("diyvspro_device_id");
    if (!id) { id = crypto.randomUUID(); window.localStorage.setItem("diyvspro_device_id", id); }
    setDeviceId(id);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("checkout");
    const plan = params.get("plan");
    if (status === "success" || status === "cancelled") {
      setCheckoutBanner({ status: status === "success" ? "pending" : "cancelled", plan });
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const refreshAccess = (id) => {
    fetch(`/api/access?deviceId=${encodeURIComponent(id)}`)
      .then((r) => r.json())
      .then(setAccess)
      .catch(() => {});
  };

  useEffect(() => { if (deviceId) refreshAccess(deviceId); }, [deviceId]);

  // Once Stripe redirects back with ?checkout=success, don't just trust the
  // URL param — poll /api/access (which reflects the webhook-confirmed
  // state) a few times to tolerate webhook lag before showing a celebratory
  // banner. Only re-runs when a *new* pending banner appears, not on every
  // access refresh, so it can't get stuck re-polling forever.
  useEffect(() => {
    if (!checkoutBanner || checkoutBanner.status !== "pending" || !deviceId) return;
    let cancelled = false;
    const poll = async (delayMs) => {
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      if (cancelled) return null;
      try {
        const r = await fetch(`/api/access?deviceId=${encodeURIComponent(deviceId)}`);
        const state = await r.json();
        if (cancelled) return null;
        setAccess(state);
        return state;
      } catch { return null; }
    };
    (async () => {
      for (const delay of [0, 2000, 4000]) {
        const state = await poll(delay);
        if (cancelled) return;
        if (state?.tier && state.tier !== "free") {
          setCheckoutBanner((b) => (b ? { ...b, status: "success" } : b));
          return;
        }
      }
      if (!cancelled) setCheckoutBanner((b) => (b && b.status === "pending" ? { ...b, status: "delayed" } : b));
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutBanner?.status === "pending", deviceId]);

  // Mini admin panel — only reachable via the header badge, which only
  // renders when access.is_admin is already true. Every action still goes
  // through /api/admin/manage, which re-checks admin status server-side
  // against deviceId rather than trusting this component's state.
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [adminTargetId, setAdminTargetId] = useState("");
  const [adminLookup, setAdminLookup] = useState(null);
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminError, setAdminError] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordChanged, setPasswordChanged] = useState(false);

  const adminAction = async (action, extra = {}) => {
    const targetDeviceId = adminTargetId.trim();
    if (!targetDeviceId) { setAdminError("Enter a device ID first."); return; }
    setAdminBusy(true); setAdminError("");
    try {
      const response = await fetch("/api/admin/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callerDeviceId: deviceId, targetDeviceId, action, ...extra }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Action failed");
      setAdminLookup(data);
      if (targetDeviceId === deviceId) refreshAccess(deviceId);
    } catch (e) {
      setAdminError(e.message || "Action failed — try again.");
    } finally {
      setAdminBusy(false);
    }
  };

  // Global credential, not per-device — unlike adminAction above, this
  // doesn't need a target device ID typed in first, so it's its own small
  // handler rather than overloading adminAction's contract.
  const changeAdminPassword = async () => {
    if (newAdminPassword.length < 8) { setPasswordError("Password must be at least 8 characters."); return; }
    setPasswordBusy(true); setPasswordError(""); setPasswordChanged(false);
    try {
      const response = await fetch("/api/admin/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callerDeviceId: deviceId, targetDeviceId: deviceId, action: "setPassword", newPassword: newAdminPassword }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Couldn't change the password");
      setNewAdminPassword("");
      setPasswordChanged(true);
    } catch (e) {
      setPasswordError(e.message || "Couldn't change the password — try again.");
    } finally {
      setPasswordBusy(false);
    }
  };

  // Passed down to every AI-costing tab: call after a fetch response comes
  // back so a 402 (monthly limit hit or PRO-only feature) pops the upgrade
  // modal instead of a generic error.
  const handlePaywall = (response, body) => {
    if (response.status === 402) {
      setUpgradeReason(body?.error || "");
      setCheckoutConflict(false);
      setShowUpgrade(true);
      return true;
    }
    return false;
  };

  const startCheckout = async (plan, billing) => {
    setCheckoutBusy(true); setCheckoutError(""); setCheckoutConflict(false);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId, plan, billing }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409 && data.usePortal) setCheckoutConflict(true);
        throw new Error(data.error || "Couldn't start checkout");
      }
      window.location.href = data.url;
    } catch (e) {
      setCheckoutError(e.message || "Couldn't start checkout — try again.");
    } finally {
      setCheckoutBusy(false);
    }
  };

  // Opens the Stripe-hosted Customer Portal — self-service card update,
  // invoice history, plan switching, and cancellation for PRO/CONTRACTOR.
  const openBillingPortal = async () => {
    setPortalBusy(true); setPortalError("");
    try {
      const response = await fetch("/api/billing-portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Couldn't open the billing portal");
      window.location.href = data.url;
    } catch (e) {
      setPortalError(e.message || "Couldn't open the billing portal — try again.");
      setPortalBusy(false);
    }
  };

  const handleDonate = async () => {
    setDonateBusy(true); setDonateError("");
    try {
      const response = await fetch("/api/donate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: donateAmount }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Couldn't start checkout");
      window.location.href = data.url;
    } catch (e) {
      setDonateError(e.message || "Couldn't start checkout — try again.");
      setDonateBusy(false);
    }
  };

  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackEase, setFeedbackEase] = useState(0);
  const [feedbackImprovements, setFeedbackImprovements] = useState("");
  const [feedbackComments, setFeedbackComments] = useState("");
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackError, setFeedbackError] = useState("");
  const [feedbackSent, setFeedbackSent] = useState(false);

  const handleFeedback = async () => {
    setFeedbackBusy(true); setFeedbackError("");
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          easeOfUse: feedbackEase || null,
          improvements: feedbackImprovements,
          comments: feedbackComments,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Couldn't save feedback");
      setFeedbackSent(true);
    } catch (e) {
      setFeedbackError(e.message || "Couldn't save feedback — try again.");
    } finally {
      setFeedbackBusy(false);
    }
  };

  const closeFeedback = () => {
    setShowFeedback(false);
    setFeedbackSent(false); setFeedbackEase(0); setFeedbackImprovements(""); setFeedbackComments(""); setFeedbackError("");
  };

  // One-off ambient background photo so the app reads as a premium property tool
  // rather than a bare spreadsheet. Purely decorative: fails silently to the flat
  // paper colour if there's no Pexels key or the request fails.
  useEffect(() => {
    fetch(`/api/image-search?q=${encodeURIComponent("luxury modern house architecture")}&orientation=landscape`)
      .then((r) => r.json())
      .then((data) => { if (data?.url) setBgImage(data.url); })
      .catch(() => {});
  }, []);

  /* ------------------------- derived calculations -------------------------- */
  const region = useMemo(() => {
    const area = postcodeArea(labour.postcode);
    return { area, mult: REGION_MULTIPLIERS[area] ?? 1.0 };
  }, [labour.postcode]);

  const materialTotal = useMemo(
    () => materials.reduce((s, m) => s + m.qty * (tier === "budget" ? m.budget : m.high), 0),
    [materials, tier]
  );

  // Travel: round-trip miles / mpg -> gallons -> litres (×4.546) × pump price.
  // mpg falls back to a sensible average (not a literal 1 mpg floor, which
  // was inflating cost by ~35x whenever the field was left blank/0) — the
  // user hasn't told us their car's economy yet, so assume a typical one
  // rather than treating it as almost infinitely thirsty.
  const travelCost = useMemo(() => {
    const mpg = num(travel.mpg) > 0 ? num(travel.mpg) : DEFAULT_MPG;
    const gallons = (num(travel.miles) * 2 * num(travel.trips)) / mpg;
    return gallons * 4.546 * num(travel.fuelPrice);
  }, [travel]);

  const proLabourEstimate = num(labour.dayRate) * num(labour.days) * region.mult;
  const proLabour = num(labour.actualQuote) > 0 ? num(labour.actualQuote) : proLabourEstimate;
  const proMaterials = materialTotal * (1 + num(labour.markup) / 100);

  const diy = {
    materials: materialTotal, travel: travelCost, time: num(timeValue) * num(diyHours),
    tierLabel: tier === "budget" ? "trade merchant" : "retail",
    total: materialTotal + travelCost + num(timeValue) * num(diyHours),
  };
  const pro = {
    labour: proLabour, materials: proMaterials, markupPct: num(labour.markup),
    usingActual: num(labour.actualQuote) > 0, total: proLabour + proMaterials,
  };

  /* ---------------------------- verdict logic ------------------------------ */
  const trade = TRADES.find((t) => t.id === labour.tradeId) || TRADES[0];
  const safetyForced = trade.regulated || analysis?.regulated === true;
  const saving = Math.abs(diy.total - pro.total);
  const verdict = safetyForced
    ? { headline: "Hire a Professional", color: T.danger, hazard: true, diyWins: false,
        detail: "Safety / regulation risk: this work must be done by a certified trade (Gas Safe, Part P or structural). Cost comparison is overridden." }
    : diy.total < pro.total
    ? { headline: `Do It Yourself — saves ${money(saving)}`, color: T.diy, hazard: false, diyWins: true,
        detail: `Even valuing your time at ${money(num(timeValue))}/hr for ${num(diyHours)} hrs, DIY comes in under the pro route.` }
    : { headline: `Hire a Professional — DIY costs ${money(saving)} more`, color: T.pro, hazard: false, diyWins: false,
        detail: "Once your time and merchant runs are priced in, the pro quote wins on efficiency." };

  /* -------------------------------- render --------------------------------- */
  return (
    <div className="min-h-screen relative" style={{ color: T.ink }}>
      {/* Ambient background photo — fixed behind everything, tinted so panels stay crisp */}
      <div
        className="fixed inset-0 -z-10"
        style={{
          backgroundColor: T.paper,
          backgroundImage: bgImage ? `url(${bgImage})` : undefined,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="absolute inset-0" style={{ background: "rgba(11,13,16,0.55)" }} />
      </div>

      {/* Load the two project faces once */}
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href="https://fonts.googleapis.com/css2?family=Archivo:wght@500;700;900&family=IBM+Plex+Mono:wght@400;600&display=swap" rel="stylesheet" />

      {/* Masthead */}
      <header className="border-b backdrop-blur-md" style={{ background: T.headerBg, borderColor: T.line }}>
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center gap-3">
          <img src="/web-app-manifest-192x192.png" alt="DIY vs PRO" className="rounded-lg shrink-0" style={{ width: 40, height: 40 }} />
          <div>
            <h1 className="text-lg font-black uppercase leading-tight text-white"
                style={{ fontFamily: "'Archivo', sans-serif", letterSpacing: "0.06em" }}>
              DIY <span style={{ color: T.pro }}>vs</span> PRO
            </h1>
            <p className="text-xs" style={{ color: T.faint }}>Property calculators & visual guide — photo → diagnosis → costed verdict</p>
          </div>
          {/* Persistent mini-verdict so the answer follows you across tabs */}
          <button onClick={() => setTab("decision")}
                  className="ml-auto hidden sm:block rounded px-3 py-1.5 text-xs font-bold uppercase"
                  style={{ background: verdict.diyWins ? T.diy : verdict.color, color: "white",
                           fontFamily: "'Archivo', sans-serif", letterSpacing: "0.05em" }}>
            {verdict.diyWins ? `DIY saves ${money(saving)}` : safetyForced ? "Pro required" : `Pro saves ${money(saving)}`}
          </button>
          {access?.configured && access?.is_admin && (
            <button onClick={() => setShowAdminPanel(true)}
                    className="rounded px-3 py-1.5 text-xs font-bold uppercase" style={{ background: T.amberSoft, color: T.amber }}>
              ★ Admin
            </button>
          )}
          {access?.configured && !access.is_admin && access.tier === "free" && (
            <button onClick={() => { setCheckoutConflict(false); setShowUpgrade(true); }}
                    className="rounded px-3 py-1.5 text-xs font-bold uppercase"
                    style={{ background: T.pro, color: "white", fontFamily: "'Archivo', sans-serif", letterSpacing: "0.05em" }}>
              {num(access.estimate_uses_remaining) > 0
                ? `${access.estimate_uses_remaining}/${FREE_ESTIMATE_USES_PER_MONTH} free this month`
                : "Monthly limit reached"}
            </button>
          )}
          {access?.configured && !access.is_admin && access.tier === "pro" && (
            <button onClick={openBillingPortal} disabled={portalBusy}
                    className="rounded px-3 py-1.5 text-xs font-bold uppercase disabled:opacity-60"
                    style={{ background: T.diySoft, color: T.diy }}>
              {portalBusy ? "…" : "✓ PRO · Manage billing"}
            </button>
          )}
          {access?.configured && !access.is_admin && access.tier === "contractor" && (
            <button onClick={openBillingPortal} disabled={portalBusy}
                    className="rounded px-3 py-1.5 text-xs font-bold uppercase disabled:opacity-60"
                    style={{ background: T.amberSoft, color: T.amber }}>
              {portalBusy ? "…" : "★ CONTRACTOR · Manage billing"}
            </button>
          )}
          {portalError && (
            <span className="text-xs" style={{ color: T.danger }}>{portalError}</span>
          )}
          <a href="/pricing"
             className="rounded px-3 py-1.5 text-xs font-bold uppercase border"
             style={{ borderColor: "rgba(255,255,255,0.18)", color: "white", fontFamily: "'Archivo', sans-serif", letterSpacing: "0.05em" }}>
            Pricing
          </a>
          <button onClick={() => setShowDonate(true)}
                  className="rounded px-3 py-1.5 text-xs font-bold uppercase border"
                  style={{ borderColor: "rgba(255,255,255,0.18)", color: "white", fontFamily: "'Archivo', sans-serif", letterSpacing: "0.05em" }}>
            ☕ Support
          </button>
        </div>
        {/* Tab bar */}
        <nav className="max-w-6xl mx-auto px-4 py-4 flex flex-wrap gap-3"
             style={{ borderTop: `1px solid ${T.line}`, background: "rgba(11,13,16,0.6)" }}>
          {TABS.map((t) => {
            const isActive = tab === t.id;
            return (
              <button key={t.id} onClick={() => setTab(t.id)}
                className="px-5 py-2.5 text-xs font-bold uppercase rounded-xl transition-all shadow-md hover:brightness-110 active:scale-95"
                style={{
                  fontFamily: "'Archivo', sans-serif", letterSpacing: "0.06em",
                  background: isActive ? `linear-gradient(to right, ${T.pro}, ${T.amber})` : T.inputBg,
                  color: isActive ? "#ffffff" : T.faint,
                  border: isActive ? "none" : `1px solid ${T.line}`,
                  boxShadow: isActive ? `0 4px 14px ${T.pro}33` : "none",
                }}>
                {t.label.replace("·", "•")}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-5">
        {donationBanner && (
          <div className="mb-4 rounded-lg p-3 text-sm font-semibold flex items-center justify-between"
               style={{ background: donationBanner === "success" ? T.diySoft : T.proSoft,
                        color: donationBanner === "success" ? T.diy : T.pro }}>
            <span>
              {donationBanner === "success"
                ? "Thank you — your support genuinely helps keep this tool running! ☕"
                : "Donation cancelled — no charge was made."}
            </span>
            <button onClick={() => setDonationBanner(null)} aria-label="Dismiss">✕</button>
          </div>
        )}
        {checkoutBanner && (
          <div className="mb-4 rounded-lg p-3 text-sm font-semibold flex items-center justify-between"
               style={{ background: checkoutBanner.status === "success" ? T.diySoft
                                   : checkoutBanner.status === "cancelled" ? T.proSoft : T.amberSoft,
                        color: checkoutBanner.status === "success" ? T.diy
                             : checkoutBanner.status === "cancelled" ? T.pro : T.amber }}>
            <span>
              {checkoutBanner.status === "success" &&
                `${checkoutBanner.plan === "contractor" ? "CONTRACTOR" : "PRO"} activated! Thanks for upgrading. 🎉`}
              {checkoutBanner.status === "pending" && "Payment received — activating your account…"}
              {checkoutBanner.status === "delayed" &&
                "Payment received but still activating — this can take a minute. Refresh shortly, or contact support if it doesn't update."}
              {checkoutBanner.status === "cancelled" && "Checkout cancelled — no charge was made."}
            </span>
            <button onClick={() => setCheckoutBanner(null)} aria-label="Dismiss">✕</button>
          </div>
        )}
        {tab === "assess" && (
          <VisualAssessor
            deviceId={deviceId} onPaywall={handlePaywall} onAccessChange={() => refreshAccess(deviceId)}
            isPro={isPro} onUpgrade={() => setShowUpgrade(true)}
            onAnalysis={(a) => {
              setAnalysis(a);
              // Auto-configure labour from the surveyor's report
              const t = TRADES.find((x) => x.name === a.trade);
              setLabour((l) => ({ ...l, tradeId: t ? t.id : l.tradeId, dayRate: t ? t.rate : l.dayRate, days: num(a.estimatedDays) || l.days }));
              if (a.diyHours) setDiyHours(num(a.diyHours));
            }}
            onMaterials={(rows) => { if (rows.length) setMaterials(rows); setTab("materials"); }}
          />
        )}
        {tab === "materials" && (
          <MaterialEngine materials={materials} setMaterials={setMaterials}
                          tier={tier} setTier={setTier}
                          travel={travel} setTravel={setTravel} travelCost={travelCost} />
        )}
        {tab === "labour" && (
          <LabourEstimator labour={labour} setLabour={setLabour} region={region} proLabour={proLabourEstimate} />
        )}
        {tab === "decision" && (
          <DecisionMatrix diy={diy} pro={pro} verdict={verdict}
                          timeValue={timeValue} setTimeValue={setTimeValue}
                          diyHours={diyHours} setDiyHours={setDiyHours} />
        )}
        {tab === "guide" && (
          <StepByStepGuide analysis={analysis} materials={materials} trade={trade}
                            region={region} labour={labour}
                            roomDims={roomDims} setRoomDims={setRoomDims}
                            deviceId={deviceId} onPaywall={handlePaywall} onAccessChange={() => refreshAccess(deviceId)}
                            isPro={isPro} onUpgrade={() => setShowUpgrade(true)} />
        )}
        {tab === "shopping" && (
          <MaterialsToolsGuide materials={materials} tier={tier} analysis={analysis} trade={trade}
                                deviceId={deviceId} onPaywall={handlePaywall} onAccessChange={() => refreshAccess(deviceId)}
                                isPro={isPro} onUpgrade={() => setShowUpgrade(true)} />
        )}
        {tab === "design" && (
          <DesignStudio deviceId={deviceId} onPaywall={handlePaywall} onAccessChange={() => refreshAccess(deviceId)}
                        isPro={isPro} onUpgrade={() => setShowUpgrade(true)} />
        )}
        {tab === "invoice" && (
          <InvoiceBuilder
            isContractor={isContractor}
            onUpgrade={() => {
              setUpgradeReason("Client invoicing is a CONTRACTOR-tier feature — bill your clients directly from this job's estimate.");
              setShowUpgrade(true);
            }}
            materials={materials} tier={tier} labour={labour} trade={trade} region={region} pro={pro}
          />
        )}
      </main>

      <footer className="max-w-6xl mx-auto px-4 pb-6 text-xs flex flex-wrap items-center gap-x-3 gap-y-1" style={{ color: T.faint }}>
        <span>Estimates only — always confirm regulated work (gas, consumer units, structural) with certified trades.</span>
        <button onClick={() => setShowFeedback(true)} className="font-semibold underline flex items-center gap-1 shrink-0" style={{ color: T.blue }}>
          <MessageSquare size={12} /> Give feedback
        </button>
        <button onClick={clearSession} className="font-semibold underline shrink-0" style={{ color: T.faint }}>Clear session</button>
        <a href="/admin" className="font-semibold underline shrink-0" style={{ color: T.faint }}>Admin</a>
        <a href="/pricing" className="font-semibold underline shrink-0" style={{ color: T.blue }}>Pricing</a>
        <a href="/terms" className="font-semibold underline shrink-0" style={{ color: T.faint }}>Terms</a>
        <a href="/privacy" className="font-semibold underline shrink-0" style={{ color: T.faint }}>Privacy</a>
        <a href="/refund" className="font-semibold underline shrink-0" style={{ color: T.faint }}>Refunds</a>
      </footer>

      {/* Donation modal — flexible one-off "support this tool" payment via Stripe Checkout */}
      {showDonate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(22,33,46,0.55)" }}
             onClick={() => !donateBusy && setShowDonate(false)}>
          <div className="rounded-lg w-full max-w-sm p-5" style={{ background: T.panel }} onClick={(e) => e.stopPropagation()}>
            <Eyebrow>Support DIY vs PRO</Eyebrow>
            <p className="mt-1 text-sm" style={{ color: T.ink }}>
              This tool is free to use. If it saved you money or hassle, a small one-off donation helps cover the
              AI/photo costs and keeps it maintained.
            </p>
            <div className="mt-3 flex gap-2">
              {[3, 5, 10].map((amt) => (
                <button key={amt} onClick={() => setDonateAmount(amt)}
                        className="flex-1 rounded py-2 text-sm font-bold border"
                        style={{ borderColor: num(donateAmount) === amt ? T.blue : T.line,
                                 background: num(donateAmount) === amt ? "rgba(96,165,250,0.12)" : T.inputBg, color: T.ink }}>
                  {money(amt)}
                </button>
              ))}
            </div>
            <label className="block mt-3">
              <span className="block text-xs mb-1" style={{ color: T.faint }}>Or enter a custom amount</span>
              <div className="flex items-center rounded border overflow-hidden" style={{ borderColor: T.line, background: T.inputBg }}>
                <span className="px-2 text-sm" style={{ color: T.faint }}>£</span>
                <input type="text" inputMode="decimal" value={donateAmount}
                       onChange={(e) => { if (PARTIAL_DECIMAL_RE.test(e.target.value)) setDonateAmount(e.target.value); }}
                       className="w-full px-2 py-1.5 text-sm outline-none" style={{ fontFamily: "'IBM Plex Mono', monospace", background: "transparent", color: T.ink }} />
              </div>
            </label>
            {donateError && <p className="mt-2 text-xs" style={{ color: T.danger }}>{donateError}</p>}
            <div className="mt-4 flex gap-2">
              <button onClick={() => setShowDonate(false)} disabled={donateBusy}
                      className="flex-1 rounded py-2.5 text-sm font-bold" style={{ color: T.faint, background: T.paper }}>
                Cancel
              </button>
              <button onClick={handleDonate} disabled={donateBusy || num(donateAmount) < 1}
                      className="flex-1 rounded py-2.5 text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-40"
                      style={{ background: T.pro, fontFamily: "'Archivo', sans-serif" }}>
                {donateBusy ? <Loader2 size={16} className="animate-spin" /> : "☕"} Donate {money(num(donateAmount))}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upgrade modal — FREE limit hit or a PRO-only feature was clicked */}
      {showUpgrade && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(22,33,46,0.55)" }}
             onClick={() => !checkoutBusy && setShowUpgrade(false)}>
          <div className="rounded-lg w-full max-w-md p-5" style={{ background: T.panel }} onClick={(e) => e.stopPropagation()}>
            <Eyebrow color={T.pro}>Upgrade to PRO</Eyebrow>
            <p className="mt-1 text-sm" style={{ color: T.ink }}>
              {upgradeReason || `The free plan includes ${FREE_ESTIMATE_USES_PER_MONTH} photo diagnoses a month. Upgrade for unlimited diagnoses, step-by-step guides, the materials & tools guide, and Design Studio.`}
            </p>

            {checkoutConflict ? (
              <div className="mt-3 rounded-lg border p-3" style={{ borderColor: T.line, background: T.paper }}>
                <p className="text-xs mb-2" style={{ color: T.ink }}>
                  {checkoutError || "You already have an active plan."} Switching plans, updating your card, and
                  cancelling all happen from your billing portal.
                </p>
                <button onClick={openBillingPortal} disabled={portalBusy}
                        className="w-full rounded py-2 text-sm font-bold text-white disabled:opacity-40"
                        style={{ background: T.pro, fontFamily: "'Archivo', sans-serif" }}>
                  {portalBusy ? "Opening…" : "Manage billing"}
                </button>
                {portalError && <p className="mt-2 text-xs" style={{ color: T.danger }}>{portalError}</p>}
              </div>
            ) : (
              <>
                <div className="mt-3 space-y-2">
                  <div className="rounded-lg border p-3 flex items-center justify-between" style={{ borderColor: T.line, background: T.paper }}>
                    <div>
                      <span className="text-sm font-semibold" style={{ color: T.ink }}>PRO</span>
                      <p className="text-[11px]" style={{ color: T.faint }}>Cancel anytime</p>
                    </div>
                    <button onClick={() => startCheckout("pro", "monthly")} disabled={checkoutBusy}
                            className="rounded py-1.5 px-3 text-sm font-bold text-white disabled:opacity-40"
                            style={{ background: T.pro, fontFamily: "'Archivo', sans-serif" }}>
                      {money(PRO_MONTHLY_PRICE_GBP)}/mo
                    </button>
                  </div>
                  <div className="rounded-lg border p-3 flex items-center justify-between" style={{ borderColor: T.line, background: T.paper }}>
                    <div>
                      <span className="text-sm font-semibold" style={{ color: T.ink }}>CONTRACTOR — monthly</span>
                      <p className="text-[11px]" style={{ color: T.faint }}>Everything in PRO, plus client invoicing &amp; client templates. Batch uploads coming soon.</p>
                    </div>
                    <button onClick={() => startCheckout("contractor", "monthly")} disabled={checkoutBusy}
                            className="rounded py-1.5 px-3 text-sm font-bold text-white disabled:opacity-40 shrink-0 ml-2"
                            style={{ background: T.amber, fontFamily: "'Archivo', sans-serif" }}>
                      {money(CONTRACTOR_MONTHLY_PRICE_GBP)}/mo
                    </button>
                  </div>
                </div>
                {checkoutError && <p className="mt-2 text-xs" style={{ color: T.danger }}>{checkoutError}</p>}
              </>
            )}

            <button onClick={() => { setShowUpgrade(false); setCheckoutConflict(false); setCheckoutError(""); }} disabled={checkoutBusy}
                    className="mt-4 w-full rounded py-2.5 text-sm font-bold" style={{ color: T.faint, background: T.paper }}>
              Not now
            </button>
          </div>
        </div>
      )}

      {/* Admin panel — look up any device's access state, grant/revoke admin,
          or set a device's tier directly. Only reachable via the header
          badge, which only renders for devices that are already admins. */}
      {showAdminPanel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(22,33,46,0.55)" }}
             onClick={() => !adminBusy && setShowAdminPanel(false)}>
          <div className="rounded-lg w-full max-w-md p-5" style={{ background: T.panel }} onClick={(e) => e.stopPropagation()}>
            <Eyebrow color={T.amber}>Admin panel</Eyebrow>
            <p className="mt-1 text-xs" style={{ color: T.faint }}>
              Your device ID: <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: T.ink }}>{deviceId}</span>
            </p>

            <label className="block mt-3">
              <span className="block text-xs mb-1" style={{ color: T.faint }}>Target device ID</span>
              <input value={adminTargetId} onChange={(e) => setAdminTargetId(e.target.value)}
                     placeholder="paste a device's diyvspro_device_id"
                     className="w-full rounded border px-2 py-1.5 text-sm outline-none"
                     style={{ borderColor: T.line, background: T.inputBg, color: T.ink, fontFamily: "'IBM Plex Mono', monospace" }} />
            </label>

            <button onClick={() => adminAction("lookup")} disabled={adminBusy}
                    className="mt-2 rounded py-1.5 px-3 text-xs font-bold disabled:opacity-40"
                    style={{ background: T.inputBg, color: T.ink, border: `1px solid ${T.line}` }}>
              Look up
            </button>

            {adminLookup && (
              <div className="mt-3 rounded-lg border p-3 text-xs space-y-1" style={{ borderColor: T.line, background: T.paper, color: T.ink }}>
                <p>Tier: <b style={{ color: adminLookup.tier === "free" ? T.faint : T.diy, textTransform: "uppercase" }}>{adminLookup.tier ?? "—"}</b></p>
                <p>Free uses remaining this month: <b>{adminLookup.estimate_uses_remaining ?? "—"}</b></p>
                <p>Subscription status: <b>{adminLookup.subscription_status ?? "—"}</b></p>
                <p>Lifetime PRO: <b style={{ color: adminLookup.pro_lifetime ? T.diy : T.faint }}>{adminLookup.pro_lifetime ? "yes" : "no"}</b></p>
                <p>Admin: <b style={{ color: adminLookup.is_admin ? T.amber : T.faint }}>{adminLookup.is_admin ? "yes" : "no"}</b></p>
              </div>
            )}

            {adminError && <p className="mt-2 text-xs" style={{ color: T.danger }}>{adminError}</p>}

            <div className="mt-3 grid grid-cols-3 gap-2">
              <button onClick={() => adminAction("setTier", { tier: "free" })} disabled={adminBusy}
                      className="rounded py-2 text-xs font-bold disabled:opacity-40" style={{ background: T.inputBg, color: T.faint }}>
                Set FREE
              </button>
              <button onClick={() => adminAction("setTier", { tier: "pro" })} disabled={adminBusy}
                      className="rounded py-2 text-xs font-bold disabled:opacity-40" style={{ background: T.diySoft, color: T.diy }}>
                Set PRO
              </button>
              <button onClick={() => adminAction("setTier", { tier: "contractor" })} disabled={adminBusy}
                      className="rounded py-2 text-xs font-bold disabled:opacity-40" style={{ background: T.amberSoft, color: T.amber }}>
                Set CONTRACTOR
              </button>
              <button onClick={() => adminAction("grantAdmin")} disabled={adminBusy}
                      className="rounded py-2 text-xs font-bold disabled:opacity-40 col-span-2" style={{ background: T.amberSoft, color: T.amber }}>
                Grant admin
              </button>
              <button onClick={() => adminAction("revokeAdmin")} disabled={adminBusy}
                      className="rounded py-2 text-xs font-bold disabled:opacity-40" style={{ background: T.dangerSoft, color: T.danger }}>
                Revoke admin
              </button>
            </div>

            <div className="mt-4 pt-4 border-t" style={{ borderColor: T.line }}>
              <Eyebrow color={T.amber}>Change admin password</Eyebrow>
              <p className="mt-1 text-xs" style={{ color: T.faint }}>
                Applies to every device — this is what unlocks /admin, not tied to your device specifically.
              </p>
              <input type="password" value={newAdminPassword}
                     onChange={(e) => { setNewAdminPassword(e.target.value); setPasswordChanged(false); }}
                     placeholder="New password (min. 8 characters)"
                     className="mt-2 w-full rounded border px-2 py-1.5 text-sm outline-none"
                     style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} />
              {passwordError && <p className="mt-2 text-xs" style={{ color: T.danger }}>{passwordError}</p>}
              {passwordChanged && <p className="mt-2 text-xs" style={{ color: T.diy }}>✓ Password changed.</p>}
              <button onClick={changeAdminPassword} disabled={passwordBusy || newAdminPassword.length < 8}
                      className="mt-2 w-full rounded py-2 text-xs font-bold disabled:opacity-40"
                      style={{ background: T.amberSoft, color: T.amber }}>
                {passwordBusy ? "Saving…" : "Change password"}
              </button>
            </div>

            <button onClick={() => setShowAdminPanel(false)} disabled={adminBusy}
                    className="mt-4 w-full rounded py-2.5 text-sm font-bold" style={{ color: T.faint, background: T.paper }}>
              Close
            </button>
          </div>
        </div>
      )}

      {/* Feedback modal — ease-of-use rating + free-text improvements/comments, stored in Postgres */}
      {showFeedback && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(22,33,46,0.55)" }}
             onClick={() => !feedbackBusy && closeFeedback()}>
          <div className="rounded-lg w-full max-w-sm p-5" style={{ background: T.panel }} onClick={(e) => e.stopPropagation()}>
            {feedbackSent ? (
              <>
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={20} style={{ color: T.diy }} />
                  <Eyebrow color={T.diy}>Thank you!</Eyebrow>
                </div>
                <p className="mt-2 text-sm" style={{ color: T.ink }}>Your feedback helps make this tool better for the next person.</p>
                <button onClick={closeFeedback} className="mt-4 w-full rounded py-2.5 text-sm font-bold text-white"
                        style={{ background: T.blue, fontFamily: "'Archivo', sans-serif" }}>
                  Close
                </button>
              </>
            ) : (
              <>
                <Eyebrow>Give feedback</Eyebrow>
                <p className="mt-1 text-sm" style={{ color: T.ink }}>How did using DIY vs PRO go?</p>

                <p className="block text-xs mt-3 mb-1" style={{ color: T.faint }}>How easy was it to use?</p>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} onClick={() => setFeedbackEase(n)} aria-label={`${n} out of 5`}>
                      <Star size={26} fill={n <= feedbackEase ? T.pro : "none"} style={{ color: T.pro }} />
                    </button>
                  ))}
                </div>

                <label className="block mt-3">
                  <span className="block text-xs mb-1" style={{ color: T.faint }}>What could we improve?</span>
                  <textarea value={feedbackImprovements} onChange={(e) => setFeedbackImprovements(e.target.value)}
                            rows={2} className="w-full rounded border px-2 py-1.5 text-sm outline-none" style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} />
                </label>

                <label className="block mt-3">
                  <span className="block text-xs mb-1" style={{ color: T.faint }}>Additional comments</span>
                  <textarea value={feedbackComments} onChange={(e) => setFeedbackComments(e.target.value)}
                            rows={2} className="w-full rounded border px-2 py-1.5 text-sm outline-none" style={{ borderColor: T.line, background: T.inputBg, color: T.ink }} />
                </label>

                {feedbackError && <p className="mt-2 text-xs" style={{ color: T.danger }}>{feedbackError}</p>}

                <div className="mt-4 flex gap-2">
                  <button onClick={closeFeedback} disabled={feedbackBusy}
                          className="flex-1 rounded py-2.5 text-sm font-bold" style={{ color: T.faint, background: T.paper }}>
                    Cancel
                  </button>
                  <button onClick={handleFeedback} disabled={feedbackBusy}
                          className="flex-1 rounded py-2.5 text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-40"
                          style={{ background: T.blue, fontFamily: "'Archivo', sans-serif" }}>
                    {feedbackBusy ? <Loader2 size={16} className="animate-spin" /> : "Submit"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
