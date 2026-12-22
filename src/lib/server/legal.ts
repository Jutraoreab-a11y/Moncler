import "server-only";

const v = (k: string) => process.env[k]?.trim() || null;

/** Identité légale de l'éditeur, renseignée par variables (jamais inventée dans le code). */
export const legal = () => ({
  name: v("COMPANY_NAME"), // ex. « Felor SAS au capital de 1 000 € »
  address: v("COMPANY_ADDRESS"),
  registration: v("COMPANY_REGISTRATION"), // SIREN / RCS
  vat: v("COMPANY_VAT"), // facultatif (franchise en base)
  director: v("COMPANY_DIRECTOR"),
  email: v("COMPANY_EMAIL"),
  phone: v("COMPANY_PHONE"),
  mediator: v("COMPANY_MEDIATOR"),
});

/** Ventes ouvertes seulement si la loi le permet : vendeur identifié et médiateur désigné. */
export function salesOpen() {
  const l = legal();
  return !!(l.name && l.address && l.registration && l.director && l.email && l.phone && l.mediator);
}
