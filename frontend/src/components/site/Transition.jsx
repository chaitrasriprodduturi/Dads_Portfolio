import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { motion, AnimatePresence, useMotionValue, useSpring } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { isFinePointer, prefersReduced } from "../../lib/hooks";

const TCtx = createContext({ go: () => {}, expand: () => {} });
export const useTransition = () => useContext(TCtx);

export function TransitionProvider({ children }) {
  const navigate = useNavigate();
  const [curtain, setCurtain] = useState(null);
  const [clone, setClone] = useState(null);

  const go = useCallback((path, origin, label) => {
    if (prefersReduced()) return navigate(path);
    setCurtain({ path, x: origin?.x ?? window.innerWidth / 2, y: origin?.y ?? window.innerHeight / 2, label, phase: "in" });
  }, [navigate]);

  const expand = useCallback((path, imgEl) => {
    if (!imgEl || prefersReduced()) return navigate(path);
    const r = imgEl.getBoundingClientRect();
    setClone({ src: imgEl.currentSrc || imgEl.src, r, path });
  }, [navigate]);

  return (
    <TCtx.Provider value={{ go, expand }}>
      {children}
      <AnimatePresence>
        {curtain && (
          <motion.div key="curtain" className="fixed inset-0 z-[80] bg-signal text-white grid place-items-center pointer-events-none"
            initial={{ clipPath: `circle(0px at ${curtain.x}px ${curtain.y}px)` }}
            animate={{ clipPath: `circle(150% at ${curtain.x}px ${curtain.y}px)` }}
            exit={{ clipPath: "inset(0 0 100% 0)", transition: { duration: 0.7, ease: [0.76, 0, 0.24, 1] } }}
            transition={{ duration: 0.75, ease: [0.76, 0, 0.24, 1] }}
            onAnimationComplete={() => { if (curtain.phase === "in") { navigate(curtain.path); window.scrollTo(0, 0); setCurtain((c) => c && { ...c, phase: "out" }); setTimeout(() => setCurtain(null), 120); } }}>
            {curtain.label && <span className="font-display font-semibold tracking-[-0.05em]" style={{ fontSize: "clamp(3rem, 12vw, 12rem)" }}>{curtain.label}</span>}
          </motion.div>
        )}
        {clone && (
          <motion.img key="clone" src={clone.src} alt="" className="fixed z-[80] object-cover pointer-events-none"
            initial={{ top: clone.r.top, left: clone.r.left, width: clone.r.width, height: clone.r.height }}
            animate={{ top: 0, left: 0, width: window.innerWidth, height: window.innerHeight * 0.72, opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.5 } }}
            transition={{ duration: 0.7, ease: [0.76, 0, 0.24, 1] }}
            onAnimationComplete={() => { navigate(clone.path); window.scrollTo(0, 0); setTimeout(() => setClone(null), 250); }} />
        )}
      </AnimatePresence>
    </TCtx.Provider>
  );
}

export function Cursor() {
  const [label, setLabel] = useState("");
  const [on] = useState(() => isFinePointer() && !prefersReduced());
  const x = useMotionValue(-100), y = useMotionValue(-100);
  const sx = useSpring(x, { stiffness: 500, damping: 40, mass: 0.5 }), sy = useSpring(y, { stiffness: 500, damping: 40, mass: 0.5 });
  useEffect(() => {
    if (!on) return undefined;
    const move = (e) => {
      x.set(e.clientX); y.set(e.clientY);
      const el = e.target?.closest?.("[data-cursor]");
      setLabel(el ? el.getAttribute("data-cursor") : "");
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [on, x, y]);
  if (!on) return null;
  return (
    <motion.div aria-hidden className="fixed top-0 left-0 z-[95] pointer-events-none" style={{ x: sx, y: sy }}>
      <motion.div className="-translate-x-1/2 -translate-y-1/2 bg-signal text-white rounded-full grid place-items-center meta !text-[11px]"
        animate={{ width: label ? 58 : 0, height: label ? 58 : 0, opacity: label ? 1 : 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
        {label && <span>{label}</span>}
      </motion.div>
    </motion.div>
  );
}
