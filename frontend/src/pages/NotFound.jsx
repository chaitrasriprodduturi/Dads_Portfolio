import { Link } from "react-router-dom";
import { useTitle } from "../lib/hooks";

export default function NotFound() {
  useTitle("Lost in space");
  return (
    <section className="mx min-h-[100svh] flex flex-col justify-center pt-24 pb-10" data-testid="not-found-page">
      <p className="meta text-mute">Error 404 — this space is still empty</p>
      <h1 className="h-display mt-6" style={{ fontSize: "clamp(6rem, 30vw, 28rem)" }}>
        <span className="mask"><span className="ch">4<span className="text-signal">0</span>4</span></span>
      </h1>
      <div className="grid grid-cols-12 gap-6 mt-8 items-end">
        <p className="col-span-12 md:col-span-6 font-serif italic" style={{ fontSize: "clamp(1.75rem, 3.5vw, 3rem)" }}>Not every pixel makes it to a public space.</p>
        <div className="col-span-12 md:col-span-6 flex md:justify-end gap-3">
          <Link to="/" className="btn btn-ghost" data-testid="404-home">Home</Link>
          <Link to="/work" className="btn btn-solid" data-testid="404-work">See the work ↗</Link>
        </div>
      </div>
    </section>
  );
}
