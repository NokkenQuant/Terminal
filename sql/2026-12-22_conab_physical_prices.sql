-- Mercado fisico CONAB: preco semanal recebido pelo produtor, por produto e UF.
-- Rode no SQL Editor do Supabase antes da primeira carga. Idempotente; nao altera as tabelas do CEPEA.

create table if not exists public.conab_physical_prices (
  product_id integer not null,
  uf char(2) not null,
  week_start date not null,
  week_end date not null,
  product text not null,
  macro_group text not null,
  price_kg numeric(12,4) not null check (price_kg > 0),
  sale_unit text not null,
  sale_unit_kg numeric(10,2) not null check (sale_unit_kg > 0),
  updated_at timestamptz not null default now(),
  primary key (product_id, uf, week_end)
);

alter table public.conab_physical_prices enable row level security;

create or replace view public.vw_conab_physical_latest
with (security_invoker = true) as
select distinct on (product_id, uf)
  product_id, uf, week_start, week_end, product, macro_group, price_kg, sale_unit, sale_unit_kg
from public.conab_physical_prices
order by product_id, uf, week_end desc;

-- Acesso somente pelo backend.
revoke all on public.conab_physical_prices, public.vw_conab_physical_latest from anon, authenticated;
grant select, insert, update on public.conab_physical_prices to service_role;
grant select on public.vw_conab_physical_latest to service_role;

notify pgrst, 'reload schema';
