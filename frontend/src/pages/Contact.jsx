import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { api, errMsg, telHref, useSite, waHref } from "../lib/api";
import { useTitle } from "../lib/hooks";
import { CopyEmail, Magnetic, SiteFooter, SocialLinks } from "../components/site/Bits";

const TYPES = ["Freelance project", "Full-time opportunity", "Collaboration", "General enquiry"];
const SERVICES = ["Branding & Identity", "Advertising & Communication", "Motion Graphics & Video Editing", "DOOH & 3D Anamorphic", "Print & Packaging", "Digital & Visual Design"];
const BUDGETS = ["", "Under ₹25,000", "₹25,000 – ₹1,00,000", "₹1,00,000 – ₹3,00,000", "₹3,00,000+", "Let’s discuss"];

export default function Contact() {
  const { site } = useSite();
  const [sp] = useSearchParams();
  useTitle("Contact", "Start a project, an interview or a collaboration with Nithish Prodduturi.");
  const started = useRef(Date.now());
  const [f, setF] = useState({ name: "", email: "", company: "", position: "", work_location: "", enquiry_type: TYPES.includes(sp.get("type")) ? sp.get("type") : "Freelance project", project_type: sp.get("service") || sp.get("project") || "", budget: "", description: "", timeline: "", website: "" });
  const isProject = ["Freelance project", "Collaboration"].includes(f.enquiry_type);
  const isJob = f.enquiry_type === "Full-time opportunity";
  const [errs, setErrs] = useState({});
  const [state, setState] = useState("idle");
  const [msg, setMsg] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const validate = () => {
    const e = {};
    if (f.name.trim().length < 2) e.name = "Please share your name";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) e.email = "A valid email, please";
    if (f.description.trim().length < 10) e.description = "A few more words, please (10+ characters)";
    if (isJob && !f.company.trim()) e.company = "Which company is hiring?";
    setErrs(e);
    return !Object.keys(e).length;
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setState("sending");
    try { await api.post("/enquiries", { ...f, ...(isProject ? { company: "", position: "", work_location: "" } : isJob ? { budget: "", timeline: "", project_type: "" } : { company: "", position: "", work_location: "", budget: "", timeline: "", project_type: "" }), elapsed_ms: Date.now() - started.current }); setState("done"); }
    catch (x) { setState("error"); setMsg(errMsg(x)); }
  };
  const F = ({ k, label, type = "text", req, children }) => ( // called as a function, not a component
    <label className="block">
      <span className="text-[14px] font-medium text-mute">{label}{req && <span className="text-signal"> *</span>}</span>
      {children || <input type={type} value={f[k]} onChange={set(k)} className="field" data-testid={`contact-${k}`} aria-invalid={!!errs[k]} />}
      {errs[k] && <span className="text-[13px] text-[#d33] mt-1 block" role="alert">{errs[k]}</span>}
    </label>
  );
  return (
    <div data-testid="contact-page">
      <section className="mx pt-32 md:pt-40 pb-16">
        <p className="meta text-mute mb-8">(04) Contact</p>
        <h1 className="h-page">
          <span className="mask"><span className="ch">Have something</span></span>
          <span className="mask"><span className="ch" style={{ animationDelay: ".1s" }}>in mind?</span></span>
        </h1>
        <p className="font-serif italic mt-4 max-w-[22ch] leading-[1.05]" style={{ fontSize: "clamp(2rem, 4.6vw, 4.25rem)" }}>Let’s create something worth remembering<span className="text-signal not-italic">.</span></p>
      </section>
      <section className="mx grid grid-cols-12 gap-x-6 gap-y-14 pb-10">
        <aside className="col-span-12 lg:col-span-4 space-y-8">
          <div><p className="meta text-mute">Name</p><p className="text-xl mt-1">{site.full_name}</p><p className="text-mute">Hyderabad, India</p></div>
          <div><p className="meta text-mute">Email</p><CopyEmail className="text-xl mt-1" /></div>
          <div><p className="meta text-mute">Phone</p><a href={telHref(site.phone)} className="text-xl ulink" data-testid="contact-call">{site.phone}</a></div>
          <div><p className="meta text-mute">WhatsApp</p><a href={waHref(site.whatsapp)} target="_blank" rel="noreferrer" className="text-xl ulink" data-testid="contact-whatsapp-number">{site.whatsapp}</a></div>
          <div className="flex flex-wrap gap-3">
            <Magnetic><a href={waHref(site.whatsapp, "Hi Nithish, I'd like to discuss a project.")} target="_blank" rel="noreferrer" className="btn btn-solid" data-testid="contact-whatsapp-btn">WhatsApp enquiry ↗</a></Magnetic>
            <Magnetic><a href={telHref(site.phone)} className="btn btn-ghost" data-testid="contact-call-btn">Call</a></Magnetic>
          </div>
          <SocialLinks withContact={false} className="meta" />
        </aside>
        <div className="col-span-12 lg:col-span-7 lg:col-start-6">
          {state === "done" ? (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="border-t border-ink pt-10" data-testid="contact-success">
              <p className="font-display font-semibold tracking-[-0.04em] text-5xl md:text-6xl">Message received<span className="text-signal">.</span></p>
              <p className="text-lg text-mute mt-4 max-w-lg">Thank you, {f.name.split(" ")[0]}. I usually reply within a working day. For anything urgent, WhatsApp is fastest.</p>
            </motion.div>
          ) : (
            <form onSubmit={submit} noValidate className="grid sm:grid-cols-2 gap-x-8 gap-y-8" data-testid="contact-form">
              {F({ k: "name", label: "Full name", req: true })}{F({ k: "email", label: "Email address", type: "email", req: true })}
              <div className="sm:col-span-2">{F({ k: "enquiry_type", label: "I’m getting in touch about", children: (
                <div className="flex flex-wrap gap-2 mt-3" role="radiogroup">{TYPES.map((t) => <button type="button" key={t} role="radio" aria-checked={f.enquiry_type === t} onClick={() => setF({ ...f, enquiry_type: t })} className={`px-4 py-2 text-[14px] font-medium border transition-colors ${f.enquiry_type === t ? "bg-ink text-paper border-ink" : "border-line hover:border-ink"}`} data-testid={`enquiry-type-${t.split(" ")[0].toLowerCase()}`}>{t}</button>)}</div>
              ) })}</div>
              {isProject && F({ k: "project_type", label: "Service", children: <select value={f.project_type} onChange={set("project_type")} className="field" data-testid="contact-project_type"><option value="">Choose a service</option>{[...new Set([...SERVICES, f.project_type].filter(Boolean))].map((s) => <option key={s}>{s}</option>)}</select> })}
              {isProject && F({ k: "budget", label: "Budget range (optional)", children: <select value={f.budget} onChange={set("budget")} className="field" data-testid="contact-budget">{BUDGETS.map((b) => <option key={b} value={b}>{b || "Prefer not to say"}</option>)}</select> })}
              {isProject && <div className="sm:col-span-2">{F({ k: "timeline", label: "Expected timeline" })}</div>}
              {isJob && F({ k: "company", label: "Company", req: true })}
              {isJob && F({ k: "position", label: "Position" })}
              {isJob && <div className="sm:col-span-2">{F({ k: "work_location", label: "Work location" })}</div>}
              <div className="sm:col-span-2">{F({ k: "description", label: isProject ? "Project requirements" : "Message", req: true, children: <textarea rows={5} value={f.description} onChange={set("description")} className="field resize-none" data-testid="contact-description" /> })}</div>
              <input type="text" name="website" value={f.website} onChange={set("website")} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
              <div className="sm:col-span-2 flex flex-wrap items-center gap-6">
                <Magnetic><button disabled={state === "sending"} className="btn btn-solid" data-testid="contact-submit">{state === "sending" ? "Sending…" : "Send enquiry ↗"}</button></Magnetic>
                {state === "error" && <p className="text-[#d33] text-sm" role="alert" data-testid="contact-error">{msg} — or email directly.</p>}
              </div>
            </form>
          )}
        </div>
      </section>
      <SiteFooter cta={false} />
    </div>
  );
}
