import { mediaUrl, useSite } from "../../lib/api";

export function Monogram({ size = 34, className = "" }) {
  const { site } = useSite();
  const logo = site.logo_media_id && site.media?.[site.logo_media_id];
  if (logo) return <img src={mediaUrl(logo, logo.kind === "svg" ? "original" : "thumb")} alt="Nithish Prodduturi" style={{ height: size }} className={className} />;
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={className} aria-label="NP monogram" role="img">
      <g fill="currentColor">
        <path d="M7 9h5v30H7z" /><path d="M7 9h5l14 30h-5z" /><path d="M21 9h5v30h-5z" />
        <path d="M26 9h6a8.5 8.5 0 0 1 0 17h-6v-4.6h6a3.9 3.9 0 0 0 0-7.8h-6z" />
      </g>
      <rect x="35" y="33" width="6" height="6" fill="var(--accent)" className="np-dot" />
    </svg>
  );
}
