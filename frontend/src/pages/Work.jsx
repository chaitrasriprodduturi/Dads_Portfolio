import { useProjects, useSite } from "../lib/api";
import { useTitle } from "../lib/hooks";
import { SiteFooter } from "../components/site/Bits";
import { Browser } from "../components/work/Browser";

export default function Work() {
  const { categories } = useSite();
  const { projects, media, loading } = useProjects();
  useTitle("The Work", "Explore branding, posters, social campaigns, packaging, print, DOOH, 3D anamorphic, motion and video work by Nithish Prodduturi.");
  return (
    <div data-testid="work-page">
      <header className="mx pt-28 md:pt-32 pb-6 md:pb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <h1 className="h-display" style={{ fontSize: "clamp(3rem, 7.2vw, 6.75rem)" }} data-testid="page-title">
          <span className="mask"><span className="ch" style={{ animationDelay: ".05s" }}>The Work<span className="text-signal">.</span></span></span>
        </h1>
        <div className="md:text-right fade-up" style={{ animationDelay: ".2s" }}>
          <p className="font-serif italic leading-tight" style={{ fontSize: "clamp(1.35rem, 2.2vw, 2rem)" }}>Different mediums. One creative perspective.</p>
          <p className="meta text-mute mt-1">{loading ? "Loading work" : `${projects.length} projects across print, screen and public space`}</p>
        </div>
      </header>
      <Browser projects={projects} media={media} categories={categories} loading={loading} />
      <SiteFooter />
    </div>
  );
}
