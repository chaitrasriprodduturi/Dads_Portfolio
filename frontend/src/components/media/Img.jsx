import { useState } from "react";
import { mediaUrl, ratioOf, thumbUrl } from "../../lib/api";

export function Img({ m, variant = "preview", className = "", fit = "cover", ratio, alt, imgRef, sizes, eager, onClick, cursor }) {
  const [loaded, setLoaded] = useState(false);
  if (!m) return <div className={`skeleton ${className}`} style={{ aspectRatio: ratio || "4/5" }} />;
  const r = ratio || ratioOf(m);
  const isVid = m.kind === "video";
  const src = isVid ? (m.has_poster ? mediaUrl(m, variant === "thumb" ? "thumb" : "preview") : "") : m.kind === "svg" ? mediaUrl(m, "original") : mediaUrl(m, variant);
  const srcSet = !isVid && m.kind === "image" ? `${mediaUrl(m, "thumb")} 800w, ${mediaUrl(m, "preview")} 2200w` : undefined;
  return (
    <div className={`relative overflow-hidden bg-surface ${className}`} style={{ aspectRatio: r }} onClick={onClick} data-cursor={cursor}>
      {!loaded && <div className="absolute inset-0 skeleton" />}
      {src ? (
        <img ref={imgRef} src={src} srcSet={srcSet} sizes={sizes || "(max-width: 768px) 100vw, 50vw"} alt={alt ?? (m.alt || m.title || "")}
          loading={eager ? "eager" : "lazy"} decoding="async" onLoad={() => setLoaded(true)}
          className={`absolute inset-0 w-full h-full transition-[opacity,transform] duration-700 ease-cine ${fit === "contain" ? "object-contain" : "object-cover"} ${loaded ? "opacity-100" : "opacity-0"}`} />
      ) : (
        <video src={`${mediaUrl(m, "original")}#t=0.5`} muted playsInline preload="metadata" onLoadedData={() => setLoaded(true)} className="absolute inset-0 w-full h-full object-cover" />
      )}
    </div>
  );
}

export function Thumb({ m, className = "" }) {
  const src = thumbUrl(m);
  if (!src) return <div className={`bg-surface ${className}`} />;
  return <img src={src} alt="" loading="lazy" className={`object-cover ${className}`} />;
}

export function resLabel(m) {
  if (!m?.width) return "";
  const r = m.width / m.height;
  const kind = r > 3.2 ? "Panoramic" : r > 2.2 ? "Ultra-wide" : r > 1.25 ? "Landscape" : r > 0.9 ? "Square" : r > 0.4 ? "Portrait" : "Extreme vertical";
  return `${m.width} × ${m.height} · ${kind}`;
}
