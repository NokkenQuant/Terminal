-- Fecha dois atalhos ao plano premium. Idempotente; rode no SQL Editor do Supabase.
--  1) O usuario podia criar/alterar a propria assinatura.
--  2) Os resultados de analise eram legiveis com a chave anonima, sem login.
-- O backend usa service_role e nao e afetado.

begin;

drop policy if exists subscriptions_insert_own on public.subscriptions;
drop policy if exists subscriptions_update_own on public.subscriptions;
drop policy if exists subscriptions_delete_own on public.subscriptions;
revoke insert, update, delete on public.subscriptions from anon, authenticated;

do $$
begin
  if to_regclass('public.fact_asset_analysis_results') is not null then
    drop policy if exists fact_asset_analysis_results_read_anon on public.fact_asset_analysis_results;
    revoke all on public.fact_asset_analysis_results from anon, authenticated;
  end if;
  if to_regclass('public.vw_asset_analysis_latest') is not null then
    revoke all on public.vw_asset_analysis_latest from anon, authenticated;
  end if;
end;
$$;

commit;

-- Conferencia 1: deve restar apenas subscriptions_select_own.
select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'subscriptions';

-- Conferencia 2: premium ativos sem pagamento registrado (revise um a um; concessoes manuais tambem aparecem).
select user_id, status, renewal_date, gateway_customer_id, created_at, updated_at
from public.subscriptions
where plan = 'premium' and status = 'active' and coalesce(gateway_customer_id, '') not like 'mercadopago_payment_%';
