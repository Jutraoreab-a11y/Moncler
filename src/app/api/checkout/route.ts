/**
 * POST /api/checkout — Tunnel B2C → Stripe Checkout.
 *
 * Deux formules, deux abonnements Stripe distincts :
 *  - MONTHLY_RECURRING     : prix mensuel, sans engagement, 1 bouquet mensuel obligatoire
 *  - SPECIAL_EVENTS_CARNET : prix mensuel, engagement 12 mois (metadata + règle de résiliation),
 *                            dates clés uniquement, 1 par mois, 12 par an
 * Le contenu du tunnel est stocké dans checkout_drafts puis matérialisé par le webhook.
 */
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { fail, isDate, isEmail, num, route, text } from "@/lib/server/http";
import { carnetLineItem, referralCouponId, SITE_URL, stripe, subscriptionLineItem } from "@/lib/server/stripe";
import { salesOpen } from "@/lib/server/legal";
import { matchFlorist } from "@/lib/matching";
import { toFlorist, toRecipe } from "@/lib/server/mappers";
import { carnetIssues, carnetMonthlyCents, CARNET_EVENTS, monthlyOccasionIssues, PLAN_ORDER } from "@/lib/pricing";
import type { EventType, PlanId, PlanType } from "@/lib/types";

interface Body {
  planType: PlanType;
  planId: PlanId;
  customer: { firstName: string; email: string };
  recipient: { firstName: string; lastName: string; relation?: string; address: string; postalCode: string; city: string; lat: number; lng: number; phone: string; accessNotes?: string };
  referral?: string;
  schedules: { planId: PlanId; type: EventType; dayOfMonth?: number; date?: string; label: string; message: string; mode: "fixed" | "surprise"; modelId?: string; upgradeTo?: PlanId; extraStemId?: string; active?: boolean }[];
}

export const POST = route(async (req: Request) => {
  const body = (await req.json()) as Body;
  const planType: PlanType = body.planType === "SPECIAL_EVENTS_CARNET" ? "SPECIAL_EVENTS_CARNET" : "MONTHLY_RECURRING";
  const carnet = planType === "SPECIAL_EVENTS_CARNET";
  if (!salesOpen()) throw fail(409, "Les ventes ouvrent très bientôt. Laissez votre e-mail sur la page d'accueil pour être prévenu.");
  if (!isEmail(body?.customer?.email)) throw fail(400, "E-mail invalide");
  const email = body.customer.email.toLowerCase();
  const customer = { firstName: text(body.customer.firstName, "Votre prénom", 60), email };
  const r = body.recipient ?? ({} as Body["recipient"]);
  const recipient = {
    firstName: text(r.firstName, "Prénom du destinataire", 60),
    lastName: text(r.lastName, "Nom du destinataire", 60),
    relation: String(r.relation ?? "").slice(0, 40),
    address: text(r.address, "Adresse", 160, 4),
    postalCode: text(r.postalCode, "Code postal", 5, 5),
    city: text(r.city, "Ville", 80),
    lat: num(r.lat, "Adresse", 41, 52),
    lng: num(r.lng, "Adresse", -6, 10),
    phone: text(r.phone, "Téléphone", 20, 10),
    accessNotes: String(r.accessNotes ?? "").slice(0, 300),
  };
  if (!Array.isArray(body.schedules) || !body.schedules.length || body.schedules.length > 13) throw fail(400, "Choisissez entre une et douze dates");
  if (!PLAN_ORDER.includes(body.planId) || body.schedules.some((s) => !PLAN_ORDER.includes(s.planId))) throw fail(400, "Formule inconnue");
  if (body.schedules.some((s) => s.date !== undefined && !isDate(s.date))) throw fail(400, "Date invalide");
  if (body.schedules.some((s) => String(s.label ?? "").length > 80)) throw fail(400, "Libellé trop long");
  if (body.schedules.some((s) => String(s.message ?? "").length > 200)) throw fail(400, "Message trop long (200 caractères max)");
  // Mensuel : une seule gamme. Carnet : chaque date a sa propre taille.
  if (!carnet && body.schedules.some((s) => s.planId !== body.planId)) throw fail(400, "Toutes les dates suivent la gamme de l'abonnement");
  if (body.schedules.some((s) => s.upgradeTo && PLAN_ORDER.indexOf(s.upgradeTo) <= PLAN_ORDER.indexOf(s.planId))) throw fail(400, "Surclassement vers une gamme supérieure uniquement");

  // Règles de formule
  const monthlyCount = body.schedules.filter((s) => s.type === "monthly").length;
  if (carnet) {
    if (body.schedules.some((s) => !(CARNET_EVENTS as readonly string[]).includes(s.type))) throw fail(400, "Le Carnet ne contient que des dates clés");
    const issues = carnetIssues(body.schedules.map((s) => ({ ...s, active: true })));
    if (issues.length) throw fail(400, issues[0]);
  } else if (monthlyCount !== 1) {
    throw fail(400, "L'abonnement mensuel comprend exactement un bouquet mensuel");
  } else {
    // Une occasion remplace le bouquet de son mois : une seule par mois, 12 bouquets par an
    const issues = monthlyOccasionIssues(body.schedules.map((s) => ({ ...s, active: true })));
    if (issues.length) throw fail(400, issues[0]);
  }

  const db = supabaseAdmin();
  // Aucun paiement sans atelier capable de livrer cette adresse
  const { data: ateliers } = await db.from("florists").select("*, closures:florist_closures(*), strikes:florist_strikes(*), debits:florist_debits(*)").eq("active", true);
  if (!matchFlorist((ateliers ?? []).map(toFlorist), recipient)) throw fail(409, "Aucun atelier ne livre encore cette adresse. Laissez votre e-mail, on vous prévient dès l'ouverture.");

  const { data: catalogRows } = await db.from("flower_catalog_recipes").select("*");
  const catalog = (catalogRows ?? []).map(toRecipe);
  const recipe = catalogRows?.find((c) => c.plan_id === body.planId);
  if (!recipe) throw fail(400, "Formule inconnue");
  // Montant mensuel : prix de la gamme (Mensuel) ou somme des dates au prix abonné ÷ 12 (Carnet)
  const monthlyCents = carnet ? carnetMonthlyCents(body.schedules.map((x) => ({ ...x, active: true })), catalog) : recipe.price_cents;

  // Parrainage : code d'un abonné existant → −10 € sur le premier mois
  let referrerId: string | null = null;
  if (body.referral) {
    const { data: ref } = await db.from("users").select("id, email").eq("referral_code", String(body.referral).slice(0, 12).toUpperCase()).maybeSingle();
    if (ref && ref.email !== email) referrerId = ref.id;
  }

  // Mode fixe : le modèle doit exister, être actif et appartenir à la gamme livrée
  const fixed = body.schedules.filter((s) => s.mode === "fixed");
  if (fixed.some((s) => !s.modelId)) throw fail(400, "Choisissez un modèle ou passez en mode surprise");
  if (fixed.length) {
    const { data: ms } = await db.from("bouquet_models").select("id, plan_id, active").in("id", [...new Set(fixed.map((s) => s.modelId!))]);
    for (const s of fixed) {
      const m = ms?.find((x) => x.id === s.modelId);
      if (!m || !m.active || m.plan_id !== s.planId) throw fail(400, "Ce modèle n'est plus disponible dans cette gamme");
    }
  }

  // Adresse déjà cliente : la carte enregistrée n'est utilisable que par son titulaire connecté
  const { data: existing } = await db.from("users").select("id, stripe_customer_id").eq("email", email).maybeSingle();
  if (existing?.stripe_customer_id) {
    const { data: session } = await (await supabaseServer()).auth.getUser();
    if (session.user?.id !== existing.id) throw fail(401, "Connectez-vous à votre carnet pour ajouter un abonnement avec cette adresse.");
  }

  const { data: draft, error } = await db.from("checkout_drafts").insert({ email, payload: { planType, planId: body.planId, customer, recipient, schedules: body.schedules, monthlyCents, referrerId } }).select("id").single();
  if (error) throw error;

  const metadata = {
    kind: "b2c",
    draft_id: draft.id,
    plan_type: planType,
    plan_id: body.planId,
    commitment_period_months: carnet ? "12" : "0",
    monthly_cents: String(monthlyCents),
    ...(referrerId && { referrer_id: referrerId }),
  };
  const coupon = referrerId ? await referralCouponId() : null;

  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    locale: "fr",
    line_items: [
      carnet
        ? await carnetLineItem(monthlyCents)
        : await subscriptionLineItem(planType, body.planId, recipe.name.replace("Le ", ""), recipe.price_cents),
    ],
    metadata,
    subscription_data: {
      metadata,
      description: carnet ? "Carnet Occasions Clés — engagement 12 mois" : "Abonnement mensuel sans engagement",
    },
    // La carte est conservée pour les suppléments prélevés à J-3
    payment_method_collection: "always",
    ...(coupon ? { discounts: [{ coupon }] } : { allow_promotion_codes: true }),
    // CGV acceptées dans le tunnel et rappelées ici (URL des CGV configurée dans le dashboard Stripe)
    consent_collection: { terms_of_service: "required" as const },
    custom_text: {
      terms_of_service_acceptance: {
        message: carnet
          ? `J'accepte un engagement de 12 mois (${((monthlyCents * 12) / 100).toFixed(2).replace(".", ",")} € au total), puis sans engagement. Rétractation possible 14 jours tant qu'aucun bouquet n'est parti.`
          : "Sans engagement. Rétractation possible 14 jours tant qu'aucun bouquet n'est parti.",
      },
    },
    success_url: `${SITE_URL}/compte?bienvenue=1`,
    cancel_url: `${SITE_URL}/abonnement?offre=${carnet ? "carnet" : "mensuel"}&formule=${body.planId}`,
    ...(existing?.stripe_customer_id ? { customer: existing.stripe_customer_id } : { customer_email: email }),
  });

  return { url: session.url };
}, { perMinute: 10 });
