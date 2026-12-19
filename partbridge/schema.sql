-- PartBridge schema (Supabase / PostgreSQL). Run in the SQL editor.
create extension if not exists pg_trgm;
create type user_role as enum ('factory','supplier','admin');
create type stock_status as enum ('available','limited','reserved','out_of_stock');
create type part_condition as enum ('new','used','refurbished');
create type urgency as enum ('production_stopped','critical_24h','planned_3d');
create type request_status as enum ('submitted','searching','match_found','supplier_contacted','part_reserved','fulfilled','cancelled');

create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  role user_role not null default 'factory',
  full_name text, phone text,
  is_demo boolean not null default false,
  created_at timestamptz default now(), updated_at timestamptz default now());

create table factories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles on delete cascade,
  name text not null, area text, address text,
  lat double precision, lng double precision,  -- null unless user supplied; never invented
  created_at timestamptz default now(), updated_at timestamptz default now());

create table suppliers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles on delete cascade,
  name text not null, area text, address text, phone text, whatsapp text,
  lat double precision, lng double precision,
  verified boolean not null default false,   -- only admins can change (see trigger)
  created_at timestamptz default now(), updated_at timestamptz default now());

create table spare_parts (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references suppliers on delete cascade,
  name text not null, part_number text, brand text,
  category text not null, specifications text, image_url text,
  flagged boolean not null default false,
  created_at timestamptz default now(), updated_at timestamptz default now());
create index on spare_parts (upper(part_number));
create index on spare_parts using gin (name gin_trgm_ops);

create table inventory (
  id uuid primary key default gen_random_uuid(),
  part_id uuid not null unique references spare_parts on delete cascade,
  quantity int not null check (quantity >= 0),
  price numeric(12,2) check (price >= 0),
  condition part_condition not null default 'new',
  status stock_status not null default 'available',
  created_at timestamptz default now(), updated_at timestamptz default now());

create table part_requests (
  id uuid primary key default gen_random_uuid(),
  factory_id uuid not null references factories on delete cascade,
  part_name text not null, part_number text, category text,
  quantity int not null check (quantity > 0),
  brand_preference text, specifications text,
  urgency urgency not null, max_budget numeric(12,2),
  contact_phone text not null, location_text text,
  status request_status not null default 'submitted',
  fulfilled_at timestamptz,
  created_at timestamptz default now(), updated_at timestamptz default now());

create table matches (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references part_requests on delete cascade,
  part_id uuid not null references spare_parts on delete cascade,
  score int not null check (score between 0 and 100),
  reasons jsonb not null default '[]',
  created_at timestamptz default now(), unique (request_id, part_id));

create table enquiries (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references part_requests on delete set null,
  part_id uuid references spare_parts on delete set null,
  buyer_id uuid not null references profiles on delete cascade,
  supplier_id uuid not null references suppliers on delete cascade,
  message text not null, reply text, replied_at timestamptz,
  created_at timestamptz default now(), updated_at timestamptz default now());

create table transactions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references part_requests, part_id uuid references spare_parts,
  buyer_id uuid references profiles, supplier_id uuid references suppliers,
  quantity int, amount numeric(12,2), note text,
  created_at timestamptz default now(), updated_at timestamptz default now());

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  title text not null, body text, read boolean not null default false,
  created_at timestamptz default now(), updated_at timestamptz default now());

-- updated_at triggers
do $$ declare t text; begin
  foreach t in array array['profiles','factories','suppliers','spare_parts','inventory','part_requests','enquiries','transactions','notifications'] loop
    execute format('create trigger trg_%1$s_upd before update on %1$s for each row execute function set_updated_at()', t);
  end loop; end $$;

-- helpers
create or replace function is_admin() returns boolean language sql stable security definer as
$$ select exists (select 1 from profiles where id = auth.uid() and role = 'admin') $$;

-- profile on signup (role from signup metadata; admin can never be self-assigned)
create or replace function handle_new_user() returns trigger language plpgsql security definer as $$
begin
  insert into profiles (id, role, full_name)
  values (new.id,
    case when new.raw_user_meta_data->>'role' = 'supplier' then 'supplier'::user_role else 'factory'::user_role end,
    new.raw_user_meta_data->>'full_name');
  return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- block self-escalation: role and verified only changeable by admins
create or replace function guard_privileged() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'profiles' and new.role <> old.role and not is_admin() then new.role := old.role; end if;
  if tg_table_name = 'suppliers' and new.verified <> old.verified and not is_admin() then new.verified := old.verified; end if;
  return new; end $$;
create trigger guard_profiles before update on profiles for each row execute function guard_privileged();
create trigger guard_suppliers before update on suppliers for each row execute function guard_privileged();

-- RLS
alter table profiles enable row level security;
alter table factories enable row level security;
alter table suppliers enable row level security;
alter table spare_parts enable row level security;
alter table inventory enable row level security;
alter table part_requests enable row level security;
alter table matches enable row level security;
alter table enquiries enable row level security;
alter table transactions enable row level security;
alter table notifications enable row level security;

create policy p_sel on profiles for select using (id = auth.uid() or is_admin());
create policy p_upd on profiles for update using (id = auth.uid() or is_admin());

create policy f_all on factories for all using (owner_id = auth.uid() or is_admin()) with check (owner_id = auth.uid() or is_admin());

-- suppliers: signed-in users can browse (phone/whatsapp exposed only to authenticated); anon sees nothing
create policy s_sel on suppliers for select to authenticated using (true);
create policy s_mod on suppliers for all using (owner_id = auth.uid() or is_admin()) with check (owner_id = auth.uid() or is_admin());

create policy sp_sel on spare_parts for select to authenticated using (not flagged or is_admin()
  or exists (select 1 from suppliers s where s.id = supplier_id and s.owner_id = auth.uid()));
create policy sp_mod on spare_parts for all using (
  is_admin() or exists (select 1 from suppliers s where s.id = supplier_id and s.owner_id = auth.uid()))
  with check (is_admin() or exists (select 1 from suppliers s where s.id = supplier_id and s.owner_id = auth.uid()));

create policy i_sel on inventory for select to authenticated using (true);
create policy i_mod on inventory for all using (
  is_admin() or exists (select 1 from spare_parts p join suppliers s on s.id = p.supplier_id where p.id = part_id and s.owner_id = auth.uid()))
  with check (is_admin() or exists (select 1 from spare_parts p join suppliers s on s.id = p.supplier_id where p.id = part_id and s.owner_id = auth.uid()));

-- requests: owner factory + admin; suppliers may read open requests
create policy r_own on part_requests for all using (
  is_admin() or exists (select 1 from factories f where f.id = factory_id and f.owner_id = auth.uid()))
  with check (is_admin() or exists (select 1 from factories f where f.id = factory_id and f.owner_id = auth.uid()));
create policy r_sup on part_requests for select using (
  exists (select 1 from profiles where id = auth.uid() and role = 'supplier') and status not in ('fulfilled','cancelled'));

create policy m_sel on matches for select using (
  is_admin() or exists (select 1 from part_requests r join factories f on f.id = r.factory_id where r.id = request_id and f.owner_id = auth.uid()));
create policy m_ins on matches for insert with check (
  exists (select 1 from part_requests r join factories f on f.id = r.factory_id where r.id = request_id and f.owner_id = auth.uid()));

create policy e_sel on enquiries for select using (
  buyer_id = auth.uid() or is_admin() or exists (select 1 from suppliers s where s.id = supplier_id and s.owner_id = auth.uid()));
create policy e_ins on enquiries for insert with check (buyer_id = auth.uid());
create policy e_upd on enquiries for update using (
  buyer_id = auth.uid() or is_admin() or exists (select 1 from suppliers s where s.id = supplier_id and s.owner_id = auth.uid()));

create policy t_sel on transactions for select using (
  buyer_id = auth.uid() or is_admin() or exists (select 1 from suppliers s where s.id = supplier_id and s.owner_id = auth.uid()));
create policy t_ins on transactions for insert with check (buyer_id = auth.uid() or is_admin());

create policy n_own on notifications for all using (user_id = auth.uid() or is_admin()) with check (user_id = auth.uid() or is_admin());

-- notifications on enquiry / reply (security definer: clients cannot notify other users directly)
create or replace function notify_enquiry() returns trigger language plpgsql security definer as $$
begin
  if tg_op='INSERT' then
    insert into notifications(user_id,title,body) select owner_id,'New enquiry',left(new.message,120) from suppliers where id=new.supplier_id;
  elsif new.reply is distinct from old.reply then
    insert into notifications(user_id,title,body) values(new.buyer_id,'Supplier replied',left(new.reply,120));
  end if; return new; end $$;
create trigger trg_enq_notify after insert or update on enquiries for each row execute function notify_enquiry();
