"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bouquet } from "@/components/bloom";
import { Button, Field, inputCls, Logo } from "@/components/ui";
import { isDemo } from "@/lib/api-client";

const SENT = "Consultez votre boîte de réception : si cette adresse peut être inscrite, un lien de confirmation vient de partir. Déjà un compte ? Connectez-vous.";

export default function ConnexionPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    if (new URLSearchParams(location.search).has("lien")) setInfo("Lien déjà utilisé, expiré ou ouvert dans un autre navigateur. Si vous venez de confirmer votre adresse, connectez-vous.");
  }, []);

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
    if (creating) {
      const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(nextPath())}` } });
      if (data.session) return location.assign(nextPath());
      setBusy(false);
      // Même réponse que l'adresse soit déjà inscrite ou non : on ne révèle pas qui a un compte
      if (!error || error.code === "user_already_exists") {
        setCreating(false);
        setPassword("");
        setInfo(SENT);
      } else setError("Création impossible pour le moment. Vérifiez l'adresse et le mot de passe, ou réessayez dans une minute.");
      return;
    }
    const { error } = await auth.signInWithPassword({ email, password });
    if (!error) return location.assign(nextPath());
    setBusy(false);
    setError(error.code === "email_not_confirmed" ? "Confirmez d'abord votre adresse avec le lien reçu par e-mail." : error.code === "invalid_credentials" ? "E-mail ou mot de passe incorrect." : "Connexion impossible pour le moment. Réessayez dans une minute.");
  }

  async function forgot() {
    setError("");
    setInfo("");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Indiquez d'abord votre e-mail.");
    setBusy(true);
    const { supabaseBrowser } = await import("@/lib/supabase/browser");
    await supabaseBrowser().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/auth/mot-de-passe` });
    setBusy(false);
    setInfo("Si un compte existe avec cette adresse, un lien pour choisir un nouveau mot de passe vient de partir. Pensez à regarder les indésirables.");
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
            {info && <p role="status" className="rounded-2xl bg-ink px-4 py-3 text-sm text-paper">{info}</p>}
            {error && <p role="alert" className="text-sm text-peony-deep">{error}</p>}
            <Button type="submit" className="w-full" size="lg" disabled={busy}>{creating ? "Créer mon compte" : "Se connecter"}</Button>
            {!creating && <button type="button" className="w-full text-center text-sm text-ink-soft underline underline-offset-4" onClick={forgot} disabled={busy}>Mot de passe oublié</button>}
            <button type="button" className="w-full text-center text-sm font-semibold underline underline-offset-4" onClick={() => { setCreating(!creating); setError(""); setInfo(""); }}>
              {creating ? "J'ai déjà un compte" : "Créer un compte"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
