"use client";

import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AddressInput } from "@/components/address-input";
import { Bouquet } from "@/components/bloom";
import { Button, Field, inputCls, Logo } from "@/components/ui";
import { euros, FREE_ORDER_LIMIT, PRO_PRICE_CENTS } from "@/lib/catalog";
import { api, isDemo } from "@/lib/api-client";
import { useStore } from "@/lib/store";
import type { DeliveryMode } from "@/lib/types";

const DRAFT = "felor_atelier";

export default function RejoindrePage() {
  const { state, dispatch } = useStore();
  const router = useRouter();
  const [f, setF] = useState({ shopName: "", ownerName: "", email: "", phone: "", address: "", city: "", lat: 0, lng: 0, radiusKm: 6, deliveryMode: "uber_direct" as DeliveryMode });
  const ok = f.shopName && f.ownerName && /\S+@\S+/.test(f.email) && f.address && (isDemo || (f.lat !== 0 && f.phone.length >= 10));

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const signedIn = isDemo || !!state.customer.email;

  // Saisie conservée pendant la création du compte
  useEffect(() => {
    const saved = sessionStorage.getItem(DRAFT);
    if (saved) setF((x) => ({ ...x, ...JSON.parse(saved) }));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const florist = {
        id: `f_${Date.now().toString(36)}`,
        shopName: f.shopName,
        ownerName: f.ownerName,
        address: f.address,
        city: f.city || "Paris",
        lat: f.lat || 48.8606,
        lng: f.lng || 2.3522,
        radiusKm: f.radiusKm,
        deliveryMode: f.deliveryMode,
        completedOrders: 0,
        saasPlan: "free" as const,
        stripeConnected: false,
        active: true,
        phone: f.phone || undefined,
    };
    if (isDemo) {
      dispatch({ type: "addFlorist", florist });
      router.push("/pro");
      return;
    }
    sessionStorage.setItem(DRAFT, JSON.stringify(f));
    if (!signedIn) {
      location.assign("/connexion?next=/pro/rejoindre");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.sync({ type: "addFlorist", florist });
      sessionStorage.removeItem(DRAFT);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Inscription impossible pour le moment.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <main className="grid min-h-dvh place-items-center bg-ink px-6 text-paper">
        <div className="max-w-md">
          <Logo tone="paper" />
          <h1 className="mt-8 font-display text-5xl">Demande reçue.</h1>
          <p className="mt-4 text-paper/75">Notre équipe vérifie chaque atelier avant de lui confier des adresses de clients. Vous recevrez un e-mail dès la validation.</p>
          <a href="/pro/boutique" className="mt-6 inline-block rounded-full bg-paper px-5 py-2.5 font-semibold text-ink">Préparer ma boutique</a>
        </div>
      </main>
    );
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden flex-col justify-between bg-ink p-10 text-paper lg:flex">
        <Logo tone="paper" />
        <div>
          <div className="w-56"><Bouquet palette={["#e23f6b", "#f4b73f", "#fbe3e8", "#7aa37f"]} seed={4} count={7} wrap="#f7e6ea" /></div>
          <h1 className="mt-8 font-display text-6xl leading-[1.02]">Votre atelier, plein toute l&apos;année.</h1>
          <ul className="mt-8 space-y-3 text-paper/80">
            <li>{FREE_ORDER_LIMIT} premières commandes sans abonnement</li>
            <li>Puis {euros(PRO_PRICE_CENTS)} par mois, sans commission sur vos bouquets</li>
            <li>Commandes visibles sept jours à l&apos;avance</li>
            <li>Coursiers déclenchés automatiquement</li>
          </ul>
        </div>
        <p className="text-sm text-paper/50">Paris et petite couronne.</p>
      </aside>

      <main className="px-4 py-10 sm:px-10">
        <div className="lg:hidden"><Logo /></div>
        <form onSubmit={submit} className="mx-auto mt-6 max-w-lg space-y-5 lg:mt-16">
          <h2 className="font-display text-5xl">Rejoindre Felor Pro</h2>
          <p className="text-ink-soft">Trois minutes. Notre équipe valide chaque atelier, puis vos premières commandes arrivent.</p>
          <Field label="Nom de l'atelier"><input className={inputCls} value={f.shopName} onChange={(e) => setF({ ...f, shopName: e.target.value })} placeholder="Atelier Pétale" /></Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Votre nom"><input className={inputCls} value={f.ownerName} onChange={(e) => setF({ ...f, ownerName: e.target.value })} /></Field>
            <Field label="E-mail professionnel"><input type="email" className={inputCls} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          </div>
          <Field label="Mobile de l'atelier" hint="Pour les alertes de commande. Jamais communiqué aux clients."><input type="tel" autoComplete="tel" className={inputCls} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="06 12 34 56 78" /></Field>
          <Field label="Adresse de la boutique" hint="Choisissez l'adresse dans la liste proposée.">
            <AddressInput value={f.address} onChange={(v) => setF((x) => ({ ...x, address: v }))} onPick={(h) => setF((x) => ({ ...x, address: h.street, city: `${h.postalCode} ${h.city}`, lat: h.lat, lng: h.lng }))} />
          </Field>
          <Field label={`Rayon de livraison : ${f.radiusKm} km`}>
            <input type="range" min={2} max={10} value={f.radiusKm} onChange={(e) => setF({ ...f, radiusKm: +e.target.value })} className="w-full accent-[#e23f6b]" />
          </Field>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Qui livre ?</legend>
            <div className="grid grid-cols-3 gap-2">
              {([["own", "Moi"], ["uber_direct", "Uber Direct"], ["stuart", "Stuart"]] as const).map(([id, l]) => (
                <button type="button" key={id} aria-pressed={f.deliveryMode === id} onClick={() => setF({ ...f, deliveryMode: id })} className={clsx("rounded-xl border-2 px-3 py-3 text-sm font-semibold", f.deliveryMode === id ? "border-peony bg-card" : "border-line")}>
                  {l}
                </button>
              ))}
            </div>
          </fieldset>
          {error && <p role="alert" className="text-sm text-peony-deep">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={!ok || busy}>{signedIn ? "Envoyer ma demande" : "Continuer et créer mon compte"}</Button>
          <p className="text-center text-xs text-ink-soft">Vous connecterez votre IBAN via Stripe à l&apos;étape suivante.</p>
        </form>
      </main>
    </div>
  );
}
