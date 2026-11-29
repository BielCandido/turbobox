-- =====================================================================
-- TurboBox Simples — Etapa 1: perfis, empresas, entregadores e segurança
-- =====================================================================
-- Regras de acesso (RLS):
--   - Administrador: lê e altera tudo.
--   - Entregador: lê apenas o próprio perfil e o próprio cadastro.
--     Telefone e PIX são alterados só pela função atualizar_meus_dados().
-- Exclusão lógica: registros não são apagados, recebem excluido_em.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Perfis (um por usuário de login)
-- ---------------------------------------------------------------------
create table public.perfis (
  id          uuid primary key references auth.users (id) on delete cascade,
  papel       text not null check (papel in ('admin', 'entregador')),
  nome        text not null,
  login       text not null unique,
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now()
);

comment on table public.perfis is 'Usuários do app e seu papel (admin ou entregador).';

-- ---------------------------------------------------------------------
-- Funções auxiliares de segurança
-- (security definer para poderem ler perfis sem cair na própria RLS)
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfis
    where id = auth.uid() and papel = 'admin' and ativo
  );
$$;

-- ---------------------------------------------------------------------
-- Empresas clientes
-- ---------------------------------------------------------------------
create table public.empresas (
  id                bigint generated always as identity primary key,
  nome              text not null check (length(trim(nome)) > 0),
  valor_por_pacote  numeric(10, 2) not null check (valor_por_pacote >= 0),
  telefone          text,
  observacao        text,
  ativo             boolean not null default true,
  criado_em         timestamptz not null default now(),
  criado_por        uuid references auth.users (id) default auth.uid(),
  atualizado_em     timestamptz not null default now(),
  atualizado_por    uuid references auth.users (id) default auth.uid(),
  excluido_em       timestamptz
);

-- ---------------------------------------------------------------------
-- Entregadores (cada um ligado a um usuário de login)
-- ---------------------------------------------------------------------
create table public.entregadores (
  id                bigint generated always as identity primary key,
  usuario_id        uuid not null unique references public.perfis (id),
  nome              text not null check (length(trim(nome)) > 0),
  telefone          text,
  pix               text,
  valor_por_pacote  numeric(10, 2) not null check (valor_por_pacote >= 0),
  ativo             boolean not null default true,
  criado_em         timestamptz not null default now(),
  criado_por        uuid references auth.users (id) default auth.uid(),
  atualizado_em     timestamptz not null default now(),
  atualizado_por    uuid references auth.users (id) default auth.uid(),
  excluido_em       timestamptz
);

create or replace function public.meu_entregador_id()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.entregadores where usuario_id = auth.uid();
$$;

-- ---------------------------------------------------------------------
-- Auditoria simples: quem alterou e quando
-- ---------------------------------------------------------------------
create or replace function public.marcar_atualizacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := coalesce(auth.uid(), new.atualizado_por);
  return new;
end;
$$;

create trigger empresas_atualizacao
  before update on public.empresas
  for each row execute function public.marcar_atualizacao();

create trigger entregadores_atualizacao
  before update on public.entregadores
  for each row execute function public.marcar_atualizacao();

-- ---------------------------------------------------------------------
-- Entregador altera os próprios telefone e PIX (e nada mais)
-- ---------------------------------------------------------------------
create or replace function public.atualizar_meus_dados(p_telefone text, p_pix text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.entregadores
     set telefone = nullif(trim(p_telefone), ''),
         pix      = nullif(trim(p_pix), '')
   where usuario_id = auth.uid()
     and excluido_em is null;

  if not found then
    raise exception 'Cadastro de entregador não encontrado.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.perfis       enable row level security;
alter table public.empresas     enable row level security;
alter table public.entregadores enable row level security;

-- perfis
create policy "perfis: ver o próprio ou admin vê todos"
  on public.perfis for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "perfis: só admin altera"
  on public.perfis for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- empresas: só admin
create policy "empresas: só admin"
  on public.empresas for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- entregadores
create policy "entregadores: admin faz tudo"
  on public.entregadores for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "entregadores: ver o próprio cadastro"
  on public.entregadores for select to authenticated
  using (usuario_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Permissões: nada para visitantes sem login
-- ---------------------------------------------------------------------
revoke all on public.perfis, public.empresas, public.entregadores from anon;
grant select, insert, update, delete on public.perfis, public.empresas, public.entregadores to authenticated;

revoke execute on function public.is_admin(), public.meu_entregador_id(),
  public.atualizar_meus_dados(text, text) from public, anon;
grant execute on function public.is_admin(), public.meu_entregador_id(),
  public.atualizar_meus_dados(text, text) to authenticated;
