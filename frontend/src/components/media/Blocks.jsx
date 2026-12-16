import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Copy } from "lucide-react";
import { mediaUrl, ratioOf } from "../../lib/api";
import { useCopy } from "../../lib/hooks";
import { Reveal } from "../site/Bits";
import { Img, resLabel } from "./Img";
import { Lightbox } from "./Lightbox";
import { VideoPlayer } from "./VideoPlayer";
import { Compare, ProcessViewer } from "./Compare";
import { Reader } from "./Reader";

const lb = (list) => list.map((m) => ({ src: mediaUrl(m, m.kind === "svg" || m.kind === "gif" ? "original" : "preview"), hd: m.kind === "image" && m.size < 25e6 ? mediaUrl(m, "original") : mediaUrl(m, "preview"), caption: m.alt || m.title }));

function Gallery({ list, layout = "masonry" }) {
  const [open, setOpen] = useState(null);
  const [bg, setBg] = useState("light");
  const [mono, setMono] = useState(false);
  if (!list.length) return null;
  const logos = layout === "logos";
  return (
    <>
      {logos && (
        <div className="flex gap-2 mb-4 meta">
          {["light", "dark"].map((b) => <button key={b} onClick={() => setBg(b)} className={`px-2.5 py-1.5 border ${bg === b ? "border-signal text-signal" : "border-line"}`} data-testid={`logo-bg-${b}`}>{b} bg</button>)}
          <button onClick={() => setMono(!mono)} className={`px-2.5 py-1.5 border ${mono ? "border-signal text-signal" : "border-line"}`} data-testid="logo-mono-toggle">{mono ? "Monochrome" : "Original colour"}</button>
        </div>
      )}
      <div className={layout === "grid" || logos || layout === "social" ? "grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5" : "columns-1 sm:columns-2 gap-4 sm:gap-6 [&>*]:mb-4 sm:[&>*]:mb-6"}>
        {list.map((m, i) => (
          <button key={m.id + i} onClick={() => setOpen(i)} className={`block w-full break-inside-avoid group ${logos ? (bg === "dark" ? "bg-[#101010]" : "bg-[#F5F4F0]") + " p-6 sm:p-10" : ""}`} data-testid={`gallery-item-${i}`} data-cursor="View">
            <Img m={m} fit={logos || layout === "social" ? "contain" : "cover"} ratio={logos || layout === "social" ? 1 : undefined} className={`transition-[filter] duration-500 ${mono ? "grayscale" : ""} ${logos ? "!bg-transparent" : ""}`} />
          </button>
        ))}
      </div>
      {open !== null && <Lightbox items={lb(list)} index={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function Carousel({ list }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(null);
  const by = (d) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.8, behavior: "smooth" });
  if (!list.length) return null;
  return (
    <div data-testid="carousel">
      <div ref={ref} className="flex gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar" data-cursor="Drag" data-lenis-prevent>
        {list.map((m, i) => (
          <button key={m.id + i} onClick={() => setOpen(i)} className="snap-start shrink-0 h-[56vh] max-h-[640px]" style={{ aspectRatio: ratioOf(m) }}>
            <Img m={m} fit="contain" className="h-full" />
          </button>
        ))}
      </div>
      <div className="flex justify-end gap-2 mt-4">
        <button onClick={() => by(-1)} className="w-11 h-11 border border-line grid place-items-center hover:border-ink" aria-label="Previous slide"><ArrowLeft size={16} /></button>
        <button onClick={() => by(1)} className="w-11 h-11 border border-line grid place-items-center hover:border-ink" aria-label="Next slide"><ArrowRight size={16} /></button>
      </div>
      {open !== null && <Lightbox items={lb(list)} index={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Swatch({ c }) {
  const [copied, copy] = useCopy();
  return (
    <button onClick={() => copy(c.hex, "Colour copied")} className="text-left group" data-testid={`swatch-${c.hex}`} data-cursor="Copy">
      <span className="block aspect-[3/4] border border-line transition-transform duration-500 group-hover:-translate-y-1" style={{ background: c.hex }} />
      <span className="flex items-center justify-between mt-2 meta"><span>{c.name || "Colour"}</span>{copied ? <Check size={12} className="text-signal" /> : <Copy size={11} className="opacity-40" />}</span>
      <span className="meta text-mute">{c.hex}</span>
    </button>
  );
}

const FRAMES = {
  screen: "p-2 sm:p-3 bg-[#0d0d0d] border border-[#2a2a2a]",
  billboard: "p-2 sm:p-4 bg-[#1d1d1d] border-b-[14px] border-[#2b2b2b]",
  phone: "p-2.5 bg-[#0d0d0d] rounded-[28px] max-w-[360px] mx-auto",
};

export function Views({ items, media, frame = "none" }) {
  const list = items.map((it) => ({ ...it, m: media[it.media_id] })).filter((x) => x.m);
  const [i, setI] = useState(0);
  const [open, setOpen] = useState(false);
  if (!list.length) return null;
  const cur = list[Math.min(i, list.length - 1)];
  return (
    <div data-testid="views-switcher">
      <div className="flex flex-wrap gap-2 mb-5">
        {list.map((x, k) => <button key={k} onClick={() => setI(k)} className={`meta px-3 py-2 border transition-colors ${k === i ? "bg-ink text-paper border-ink" : "border-line hover:border-ink"}`} data-testid={`view-tab-${k}`}>{x.label || `View ${k + 1}`}</button>)}
      </div>
      <div className={frame !== "none" ? FRAMES[frame] : ""}>
        {cur.m.kind === "video" ? <VideoPlayer m={cur.m} /> : (
          <button className="block w-full" onClick={() => setOpen(true)} data-cursor="View"><Img key={cur.m.id} m={cur.m} fit="contain" className={frame === "phone" ? "rounded-[20px]" : ""} /></button>
        )}
      </div>
      {frame !== "none" && <p className="meta text-mute mt-3">{resLabel(cur.m)}</p>}
      {open && <Lightbox items={lb([cur.m])} onClose={() => setOpen(false)} />}
    </div>
  );
}

function SingleImage({ m, d }) {
  const [open, setOpen] = useState(false);
  if (!m) return null;
  if (m.kind === "video") return <VideoPlayer m={m} />;
  return (
    <figure className={d.size === "inset" ? "max-w-3xl mx-auto" : ""}>
      <button className="block w-full" onClick={() => setOpen(true)} data-cursor="View"><Img m={m} fit="contain" className="!bg-transparent" sizes="100vw" /></button>
      {d.caption && <figcaption className="meta text-mute mt-3">{d.caption}</figcaption>}
      {open && <Lightbox items={lb([m])} onClose={() => setOpen(false)} />}
    </figure>
  );
}

export function Block({ b, media }) {
  const d = b.data || {};
  const list = (d.media_ids || []).map((id) => media[id]).filter(Boolean);
  switch (b.type) {
    case "heading":
      return <div>{d.eyebrow && <p className="meta text-signal mb-3">{d.eyebrow}</p>}<h2 className="h-sec max-w-4xl">{d.text}</h2></div>;
    case "text":
      return <div className="grid grid-cols-12"><div className="col-span-12 md:col-start-5 md:col-span-7 space-y-5 text-[17px] leading-relaxed">{(d.text || "").split(/\n{2,}/).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}</div></div>;
    case "image":
      return <SingleImage m={media[d.media_id]} d={d} />;
    case "gallery":
      return <Gallery list={list} layout={d.layout} />;
    case "carousel":
      return <Carousel list={list} />;
    case "video":
      return <div className={d.cinema ? "bg-[#070707] p-3 sm:p-10 -mx-[var(--mx)]" : ""}><VideoPlayer m={media[d.media_id]} url={d.url} poster={d.poster_media_id && mediaUrl(media[d.poster_media_id])} />{d.caption && <p className="meta text-mute mt-3">{d.caption}</p>}</div>;
    case "pdf":
      return media[d.media_id] ? <Reader media={media[d.media_id]} mode={d.mode || "flipbook"} allowDownload={d.allow_download} title={d.title} /> : null;
    case "compare":
      return <Compare media={list} labels={d.labels || []} />;
    case "palette":
      return <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">{(d.colors || []).map((c, i) => <Swatch key={i} c={c} />)}</div>;
    case "typography":
      return (
        <div className="divide-y divide-[var(--line)] border-y border-line">
          {(d.fonts || []).map((f, i) => (
            <div key={i} className="py-8 grid grid-cols-12 gap-4 items-end">
              <div className="col-span-12 md:col-span-4"><p className="meta text-mute">{f.usage || "Typeface"}</p><p className="text-xl mt-1">{f.name}</p></div>
              <p className="col-span-12 md:col-span-8 leading-none break-words" style={{ fontFamily: `"${f.name}", "Space Grotesk"`, fontSize: "clamp(2.5rem, 7vw, 6rem)" }}>{f.sample || "Aa Bb 123"}</p>
            </div>
          ))}
        </div>
      );
    case "views":
      return <Views items={d.items || []} media={media} frame={d.frame} />;
    case "process":
      return <ProcessViewer items={d.items || []} media={media} />;
    case "timeline":
      return (
        <ol className="border-l border-line ml-2">
          {(d.items || []).map((it, i) => <li key={i} className="pl-6 pb-8 relative"><span className="absolute -left-[5px] top-1.5 w-[9px] h-[9px] bg-signal" /><p className="meta text-mute">{String(i + 1).padStart(2, "0")} · {it.label}</p><p className="mt-2 max-w-2xl">{it.text}</p></li>)}
        </ol>
      );
    case "divider":
      return <hr className="rule border-0" />;
    case "spacer":
      return <div style={{ height: { s: 32, m: 80, l: 160 }[d.size || "m"] }} />;
    default:
      return null;
  }
}

export function Blocks({ blocks = [], media = {} }) {
  return (
    <div className="space-y-16 md:space-y-24">
      {blocks.filter((b) => !b.hidden).map((b) => <Reveal key={b.id}><Block b={b} media={media} /></Reveal>)}
    </div>
  );
}
