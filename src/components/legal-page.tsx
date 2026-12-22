import { SiteFooter, SiteNav } from "./site-nav";

/** Mise en page des pages juridiques (texte long, lisible). */
export function LegalPage({ title, updated, complete, children }: { title: string; updated: string; complete: boolean; children: React.ReactNode }) {
  return (
    <>
      <SiteNav />
      <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        {!complete && <p className="mb-8 rounded-2xl bg-ink px-4 py-3 text-sm text-paper">Les ventes ne sont pas encore ouvertes. L&apos;identité complète du vendeur sera publiée ici avant la première commande.</p>}
        <h1 className=" font-display text-5xl">{title}</h1>
        <p className="mt-2 text-sm text-ink-soft">Dernière mise à jour : {updated}</p>
        <div className="legal mt-10 space-y-8 text-[16px] leading-relaxed [&_h2]:font-display [&_h2]:text-3xl [&_li]:ml-5 [&_li]:list-disc [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:space-y-1.5">
          {children}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
