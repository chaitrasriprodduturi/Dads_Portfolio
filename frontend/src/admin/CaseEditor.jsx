import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Area, Field, Input, Tags } from "./ui";
import { CASE_SECTIONS } from "../components/project/CaseStudy";

const EMPTY_CASE = { category: "", challenge: "", approach: "", palette: [], client_palette: false, typography: "", layout: "", fonts: [], principles: [], outcome: "", hidden: [] };
const HEX = /^#[\da-f]{6}$/i;

function ColourRow({ c, i, n, onChange, onMove, onRemove }) {
  const u = (k) => (v) => onChange({ ...c, [k]: v, ...(k === "hex" ? { review: false } : {}) });
  return (
    <div className="grid grid-cols-[auto_1fr] sm:grid-cols-[auto_9rem_7.5rem_1fr_auto] gap-2 items-center border-t border-line pt-3" data-testid={`case-colour-${i}`}>
      <input type="color" value={HEX.test(c.hex || "") ? c.hex : "#888888"} onChange={(e) => u("hex")(e.target.value.toUpperCase())} className="w-10 h-10 cursor-pointer border border-line bg-transparent" aria-label="Pick colour" />
      <Input value={c.name} onChange={u("name")} placeholder="Colour name" />
      <div className="col-start-2 sm:col-start-auto"><Input value={c.hex} onChange={u("hex")} placeholder="#RRGGBB" />{(c.review || !HEX.test(c.hex || "")) && <span className="text-[11px] text-signal">check HEX</span>}</div>
      <div className="col-start-2 sm:col-start-auto"><Input value={c.purpose} onChange={u("purpose")} placeholder="Purpose" /></div>
      <div className="col-start-2 sm:col-start-auto flex gap-1">
        <button type="button" className="a-btn !px-2" disabled={i === 0} onClick={() => onMove(-1)} aria-label="Move up"><ArrowUp size={13} /></button>
        <button type="button" className="a-btn !px-2" disabled={i === n - 1} onClick={() => onMove(1)} aria-label="Move down"><ArrowDown size={13} /></button>
        <button type="button" className="a-btn !px-2" onClick={onRemove} aria-label="Remove colour"><Trash2 size={13} /></button>
      </div>
    </div>
  );
}

function PaletteEditor({ value, onChange }) {
  const move = (i, d) => { const a = [...value]; const j = i + d; [a[i], a[j]] = [a[j], a[i]]; onChange(a); };
  return (
    <div className="space-y-3">
      {value.map((c, i) => <ColourRow key={i} c={c} i={i} n={value.length} onChange={(x) => onChange(value.map((y, k) => (k === i ? x : y)))} onMove={(d) => move(i, d)} onRemove={() => onChange(value.filter((_, k) => k !== i))} />)}
      <button type="button" className="a-btn" onClick={() => onChange([...value, { name: "", hex: "#888888", purpose: "", review: true }])} data-testid="case-add-colour"><Plus size={13} />Add colour</button>
    </div>
  );
}

export function CaseEditor({ value, onChange }) {
  const cs = { ...EMPTY_CASE, ...(value || {}) };
  const set = (k) => (v) => onChange({ ...cs, [k]: v });
  const hidden = new Set(cs.hidden);
  const toggle = (k) => set("hidden")(hidden.has(k) ? cs.hidden.filter((x) => x !== k) : [...cs.hidden, k]);
  const txt = (k, label, rows = 3) => <Field label={label}><Area rows={rows} value={cs[k]} onChange={set(k)} data-testid={`case-${k}`} /></Field>;
  return (
    <section className="border border-line p-4 space-y-5" data-testid="case-editor">
      <div>
        <h2 className="a-label">Case study</h2>
        <p className="text-xs text-mute">Empty sections hide automatically. Untick a section to hide it without deleting its text. Save as draft and use Preview to check before publishing.</p>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2">{CASE_SECTIONS.map(([k, l]) => <label key={k} className="flex gap-2 text-sm"><input type="checkbox" checked={!hidden.has(k)} onChange={() => toggle(k)} data-testid={`case-show-${k}`} />{l}</label>)}</div>
      <Field label="Category label shown on the page (e.g. Packaging Design)"><Input value={cs.category} onChange={set("category")} data-testid="case-category" /></Field>
      <div className="grid md:grid-cols-2 gap-4">{txt("challenge", "Creative challenge")}{txt("approach", "Design approach")}</div>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2"><p className="a-label !mb-0">Colour palette</p>
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={!!cs.client_palette} onChange={(e) => set("client_palette")(e.target.checked)} data-testid="case-client-palette" />Palette specified by the client</label></div>
        <PaletteEditor value={cs.palette} onChange={set("palette")} />
      </div>
      <div className="grid md:grid-cols-2 gap-4">{txt("typography", "Typography")}{txt("layout", "Layout & composition")}</div>
      <Field label="Verified font names (optional — shows a specimen)"><Tags value={cs.fonts} onChange={set("fonts")} placeholder="Only fonts you actually used" /></Field>
      <Field label="Design principles"><Tags value={cs.principles} onChange={set("principles")} placeholder="Contrast, Hierarchy" /></Field>
      {txt("outcome", "Design outcome", 2)}
    </section>
  );
}
