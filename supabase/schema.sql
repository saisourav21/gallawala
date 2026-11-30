create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(), owner_user_id text not null unique,
  shop_name text not null, created_at timestamptz not null default now()
);
-- Required by @next-auth/supabase-adapter. It reads/writes these tables in next_auth.
create schema if not exists next_auth;
grant usage on schema next_auth to service_role;
create table if not exists next_auth.users (
  id uuid primary key default gen_random_uuid(), name text, email text unique,
  "emailVerified" timestamptz, image text
);
create table if not exists next_auth.accounts (
  id uuid primary key default gen_random_uuid(), "userId" uuid references next_auth.users(id) on delete cascade,
  type text not null, provider text not null, "providerAccountId" text not null,
  refresh_token text, access_token text, expires_at bigint, token_type text, scope text,
  id_token text, session_state text, oauth_token_secret text, oauth_token text,
  unique(provider, "providerAccountId")
);
create table if not exists next_auth.sessions (
  id uuid primary key default gen_random_uuid(), "sessionToken" text unique not null,
  "userId" uuid references next_auth.users(id) on delete cascade, expires timestamptz not null
);
create table if not exists next_auth.verification_tokens (
  id uuid unique default gen_random_uuid(), identifier text, token text unique,
  expires timestamptz not null, primary key(token), unique(token, identifier)
);
-- The adapter connects with the service-role key and needs table privileges in this schema.
grant all on all tables in schema next_auth to service_role;
create table if not exists public.inventory (
  id uuid primary key default gen_random_uuid(), shop_id uuid not null references public.shops(id) on delete cascade,
  item_name text not null, stock_quantity numeric not null default 0, price numeric not null default 0,
  unique(shop_id, item_name)
);
create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(), bill_id uuid not null default gen_random_uuid(), shop_id uuid not null references public.shops(id) on delete cascade,
  item_name text not null, quantity numeric not null, price numeric not null, total numeric not null, created_at timestamptz not null default now()
);
-- Add a stable bill identifier when upgrading an existing sales table.
alter table public.sales add column if not exists bill_id uuid default gen_random_uuid();
update public.sales set bill_id = gen_random_uuid() where bill_id is null;
alter table public.sales alter column bill_id set not null;
create index if not exists sales_bill_id_idx on public.sales(bill_id);
-- Atomic sale persistence: group each confirmed draft under one bill id, insert its lines,
-- and decrement stock (creating unknown items at zero stock first).
create or replace function public.confirm_sale(p_shop_id uuid, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare row_item jsonb; nm text; qty numeric; unit_price numeric; inv_id uuid; new_bill_id uuid := gen_random_uuid();
begin
  for row_item in select * from jsonb_array_elements(p_items) loop
    nm := trim(row_item->>'item_name'); qty := (row_item->>'quantity')::numeric; unit_price := (row_item->>'price')::numeric;
    if nm = '' or qty <= 0 or unit_price < 0 then raise exception 'Invalid sale line'; end if;
    select id into inv_id from inventory where shop_id = p_shop_id and lower(item_name) = lower(nm) for update;
    if inv_id is null then
      insert into inventory(shop_id, item_name, stock_quantity, price) values (p_shop_id, nm, 0, unit_price) returning id into inv_id;
    else
      update inventory set price = unit_price, stock_quantity = stock_quantity - qty where id = inv_id;
    end if;
    insert into sales(shop_id, bill_id, item_name, quantity, price, total) values (p_shop_id, new_bill_id, nm, qty, unit_price, qty * unit_price);
  end loop;
  return jsonb_build_object('ok', true, 'bill_id', new_bill_id);
end $$;
revoke all on function public.confirm_sale(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.confirm_sale(uuid, jsonb) to service_role;
