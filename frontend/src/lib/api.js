import axios from "axios";
import { createContext, useContext, useEffect, useState } from "react";

export const BASE = process.env.REACT_APP_BACKEND_URL || "";
export const api = axios.create({ baseURL: `${BASE}/api`, withCredentials: true });

export const mediaUrl = (m, variant = "preview") => (m?.id ? `${BASE}/api/media/${m.id}/${variant}?v=${m.v || 1}` : "");
export const thumbUrl = (m) => (!m ? "" : m.kind === "video" && !m.has_poster ? "" : mediaUrl(m, "thumb"));
export const pageUrl = (m, i, size = "md") => mediaUrl(m, `p${i}_${size}`);
export const ratioOf = (m) => (m?.width && m?.height ? m.width / m.height : 4 / 5);
export const errMsg = (e) => {
  const d = e?.response?.data?.detail;
  return typeof d === "string" ? d : Array.isArray(d) ? d.map((x) => x.msg).join(", ") : e?.message || "Something went wrong";
};

export const FALLBACK = {
  full_name: "Nithish Prodduturi", title: "Multidisciplinary Visual Designer", location: "Hyderabad, Telangana, India",
  phone: "+91 99127 27302", whatsapp: "+91 99127 27302", email: "Nithishprodduturi@gmail.com", socials: {},
  availability: { enabled: true, label: "Available for freelance & full-time roles" },
  home: { first: "NITHISH", last: "PRODDUTURI", tagline: "From pixels to public spaces.", roles: "Graphic Designer · Motion Designer · Video Editor", location_line: "Based in Hyderabad, India.", weight: 600 },
  about: { headline: "Behind the pixels.", intro: [] }, experience_list: [], education: [], clients: [], software: [], competencies: [],
  recruiter: { overview: "", project_ids: [] }, nav: [], media: {}, footer: {}, accent: "#FF4D00",
};

export const telHref = (p) => `tel:${(p || "").replace(/[^\d+]/g, "")}`;
export const waHref = (p, text) => `https://wa.me/${(p || "").replace(/\D/g, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

const SiteCtx = createContext({ site: FALLBACK, categories: [], reload: () => {} });

export function SiteProvider({ children }) {
  const [site, setSite] = useState(FALLBACK);
  const [categories, setCategories] = useState([]);
  const reload = () => {
    api.get("/settings").then((r) => setSite({ ...FALLBACK, ...(r.data || {}) })).catch(() => {});
    api.get("/categories").then((r) => setCategories(Array.isArray(r.data) ? r.data : [])).catch(() => {});
  };
  useEffect(() => { reload(); }, []);
  useEffect(() => {
    if (site.accent) document.documentElement.style.setProperty("--accent", site.accent);
    const fav = site.favicon_media_id && site.media?.[site.favicon_media_id];
    if (fav) { const l = document.querySelector("link[rel='icon']"); if (l) { l.href = mediaUrl(fav, fav.kind === "svg" ? "original" : "thumb"); l.type = ""; } }
  }, [site]);
  return <SiteCtx.Provider value={{ site, categories, reload }}>{children}</SiteCtx.Provider>;
}
export const useSite = () => useContext(SiteCtx);

export function useProjects() {
  const [state, setState] = useState({ projects: [], media: {}, loading: true });
  useEffect(() => {
    let live = true;
    api.get("/projects").then((r) => live && setState({ projects: r.data?.projects || [], media: r.data?.media || {}, loading: false }))
      .catch(() => live && setState((s) => ({ ...s, loading: false })));
    return () => { live = false; };
  }, []);
  return state;
}
