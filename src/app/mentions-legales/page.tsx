import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { legal, salesOpen } from "@/lib/server/legal";

export const metadata: Metadata = { title: "Mentions légales" };

export const dynamic = "force-dynamic";

export default function Mentions() {
  const l = legal();
  return (
    <LegalPage title="Mentions légales" updated="22 décembre 2026" complete={salesOpen()}>
      <section>
        <h2>Éditeur</h2>
        <p>{l.name ?? "Felor"}{l.address && `, ${l.address}`}{l.registration && `, ${l.registration}`}{l.vat && `, TVA ${l.vat}`}.{l.director && ` Directeur de la publication : ${l.director}.`}</p>
      </section>
      <section>
        <h2>Hébergement</h2>
        <p>Hetzner Online GmbH, Industriestr. 25, 91710 Gunzenhausen, Allemagne. Site et base de données sont hébergés dans l&apos;Union européenne.</p>
      </section>
      <section>
        <h2>Paiements</h2>
        <p>Les paiements et les versements aux fleuristes sont opérés par Stripe Payments Europe Ltd.</p>
      </section>
      <section>
        <h2>Contact</h2>
        <p>{[l.email, l.phone].filter(Boolean).join(" · ") || "Coordonnées publiées à l'ouverture des ventes."}</p>
      </section>
    </LegalPage>
  );
}
