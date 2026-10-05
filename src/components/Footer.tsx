import { HelixMark } from "./Nav";

const COLUMNS = [
  { title: "Platform", links: ["Helixa Genome", "Helixa Twin", "Helixa Deliver", "Helixa Neuro"] },
  { title: "Company", links: ["About", "Clinical science", "Careers", "Press"] },
  { title: "Resources", links: ["Research", "Documentation", "Trust center", "Contact"] },
];

export default function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-line bg-bg/60 px-6 pt-20 backdrop-blur-sm md:px-12">
      <div className="mx-auto max-w-[1600px]">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <div className="flex items-center gap-2.5">
              <HelixMark className="size-7 text-ink" />
              <span className="text-[15px] font-semibold tracking-[0.22em]">HELIXA</span>
            </div>
            <p className="mt-6 max-w-sm text-[15px] leading-relaxed text-ink-2">
              Precision medicine, modelled from molecule to organ. Built with clinicians, for the patients who can&apos;t
              wait.
            </p>
          </div>
          {COLUMNS.map((col) => (
            <div key={col.title} className="md:col-span-2">
              <div className="eyebrow mb-5 text-[10px] text-ink-3">{col.title}</div>
              <ul className="space-y-3">
                {col.links.map((l) => (
                  <li key={l}>
                    <a href="#top" className="text-sm text-ink-2 transition-colors hover:text-ink">
                      {l}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div
          aria-hidden
          className="mt-24 select-none bg-gradient-to-b from-ink/90 to-ink/0 bg-clip-text text-center text-[23vw] font-semibold leading-[0.78] tracking-[-0.07em] text-transparent"
        >
          HELIXA
        </div>

        <div className="flex flex-col gap-3 border-t border-line py-6 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-3 md:flex-row md:items-center md:justify-between">
          <span>© 2026 Helixa</span>
          <span className="normal-case tracking-normal">
            Concept site. Helixa is a fictional company; product figures are illustrative and nothing here is medical
            advice.
          </span>
          <span className="flex gap-6">
            <a href="#top" className="hover:text-ink">
              Privacy
            </a>
            <a href="#top" className="hover:text-ink">
              Terms
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
