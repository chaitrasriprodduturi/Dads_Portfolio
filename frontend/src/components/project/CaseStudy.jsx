import { useState } from "react";
import { Check } from "lucide-react";
import { useCopy } from "../../lib/hooks";
import { Reveal } from "../site/Bits";

export const CASE_SECTIONS = [["challenge", "Creative challenge"], ["approach", "Design approach"], ["palette", "Colour palette"], ["typography", "Typography"], ["layout", "Layout & composition"], ["principles", "Design principles"], ["outcome", "Design outcome"]];

const lum = (hex) => {
  const v = /^#?([\da-f]{6})$/i.exec(hex || "");
  if (!v) return 1;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(v[1].slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

function Label({ n, children }) {
  return <h2 className="text-[13px] font-semibold tracking-[0.02em] text-mute flex items-baseline gap-3"><span className="text-signal tnum">{n}</span>{children}</h2>;
}

function Prose({ n, title, text }) {
  return (
    <Reveal className="min-w-0">
      <Label n={n}>{title}</Label>
      <p className="mt-5 text-[17px] md:text-[18px] leading-[1.7] max-w-[56ch]">{text}</p>
    </Reveal>
  );
}

function Swatch({ c, i }) {
  const [, copy] = useCopy();
  const [done, setDone] = useState(false);
  const light = lum(c.hex) > 0.45;
  const click = () => { copy(c.hex, `${c.name} copied`); setDone(true); setTimeout(() => setDone(false), 1400); };
  return (
    <button type="button" onClick={click} className="group/sw flex flex-col justify-start text-left min-w-0 md:flex-1 md:hover:flex-[1.6] transition-[flex-grow] duration-700 ease-[cubic-bezier(.16,1,.3,1)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-signal" aria-label={`Copy ${c.name} ${c.hex}`} data-testid={`swatch-${i}`}>
      <span className={`relative block h-32 sm:h-40 md:h-52 ${light ? "ring-1 ring-inset ring-line" : ""}`} style={{ background: c.hex }}>
        <span className={`absolute left-3 bottom-3 right-3 flex items-center justify-between text-[12px] font-semibold tnum tracking-wide ${light ? "text-[#141414]" : "text-white"}`}>
          <span>{c.hex?.toUpperCase()}</span>
          <span className={`flex items-center gap-1 transition-opacity duration-300 ${done ? "opacity-100" : "opacity-0 md:group-hover/sw:opacity-70"}`}>{done ? <><Check size={13} />Copied</> : "Copy"}</span>
        </span>
      </span>
      <span className="block mt-4 font-display font-semibold text-[17px] tracking-[-0.01em]">{c.name}</span>
      {c.purpose && <span className="block mt-1.5 text-[14px] leading-[1.55] text-mute max-w-[34ch]">{c.purpose}</span>}
    </button>
  );
}

function Palette({ n, colors, client }) {
  return (
    <Reveal>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <Label n={n}>Colour palette</Label>
        {client && <p className="font-serif italic text-[18px] text-mute" data-testid="client-palette-note">Palette specified by the client</p>}
      </div>
      <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:flex gap-x-4 gap-y-8 md:gap-3" data-testid="case-palette">
        {colors.map((c, i) => <Swatch key={`${c.name}-${i}`} c={c} i={i} />)}
      </div>
    </Reveal>
  );
}

function Specimen({ fonts }) {
  return (
    <div className="mt-8 flex flex-wrap gap-x-10 gap-y-6">
      {fonts.map((f) => (
        <div key={f} className="border-t border-line pt-4 min-w-[10rem]">
          <span className="block text-[44px] leading-none" style={{ fontFamily: `"${f}", "Space Grotesk", sans-serif` }}>Aa</span>
          <span className="block mt-3 text-[13px] font-semibold">{f}</span>
        </div>
      ))}
    </div>
  );
}

export function CaseStudy({ cs }) {
  if (!cs) return null;
  const hidden = new Set(cs.hidden || []);
  const on = (k) => !hidden.has(k) && (Array.isArray(cs[k]) ? cs[k].length > 0 : !!cs[k]?.trim?.());
  const colors = (cs.palette || []).filter((c) => c.name && /^#[\da-f]{6}$/i.test(c.hex || ""));
  let n = 0;
  const num = () => String(++n).padStart(2, "0");
  const pairA = [on("challenge") && ["challenge", "Creative challenge"], on("approach") && ["approach", "Design approach"]].filter(Boolean);
  const pairB = [on("typography") && ["typography", "Typography"], on("layout") && ["layout", "Layout & composition"]].filter(Boolean);
  const pair = (items) => items.length > 0 && (
    <div className="mx grid md:grid-cols-2 gap-x-16 lg:gap-x-24 gap-y-12 py-14 md:py-20 border-t border-line">
      {items.map(([k, t]) => <Prose key={k} n={num()} title={t} text={cs[k]} />)}
    </div>
  );
  return (
    <section className="mt-16 md:mt-24" data-testid="case-study">
      {pair(pairA)}
      {!hidden.has("palette") && colors.length > 0 && <div className="mx py-14 md:py-20 border-t border-line"><Palette n={num()} colors={colors} client={cs.client_palette} /></div>}
      {pairB.length > 0 && (
        <>
          {pair(pairB)}
          {cs.fonts?.length > 0 && !hidden.has("typography") && <div className="mx -mt-8 pb-14"><Specimen fonts={cs.fonts} /></div>}
        </>
      )}
      {on("principles") && (
        <Reveal className="mx py-12 md:py-14 border-t border-line grid md:grid-cols-12 gap-6 items-baseline">
          <div className="md:col-span-4"><Label n={num()}>Design principles applied</Label></div>
          <p className="md:col-span-8 font-display font-medium text-[clamp(1.25rem,2.4vw,2rem)] leading-[1.25] tracking-[-0.02em]" data-testid="case-principles">
            {cs.principles.map((x, i) => <span key={x} className="whitespace-nowrap">{x}{i < cs.principles.length - 1 && <span className="text-signal mx-3">·</span>}</span>).reduce((a, el, i) => (i ? [...a, " ", el] : [el]), [])}
          </p>
        </Reveal>
      )}
      {on("outcome") && (
        <Reveal className="mx pt-14 pb-16 md:pt-20 md:pb-20 border-t border-line">
          <Label n={num()}>Design outcome</Label>
          <p className="mt-6 font-serif italic text-[clamp(1.6rem,3.6vw,3rem)] leading-[1.15] max-w-[30ch]" data-testid="case-outcome">{cs.outcome.trim().replace(/\.$/, "")}<span className="text-signal not-italic">.</span></p>
        </Reveal>
      )}
    </section>
  );
}
