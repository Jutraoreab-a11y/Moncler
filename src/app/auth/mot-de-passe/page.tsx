"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, Logo } from "@/components/ui";

const input = "h-12 w-full rounded-2xl border border-paper/20 bg-paper/10 px-4 text-paper outline-none focus:border-peony focus:ring-4 focus:ring-peony/20";

/** Choix du mot de passe : après un achat (invitation par e-mail) ou un mot de passe oublié. */
export default function MotDePassePage() {
  const [step, setStep] = useState<"attente" | "saisie" | "expire">("attente");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const { supabaseBrowser } = await import("@/lib/supabase/browser");
      const auth = supabaseBrowser().auth;
      // L'invitation transmet la session dans l'ancre de l'adresse ; on l'efface aussitôt lue
      const h = new URLSearchParams(location.hash.slice(1));
      const access_token = h.get("access_token");
      const refresh_token = h.get("refresh_token");
      if (location.hash) history.replaceState(null, "", location.pathname);
      if (access_token && refresh_token) await auth.setSession({ access_token, refresh_token });
      const { data } = await auth.getUser();
      setStep(data.user ? "saisie" : "expire");
    })().catch(() => setStep("expire"));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { supabaseBrowser } = await import("@/lib/supabase/browser");
    const { error } = await supabaseBrowser().auth.updateUser({ password });
    if (!error) {
      location.assign("/compte");
      return;
    }
    setBusy(false);
    setError("Mot de passe refusé. Choisissez-en un autre, d'au moins 8 caractères.");
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-ink px-4 text-paper">
      <div className="w-full max-w-sm">
        <Logo tone="paper" />
        <h1 className="mt-8 font-display text-4xl">{step === "expire" ? "Ce lien a expiré" : "Choisissez votre mot de passe"}</h1>
        {step === "attente" && <p className="mt-4 text-paper/75">Vérification du lien…</p>}
        {step === "expire" && (
          <>
            <p className="mt-4 text-paper/75">Demandez un nouveau lien depuis la page de connexion, avec « Mot de passe oublié ».</p>
            <Link href="/connexion" className="mt-6 inline-block font-semibold underline underline-offset-4">Aller à la connexion</Link>
          </>
        )}
        {step === "saisie" && (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block text-sm font-semibold">
              Mot de passe (8 caractères minimum)
              <input type="password" required minLength={8} autoComplete="new-password" className={`${input} mt-2`} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            {error && <p role="alert" className="text-sm text-[#ff9ab3]">{error}</p>}
            <Button type="submit" className="w-full" size="lg" disabled={busy}>Enregistrer</Button>
          </form>
        )}
      </div>
    </main>
  );
}
