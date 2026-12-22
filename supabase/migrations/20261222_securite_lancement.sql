-- Sécurité avant lancement : champs protégés, destinataire vérifié, ateliers validés par l'équipe.

alter table public.florists add column if not exists approved_at timestamptz;

-- Un utilisateur ne modifie ni son rôle, ni son e-mail de profil (il sert à rattacher les achats), ni son parrainage
create or replace function public.guard_user_role() returns trigger
language plpgsql as $$
begin
  if auth.role() in ('authenticated', 'anon') and not public.is_admin() then
    new.id := old.id;
    new.role := old.role;
    new.email := old.email;
    new.stripe_customer_id := old.stripe_customer_id;
    new.referral_code := old.referral_code;
    new.referred_by := old.referred_by;
    new.created_at := old.created_at;
  end if;
  return new;
end $$;

-- Un atelier ne peut ni changer son offre, ni se valider ou s'activer lui-même
create or replace function public.guard_florist_columns() returns trigger
language plpgsql as $$
begin
  if auth.role() in ('authenticated', 'anon') and not public.is_admin() then
    new.saas_plan := old.saas_plan;
    new.completed_orders := old.completed_orders;
    new.stripe_customer_id := old.stripe_customer_id;
    new.stripe_account_id := old.stripe_account_id;
    new.stripe_subscription_id := old.stripe_subscription_id;
    new.payouts_enabled := old.payouts_enabled;
    new.strikes_cleared_at := old.strikes_cleared_at;
    new.approved_at := old.approved_at;
    if old.approved_at is null then
      new.active := false;
    end if;
  end if;
  return new;
end $$;

-- Une date ne peut viser que le destinataire du titulaire de l'abonnement
create or replace function public.check_schedule_recipient() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.subscriptions s join public.recipients r on r.user_id = s.user_id
    where s.id = new.subscription_id and r.id = new.recipient_id
  ) then
    raise exception 'Destinataire introuvable pour cet abonnement';
  end if;
  return new;
end $$;
drop trigger if exists schedules_check_recipient on public.schedules;
create trigger schedules_check_recipient before insert or update of recipient_id, subscription_id on public.schedules
  for each row execute function public.check_schedule_recipient();
