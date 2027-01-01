-- Torn Page: a corner shop's credit notebook where a stranger can clear a page
-- without learning whose it is, and the customer never learns who paid.
--
-- Money never passes through this database. Cash changes hands in the shop.
-- Amounts are whole fils/piastres (1/100 of the currency), so no rounding drift.

create schema private;
grant usage on schema private to authenticated;

-- 1. Tables ------------------------------------------------------------------

create table public.shops (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null default auth.uid(),
  code       text not null unique check (code ~ '^[a-z0-9-]{3,30}$'),
  name       text not null check (length(name) between 1 and 80),
  area       text not null default '' check (length(area) <= 80),
  created_at timestamptz not null default now()
);
create index shops_owner_idx on public.shops (owner_id);

create table public.customers (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops (id) on delete cascade,
  name        text not null check (length(name) between 1 and 80),
  invite_hash bytea,                 -- one-time link, printed or sent by the shopkeeper
  secret_hash bytea unique,          -- made on the customer's phone visit; the shopkeeper never sees it
  offered     boolean not null default false,  -- only the customer can switch this on
  offer_id    uuid not null unique default gen_random_uuid(),  -- what a giver sees; changes with every change of the page
  created_at  timestamptz not null default now()
);
create index customers_shop_idx on public.customers (shop_id);

create type public.line_kind as enum ('bread','milk','rice','eggs','vegetables','tea','cleaning','other','cash','gift');

create table public.lines (
  id          bigint generated always as identity primary key,
  customer_id uuid not null references public.customers (id) on delete cascade,
  kind        public.line_kind not null,
  amount      integer not null check (amount between 1 and 100000),
  answer      text not null default 'waiting' check (answer in ('waiting','agreed','wrong')),
  created_at  timestamptz not null default now()
);
create index lines_customer_idx on public.lines (customer_id);

-- A giver's promise. It points at an offer, never at a customer.
create table public.promises (
  receipt_hash bytea primary key,
  shop_id      uuid not null references public.shops (id) on delete cascade,
  offer_id     uuid not null,
  word         text not null,        -- what the giver says at the counter, such as "moon 417"
  amount       integer not null,
  state        text not null default 'promised' check (state in ('promised','paid','late')),
  expires_at   timestamptz not null default now() + interval '24 hours'
);
create index promises_shop_word_idx on public.promises (shop_id, word);

alter table public.shops     enable row level security;
alter table public.customers enable row level security;
alter table public.lines     enable row level security;
alter table public.promises  enable row level security;

-- 2. The shopkeeper reads and writes his own notebook, and nothing else --------

create function private.my_shop_ids() returns setof uuid
  language sql stable security definer set search_path = ''
  as $$ select id from public.shops where owner_id = (select auth.uid()) $$;
create function private.my_customer_ids() returns setof uuid
  language sql stable security definer set search_path = ''
  as $$ select c.id from public.customers c join public.shops s on s.id = c.shop_id where s.owner_id = (select auth.uid()) $$;
revoke execute on all functions in schema private from public;
grant execute on function private.my_shop_ids(), private.my_customer_ids() to authenticated;

create policy shops_own_read   on public.shops for select to authenticated using (owner_id = (select auth.uid()));
create policy shops_own_insert on public.shops for insert to authenticated with check (owner_id = (select auth.uid()));
create policy customers_own_read   on public.customers for select to authenticated using (shop_id in (select private.my_shop_ids()));
create policy customers_own_insert on public.customers for insert to authenticated with check (shop_id in (select private.my_shop_ids()));
create policy lines_own_read   on public.lines for select to authenticated using (customer_id in (select private.my_customer_ids()));
create policy lines_own_insert on public.lines for insert to authenticated
  with check (customer_id in (select private.my_customer_ids()) and kind <> 'gift' and answer = 'waiting');

-- Column grants: the shopkeeper cannot switch a page to "offered", cannot agree to a line
-- in the customer's name, and cannot read the customer's or the giver's secrets.
grant select, insert (code, name, area) on public.shops to authenticated;
grant select (id, shop_id, name, offered, created_at), insert (shop_id, name, invite_hash) on public.customers to authenticated;
grant select, insert (customer_id, kind, amount) on public.lines to authenticated;
-- public.promises: no grant to anybody. Givers and shopkeepers go through the functions below.
-- anon: no grant on any table.

-- 3. Small helpers -------------------------------------------------------------

create function private.new_secret() returns text language sql volatile set search_path = ''
  as $$ select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') $$;
create function private.digest(secret text) returns bytea language sql immutable set search_path = ''
  as $$ select sha256(convert_to(secret, 'UTF8')) $$;

-- What a page stands at. A line counts for givers only once the customer has agreed to it,
-- so a shopkeeper cannot write a debt nobody made and have a stranger pay it.
create function private.balance(customer uuid, agreed_only boolean) returns integer
  language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when kind in ('cash','gift') then -amount
                           when answer = 'wrong' then 0
                           when agreed_only and answer <> 'agreed' then 0
                           else amount end), 0)::integer
  from public.lines where customer_id = customer $$;

-- Whole units, rounded up. The few coins over stay on the page as credit.
create function private.gift_size(balance integer) returns integer language sql immutable set search_path = ''
  as $$ select (ceil(balance / 100.0) * 100)::integer $$;

-- 4. Shopkeeper ------------------------------------------------------------------

create function public.open_shop(shop_name text, shop_area text) returns text
  language sql volatile set search_path = '' as $$
  insert into public.shops (code, name, area)
  values (substr(replace(gen_random_uuid()::text, '-', ''), 1, 8), shop_name, shop_area) returning code $$;

create function public.notebook() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('code', s.code, 'name', s.name, 'area', s.area,
    'torn', (select count(*) from public.promises p where p.shop_id = s.id and p.state = 'paid'),
    'pages', coalesce((select json_agg(json_build_object(
        'id', c.id, 'name', c.name, 'offered', c.offered, 'joined', c.secret_hash is not null,
        'balance', private.balance(c.id, false),
        'lines', coalesce((select json_agg(json_build_object('id', l.id, 'kind', l.kind, 'amount', l.amount,
                   'answer', l.answer, 'day', l.created_at::date) order by l.id) from public.lines l where l.customer_id = c.id), '[]'::json)
      ) order by c.created_at, c.name) from public.customers c where c.shop_id = s.id), '[]'::json))
  from public.shops s where s.owner_id = (select auth.uid()) order by s.created_at limit 1 $$;

-- Returns the one-time link secret. Only its digest is kept.
create function public.add_customer(customer_name text) returns text
  language plpgsql volatile security definer set search_path = '' as $$
declare s text := private.new_secret(); shop uuid;
begin
  select id into shop from public.shops where owner_id = (select auth.uid()) order by created_at limit 1;
  if shop is null then raise exception 'no_shop'; end if;
  insert into public.customers (shop_id, name, invite_hash) values (shop, customer_name, private.digest(s));
  return s;
end $$;

create function public.add_line(customer uuid, line_kind text, line_amount integer) returns void
  language sql volatile set search_path = '' as $$
  insert into public.lines (customer_id, kind, amount) values (customer, line_kind::public.line_kind, line_amount) $$;

-- The giver stands at the counter and says the word. The shopkeeper has the cash in his hand.
create function public.take_gift(spoken text) returns json
  language plpgsql volatile security definer set search_path = '' as $$
declare p public.promises; c public.customers;
begin
  select pr.* into p from public.promises pr join public.shops s on s.id = pr.shop_id
   where s.owner_id = (select auth.uid()) and pr.word = lower(trim(spoken)) and pr.state = 'promised' and pr.expires_at > now()
   order by pr.expires_at desc limit 1 for update of pr;
  if p.receipt_hash is null then return json_build_object('ok', false, 'why', 'unknown_word'); end if;
  select * into c from public.customers where offer_id = p.offer_id for update;
  if c.id is null or not c.offered then
    update public.promises set state = 'late' where receipt_hash = p.receipt_hash;
    return json_build_object('ok', false, 'why', 'already_gone');
  end if;
  insert into public.lines (customer_id, kind, amount, answer) values (c.id, 'gift', p.amount, 'agreed');
  update public.customers set offered = false, offer_id = gen_random_uuid() where id = c.id;
  update public.promises set state = 'paid' where receipt_hash = p.receipt_hash;
  return json_build_object('ok', true, 'amount', p.amount);
end $$;

-- 5. Customer: no account, one private link ----------------------------------------

-- Opening the shopkeeper's link swaps it for a secret that only this phone has.
create function public.claim_page(invite text) returns text
  language plpgsql volatile security definer set search_path = '' as $$
declare s text := private.new_secret(); hit uuid;
begin
  update public.customers set secret_hash = private.digest(s), invite_hash = null
   where invite_hash = private.digest(invite) returning id into hit;
  if hit is null then return null; end if;
  return s;
end $$;

create function public.my_page(secret text) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('shop', s.name, 'offered', c.offered,
    'balance', private.balance(c.id, false), 'agreed', private.balance(c.id, true),
    'lines', coalesce((select json_agg(json_build_object('id', l.id, 'kind', l.kind, 'amount', l.amount, 'answer', l.answer,
               'day', case when l.kind <> 'gift' then l.created_at::date end) order by l.id)   -- a gift carries no date
             from public.lines l where l.customer_id = c.id), '[]'::json))
  from public.customers c join public.shops s on s.id = c.shop_id where c.secret_hash = private.digest(secret) $$;

create function public.answer_line(secret text, line bigint, agree boolean) returns boolean
  language plpgsql volatile security definer set search_path = '' as $$
declare c uuid;
begin
  update public.lines l set answer = case when agree then 'agreed' else 'wrong' end
    from public.customers cu
   where l.id = line and l.customer_id = cu.id and cu.secret_hash = private.digest(secret)
     and l.kind not in ('cash','gift') and l.answer = 'waiting' returning cu.id into c;
  if c is null then return false; end if;
  update public.customers set offer_id = gen_random_uuid() where id = c;  -- a watcher cannot follow a page as it grows
  return true;
end $$;

create function public.offer_page(secret text, yes boolean) returns boolean
  language sql volatile security definer set search_path = '' as $$
  update public.customers set offered = yes, offer_id = gen_random_uuid()
   where secret_hash = private.digest(secret) returning offered $$;

-- 6. Giver: no account at all ---------------------------------------------------------

-- Pages without names. Nothing is shown until five pages are offered:
-- with one or two pages, a neighbour could guess.
create function public.offered_pages(shop_code text) returns json language sql stable security definer set search_path = '' as $$
  with open as (
    select c.offer_id, private.gift_size(private.balance(c.id, true)) as amount,
           (select json_agg(distinct l.kind) from public.lines l
             where l.customer_id = c.id and l.answer = 'agreed' and l.kind not in ('cash','gift')) as kinds
      from public.customers c join public.shops s on s.id = c.shop_id
     where s.code = shop_code and c.offered and private.balance(c.id, true) > 0)
  select json_build_object('shop', s.name, 'area', s.area, 'enough', (select count(*) >= 5 from open),
    'torn', (select count(*) from public.promises p where p.shop_id = s.id and p.state = 'paid'),
    'pages', case when (select count(*) >= 5 from open)
      then (select json_agg(json_build_object('offer', offer_id, 'amount', amount, 'kinds', kinds) order by offer_id) from open)
      else '[]'::json end)
  from public.shops s where s.code = shop_code $$;

create function public.promise(offer uuid) returns json
  language plpgsql volatile security definer set search_path = '' as $$
declare s text := private.new_secret(); w text; c public.customers; a integer;
  words text[] := array['moon','olive','lantern','cedar','almond','river','saffron','sparrow','pomegranate','jasmine'];
begin
  select * into c from public.customers where offer_id = offer and offered;
  if c.id is null then return null; end if;
  if (select count(*) from public.customers x where x.shop_id = c.shop_id and x.offered and private.balance(x.id, true) > 0) < 5 then return null; end if;
  a := private.gift_size(private.balance(c.id, true));
  if a <= 0 then return null; end if;
  w := words[1 + floor(random() * 10)::int] || ' ' || (100 + floor(random() * 900))::int;
  insert into public.promises (receipt_hash, shop_id, offer_id, word, amount) values (private.digest(s), c.shop_id, offer, w, a);
  return json_build_object('receipt', s, 'word', w, 'amount', a);
end $$;

create function public.receipt(secret text) returns text language sql stable security definer set search_path = '' as $$
  select case when state = 'promised' and expires_at < now() then 'late' else state end
  from public.promises where receipt_hash = private.digest(secret) $$;

-- 7. Who may call what -------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public;
grant execute on function private.my_shop_ids(), private.my_customer_ids() to authenticated;
grant execute on function public.open_shop(text,text), public.notebook(), public.add_customer(text),
  public.add_line(uuid,text,integer), public.take_gift(text) to authenticated;
grant execute on function public.claim_page(text), public.my_page(text), public.answer_line(text,bigint,boolean),
  public.offer_page(text,boolean), public.offered_pages(text), public.promise(uuid), public.receipt(text) to anon, authenticated;
