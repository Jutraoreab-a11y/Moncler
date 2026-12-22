"use client";

import Link from "next/link";
import { useState } from "react";
import { Bouquet } from "@/components/bloom";
import { Button, Field, inputCls, Logo } from "@/components/ui";
import { isDemo } from "@/lib/api-client";

export default function ConnexionPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const nextPath = () => {
    const next = new URLSearchParams(location.search).get("next") ?? "/compte";
    return /^\/(?![\/\\])/.test(next) ? next : "/compte";
  };

  async function withGoogle() {
    setError("");
    setBusy(true);
    const { supabaseBrowser } = await import("@/lib/supabase/browser");
    const { error } = await supabaseBrowser().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(nextPath())}` },
    });
    if (error) {
      setBusy(false);
      setError("Connexion impossible pour le moment. Réessayez.");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const { supabaseBrowser } = await import("@/lib/supabase/browser");
    const auth = supabaseBrowser().auth;
    const { error } = creating ? await auth.signUp({ email, password }) : await auth.signInWithPassword({ email, password });
    if (!error) {
      location.assign(nextPath());
      return;
    }
    setBusy(false);
    if (error.code === "user_already_exists") setError("Un compte existe déjà avec cette adresse. Connectez-vous, ou passez par Google.");
    else if (error.code === "invalid_credentials") setError("E-mail ou mot de passe incorrect.");
    else setError(creating ? "Création impossible. Vérifiez l'adresse et le mot de passe." : "Connexion impossible pour le moment. Réessayez.");
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm text-center">
        <Logo />
        <div className="mx-auto mt-8 w-28"><Bouquet palette={["#e23f6b", "#f4b73f", "#fbe3e8"]} seed={9} count={5} /></div>
        <h1 className="mt-4 font-display text-4xl">{creating ? "Créer un compte" : "Se connecter"}</h1>
        {isDemo ? (
          <div className="mt-6 space-y-2">
            <p className="text-ink-soft">Mode démo : choisissez un espace.</p>
            {[["/compte", "Espace abonné"], ["/pro", "Espace fleuriste"], ["/admin", "Administration"]].map(([h, l]) => (
              <Link key={h} href={h} className="block rounded-2xl border border-line bg-card px-4 py-3 font-semibold hover:border-ink/40">{l}</Link>
            ))}
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4 text-left">
            <Button type="button" variant="outline" className="w-full" size="lg" onClick={withGoogle} disabled={busy}>
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.5 13.7 17.8 9.5 24 9.5z" />
                <path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z" />
                <path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.8 24c0-1.6.3-3.1.8-4.6l-8-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.2z" />
                <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z" />
              </svg>
              Continuer avec Google
            </Button>
            <p className="text-center text-sm text-ink-soft">ou avec votre e-mail</p>
            <Field label="E-mail"><input type="email" required className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
            <Field label={creating ? "Mot de passe (8 caractères minimum)" : "Mot de passe"}>
              <input type="password" required minLength={creating ? 8 : undefined} className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={creating ? "new-password" : "current-password"} />
            </Field>
            {error && <p role="alert" className="text-sm text-peony-deep">{error}</p>}
            <Button type="submit" className="w-full" size="lg" disabled={busy}>{creating ? "Créer mon compte" : "Se connecter"}</Button>
            <button type="button" className="w-full text-center text-sm font-semibold underline underline-offset-4" onClick={() => { setCreating(!creating); setError(""); }}>
              {creating ? "J'ai déjà un compte" : "Créer un compte"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
