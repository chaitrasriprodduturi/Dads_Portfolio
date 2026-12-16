import { useEffect, useRef, useState } from "react";
import { Maximize, Pause, PictureInPicture2, Play, Volume2, VolumeX } from "lucide-react";
import { mediaUrl } from "../../lib/api";

const fmt = (s) => (isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");

export function embedUrl(url) {
  if (!url) return null;
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&modestbranding=1`;
  const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}?dnt=1`;
  return null;
}

export function VideoPlayer({ m, poster, url, className = "", dark }) {
  const v = useRef(null);
  const wrap = useRef(null);
  const [st, setSt] = useState({ playing: false, t: 0, d: 0, muted: false, vol: 1, rate: 1, buf: 0 });
  const embed = embedUrl(url);
  useEffect(() => {
    const el = v.current;
    if (!el) return undefined;
    const up = () => setSt((s) => ({ ...s, playing: !el.paused, t: el.currentTime, d: el.duration || 0, muted: el.muted, vol: el.volume, rate: el.playbackRate, buf: el.buffered.length ? el.buffered.end(el.buffered.length - 1) : 0 }));
    const evs = ["play", "pause", "timeupdate", "loadedmetadata", "volumechange", "ratechange", "progress"];
    evs.forEach((e) => el.addEventListener(e, up));
    const onPlay = () => document.querySelectorAll("video").forEach((o) => { if (o !== el && !o.muted) o.pause(); });
    el.addEventListener("play", onPlay);
    return () => { evs.forEach((e) => el.removeEventListener(e, up)); el.removeEventListener("play", onPlay); };
  }, [m?.id]);
  if (embed) {
    return <div className={`relative w-full bg-black ${className}`} style={{ aspectRatio: "16/9" }}><iframe src={embed} title="Video" className="absolute inset-0 w-full h-full" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen loading="lazy" /></div>;
  }
  if (!m) return null;
  const el = () => v.current;
  const toggle = () => (el().paused ? el().play() : el().pause());
  const fs = () => (document.fullscreenElement ? document.exitFullscreen() : wrap.current?.requestFullscreen?.());
  const pip = () => (document.pictureInPictureElement ? document.exitPictureInPicture() : el().requestPictureInPicture?.());
  const onKey = (e) => {
    const k = e.key.toLowerCase();
    if (k === " " || k === "k") { e.preventDefault(); toggle(); }
    if (k === "arrowright" || k === "l") el().currentTime += k === "l" ? 10 : 5;
    if (k === "arrowleft" || k === "j") el().currentTime -= k === "j" ? 10 : 5;
    if (k === "m") el().muted = !el().muted;
    if (k === "f") fs();
  };
  const ratio = m.width && m.height ? m.width / m.height : 16 / 9;
  const vertical = ratio < 1;
  return (
    <div ref={wrap} tabIndex={0} onKeyDown={onKey} className={`group relative bg-black outline-none mx-auto ${className}`} style={{ aspectRatio: ratio, maxHeight: "85vh", width: vertical ? "auto" : "100%", height: vertical ? "85vh" : "auto", maxWidth: "100%" }} data-testid="video-player">
      <video ref={v} src={mediaUrl(m, "original")} poster={poster || (m.has_poster ? mediaUrl(m, "preview") : undefined)} playsInline preload="metadata" onClick={toggle} className="absolute inset-0 w-full h-full object-contain" data-cursor={st.playing ? "Pause" : "Play"} />
      {!st.playing && (
        <button onClick={toggle} className="absolute inset-0 m-auto w-20 h-20 rounded-full bg-signal text-white grid place-items-center transition-transform duration-500 hover:scale-110" aria-label="Play video" data-testid="video-play-btn"><Play size={26} fill="currentColor" /></button>
      )}
      <div className={`absolute inset-x-0 bottom-0 p-3 sm:p-4 bg-gradient-to-t from-black/80 to-transparent text-white transition-opacity duration-300 ${st.playing ? "opacity-0 group-hover:opacity-100 focus-within:opacity-100" : "opacity-100"}`}>
        <input type="range" min={0} max={st.d || 0} step="0.05" value={st.t} onChange={(e) => { el().currentTime = Number(e.target.value); }} aria-label="Seek" className="w-full accent-[#FF4D00] h-1 cursor-pointer" data-testid="video-scrub" />
        <div className="flex items-center gap-3 mt-2 meta !text-[11px]">
          <button onClick={toggle} aria-label={st.playing ? "Pause" : "Play"} data-testid="video-toggle">{st.playing ? <Pause size={16} /> : <Play size={16} />}</button>
          <span className="tnum">{fmt(st.t)} / {fmt(st.d)}</span>
          <button onClick={() => { el().muted = !el().muted; }} aria-label="Mute" className="ml-auto">{st.muted || st.vol === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
          <input type="range" min={0} max={1} step="0.05" value={st.muted ? 0 : st.vol} onChange={(e) => { el().volume = Number(e.target.value); el().muted = false; }} aria-label="Volume" className="w-16 sm:w-20 accent-[#FF4D00] hidden sm:block" />
          <select value={st.rate} onChange={(e) => { el().playbackRate = Number(e.target.value); }} aria-label="Playback speed" className="bg-transparent border border-white/30 px-1 py-0.5" data-testid="video-speed">
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => <option key={r} value={r} className="text-black">{r}×</option>)}
          </select>
          {document.pictureInPictureEnabled && <button onClick={pip} aria-label="Picture in picture"><PictureInPicture2 size={16} /></button>}
          <button onClick={fs} aria-label="Full screen" data-testid="video-fullscreen"><Maximize size={15} /></button>
        </div>
      </div>
    </div>
  );
}

export function HoverVideo({ m, className = "" }) {
  const v = useRef(null);
  return (
    <div className={`relative overflow-hidden bg-black ${className}`} style={{ aspectRatio: m?.width ? m.width / m.height : 16 / 9 }}
      onMouseEnter={() => { document.querySelectorAll("video[data-hover]").forEach((o) => o !== v.current && o.pause()); v.current?.play().catch(() => {}); }}
      onMouseLeave={() => { if (v.current) { v.current.pause(); } }} data-cursor="Play">
      <video ref={v} data-hover src={mediaUrl(m, "original")} poster={m?.has_poster ? mediaUrl(m, "thumb") : undefined} muted loop playsInline preload="none" className="absolute inset-0 w-full h-full object-cover" />
    </div>
  );
}
