-- =====================================================================
-- TurboBox Simples — Etapa 2: pacotes, entradas, saídas, retornos e devoluções
-- =====================================================================
-- Cada pacote é controlado pelo código de barras.
--
--   entrada   → o pacote nasce no estoque, ligado a uma empresa
--   saída     → sai do estoque para um entregador (gera uma linha em "saidas")
--   retorno   → volta ao estoque; a saída fica marcada como retornada
--   devolução → sai do estoque e volta para a empresa
--
-- Entregues = saídas que não retornaram. Não existe mais estimativa PEPS:
-- cada pacote sabe de qual empresa veio.
--
-- Valores congelados (recomendação da especificação):
--   - pacotes.valor_empresa     = valor da empresa no momento da entrada
--   - saidas.valor_entregador   = valor do entregador no momento da saída
--
-- Ninguém grava nas tabelas diretamente. Todas as operações passam pelas
-- funções registrar_*(), que validam tudo dentro de uma transação.
-- =====================================================================

-- Dia de hoje no horário de Brasília
create or replace function public.hoje()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Sao_Paulo')::date;
$$;

-- ---------------------------------------------------------------------
-- Lotes: cada vez que alguém confirma uma bipagem vira um lote
-- (é o "lançamento" da especificação; servirá para a tela Dias)
-- ---------------------------------------------------------------------
create table public.lotes (
  id             bigint generated always as identity primary key,
  tipo           text not null check (tipo in ('entrada', 'saida', 'retorno', 'devolucao')),
  data           date not null,
  empresa_id     bigint references public.empresas (id),
  entregador_id  bigint references public.entregadores (id),
  quantidade     integer not null check (quantidade > 0),
  observacao     text,
  criado_em      timestamptz not null default now(),
  criado_por     uuid references auth.users (id) default auth.uid(),
  check (tipo not in ('entrada', 'devolucao') or empresa_id is not null),
  check (tipo not in ('saida', 'retorno') or entregador_id is not null)
);

create index lotes_data_idx on public.lotes (data);

-- ---------------------------------------------------------------------
-- Pacotes
-- ---------------------------------------------------------------------
create table public.pacotes (
  id                 bigint generated always as identity primary key,
  codigo             text not null check (length(codigo) between 1 and 100),
  empresa_id         bigint not null references public.empresas (id),
  valor_empresa      numeric(10, 2) not null,
  situacao           text not null default 'estoque'
                     check (situacao in ('estoque', 'com_entregador', 'devolvido')),
  entregador_id      bigint references public.entregadores (id),
  data_entrada       date not null,
  entrada_lote_id    bigint not null references public.lotes (id),
  data_devolucao     date,
  devolucao_lote_id  bigint references public.lotes (id),
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now(),
  check ((situacao = 'com_entregador') = (entregador_id is not null))
);

-- O mesmo código não pode estar duas vezes no estoque ao mesmo tempo.
-- (Depois de entregue ou devolvido, o código pode voltar a ser usado.)
create unique index pacotes_codigo_em_aberto_idx
  on public.pacotes (codigo) where situacao in ('estoque', 'com_entregador');
create index pacotes_codigo_idx on public.pacotes (codigo);
create index pacotes_empresa_situacao_idx on public.pacotes (empresa_id, situacao);

-- ---------------------------------------------------------------------
-- Saídas: uma linha por pacote entregue ao entregador
-- ---------------------------------------------------------------------
create table public.saidas (
  id                bigint generated always as identity primary key,
  pacote_id         bigint not null references public.pacotes (id),
  codigo            text not null,
  entregador_id     bigint not null references public.entregadores (id),
  data              date not null,
  valor_entregador  numeric(10, 2) not null,
  lote_id           bigint not null references public.lotes (id),
  retornado_em      timestamptz,
  retorno_lote_id   bigint references public.lotes (id),
  criado_em         timestamptz not null default now()
);

create index saidas_entregador_data_idx on public.saidas (entregador_id, data);
create index saidas_data_idx on public.saidas (data);
create index saidas_pacote_idx on public.saidas (pacote_id);

-- ---------------------------------------------------------------------
-- Funções auxiliares
-- ---------------------------------------------------------------------

-- Limpa a lista de códigos: tira espaços, vazios e repetidos (mantém a ordem)
create or replace function public.limpar_codigos(p_codigos text[])
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(c order by ord), '{}')
  from (
    select distinct on (trim(c)) trim(c) as c, ord
    from unnest(p_codigos) with ordinality as t(c, ord)
    where trim(coalesce(c, '')) <> ''
    order by trim(c), ord
  ) s;
$$;

create or replace function public.exigir_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Somente o administrador pode fazer isso.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Consulta da situação dos códigos (usada a cada bipe, para avisar na hora)
-- Admin vê qualquer código. Entregador vê só os que estão com ele.
-- ---------------------------------------------------------------------
create or replace function public.situacao_pacotes(p_codigos text[])
returns table (
  codigo text,
  situacao text,
  empresa_id bigint,
  empresa text,
  entregador_id bigint,
  entregador text,
  data_saida date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin boolean := public.is_admin();
  v_meu   bigint  := public.meu_entregador_id();
begin
  if not v_admin and v_meu is null then
    raise exception 'Acesso negado.';
  end if;

  return query
  select distinct on (p.codigo)
         p.codigo,
         p.situacao,
         case when v_admin then p.empresa_id end,
         case when v_admin then e.nome end,
         p.entregador_id,
         case when v_admin then en.nome end,
         s.data
    from public.pacotes p
    join public.empresas e on e.id = p.empresa_id
    left join public.entregadores en on en.id = p.entregador_id
    left join public.saidas s on s.pacote_id = p.id and s.retornado_em is null
   where p.codigo = any (public.limpar_codigos(p_codigos))
     and (v_admin or p.entregador_id = v_meu)
   order by p.codigo,
            (p.situacao in ('estoque', 'com_entregador')) desc,
            p.id desc;
end;
$$;

-- ---------------------------------------------------------------------
-- ENTRADA: administrador escolhe a empresa e bipa os pacotes
-- ---------------------------------------------------------------------
create or replace function public.registrar_entrada(
  p_empresa_id bigint,
  p_data date,
  p_codigos text[],
  p_observacao text default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_codigos text[] := public.limpar_codigos(p_codigos);
  v_valor   numeric(10, 2);
  v_lote    bigint;
  v_repetidos text;
begin
  perform public.exigir_admin();

  if cardinality(v_codigos) = 0 then
    raise exception 'Nenhum pacote bipado.';
  end if;

  select valor_por_pacote into v_valor
    from public.empresas
   where id = p_empresa_id and ativo and excluido_em is null;
  if not found then
    raise exception 'Empresa não encontrada ou inativa.';
  end if;

  select string_agg(codigo, ', ' order by codigo) into v_repetidos
    from public.pacotes
   where codigo = any (v_codigos) and situacao in ('estoque', 'com_entregador');
  if v_repetidos is not null then
    raise exception 'Estes pacotes já estão no estoque ou com entregador: %', v_repetidos;
  end if;

  insert into public.lotes (tipo, data, empresa_id, quantidade, observacao)
  values ('entrada', coalesce(p_data, public.hoje()), p_empresa_id,
          cardinality(v_codigos), nullif(trim(p_observacao), ''))
  returning id into v_lote;

  insert into public.pacotes (codigo, empresa_id, valor_empresa, data_entrada, entrada_lote_id)
  select c, p_empresa_id, v_valor, coalesce(p_data, public.hoje()), v_lote
    from unnest(v_codigos) as c;

  return v_lote;
end;
$$;

-- ---------------------------------------------------------------------
-- SAÍDA: administrador escolhe o entregador e bipa os pacotes
-- ---------------------------------------------------------------------
create or replace function public.registrar_saida(
  p_entregador_id bigint,
  p_data date,
  p_codigos text[]
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_codigos text[] := public.limpar_codigos(p_codigos);
  v_valor   numeric(10, 2);
  v_lote    bigint;
  v_data    date := coalesce(p_data, public.hoje());
  v_problemas text;
begin
  perform public.exigir_admin();

  if cardinality(v_codigos) = 0 then
    raise exception 'Nenhum pacote bipado.';
  end if;

  select valor_por_pacote into v_valor
    from public.entregadores
   where id = p_entregador_id and ativo and excluido_em is null;
  if not found then
    raise exception 'Entregador não encontrado ou inativo.';
  end if;

  -- Trava os pacotes para ninguém mexer neles ao mesmo tempo
  perform 1 from public.pacotes
   where codigo = any (v_codigos) and situacao in ('estoque', 'com_entregador')
     for update;

  select string_agg(
           c || case
                  when p.id is null then ' (não está no estoque)'
                  else ' (já está com ' || en.nome || ')'
                end,
           ', ' order by c)
    into v_problemas
    from unnest(v_codigos) as c
    left join public.pacotes p
      on p.codigo = c and p.situacao in ('estoque', 'com_entregador')
    left join public.entregadores en on en.id = p.entregador_id
   where p.id is null or p.situacao <> 'estoque';
  if v_problemas is not null then
    raise exception 'Não foi possível dar saída: %', v_problemas;
  end if;

  insert into public.lotes (tipo, data, entregador_id, quantidade)
  values ('saida', v_data, p_entregador_id, cardinality(v_codigos))
  returning id into v_lote;

  insert into public.saidas (pacote_id, codigo, entregador_id, data, valor_entregador, lote_id)
  select p.id, p.codigo, p_entregador_id, v_data, v_valor, v_lote
    from public.pacotes p
   where p.codigo = any (v_codigos) and p.situacao = 'estoque';

  update public.pacotes
     set situacao = 'com_entregador', entregador_id = p_entregador_id, atualizado_em = now()
   where codigo = any (v_codigos) and situacao = 'estoque';

  return v_lote;
end;
$$;

-- ---------------------------------------------------------------------
-- RETORNO: o pacote que não foi entregue volta ao estoque
--   - Entregador: só os próprios pacotes e só os que saíram hoje.
--   - Administrador: qualquer pacote com entregador (para correções).
-- ---------------------------------------------------------------------
create or replace function public.registrar_retorno(
  p_codigos text[],
  p_entregador_id bigint default null,
  p_observacao text default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_codigos    text[] := public.limpar_codigos(p_codigos);
  v_admin      boolean := public.is_admin();
  v_entregador bigint;
  v_lote       bigint;
  v_problemas  text;
begin
  if cardinality(v_codigos) = 0 then
    raise exception 'Nenhum pacote bipado.';
  end if;

  if v_admin then
    v_entregador := p_entregador_id;
    if v_entregador is null then
      raise exception 'Escolha o entregador.';
    end if;
  else
    v_entregador := public.meu_entregador_id();
    if v_entregador is null then
      raise exception 'Acesso negado.';
    end if;
    if not exists (select 1 from public.entregadores
                    where id = v_entregador and ativo and excluido_em is null) then
      raise exception 'Seu acesso está desativado.';
    end if;
  end if;

  perform 1 from public.pacotes
   where codigo = any (v_codigos) and situacao = 'com_entregador'
     for update;

  select string_agg(
           c || case
                  when p.id is null or p.entregador_id <> v_entregador then ' (não está com este entregador)'
                  else ' (saiu em ' || to_char(s.data, 'DD/MM') || ', só pode retornar no mesmo dia)'
                end,
           ', ' order by c)
    into v_problemas
    from unnest(v_codigos) as c
    left join public.pacotes p on p.codigo = c and p.situacao = 'com_entregador'
    left join public.saidas s on s.pacote_id = p.id and s.retornado_em is null
   where p.id is null
      or p.entregador_id <> v_entregador
      or (not v_admin and s.data <> public.hoje());
  if v_problemas is not null then
    raise exception 'Não foi possível registrar o retorno: %', v_problemas;
  end if;

  insert into public.lotes (tipo, data, entregador_id, quantidade, observacao)
  values ('retorno', public.hoje(), v_entregador, cardinality(v_codigos),
          nullif(trim(p_observacao), ''))
  returning id into v_lote;

  update public.saidas s
     set retornado_em = now(), retorno_lote_id = v_lote
    from public.pacotes p
   where s.pacote_id = p.id
     and s.retornado_em is null
     and p.codigo = any (v_codigos)
     and p.situacao = 'com_entregador';

  update public.pacotes
     set situacao = 'estoque', entregador_id = null, atualizado_em = now()
   where codigo = any (v_codigos) and situacao = 'com_entregador';

  return v_lote;
end;
$$;

-- ---------------------------------------------------------------------
-- DEVOLUÇÃO À EMPRESA: só administrador; o pacote precisa estar no estoque
-- e ser daquela empresa
-- ---------------------------------------------------------------------
create or replace function public.registrar_devolucao(
  p_empresa_id bigint,
  p_data date,
  p_codigos text[],
  p_observacao text default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_codigos   text[] := public.limpar_codigos(p_codigos);
  v_data      date := coalesce(p_data, public.hoje());
  v_lote      bigint;
  v_problemas text;
begin
  perform public.exigir_admin();

  if cardinality(v_codigos) = 0 then
    raise exception 'Nenhum pacote bipado.';
  end if;

  perform 1 from public.pacotes
   where codigo = any (v_codigos) and situacao in ('estoque', 'com_entregador')
     for update;

  select string_agg(
           c || case
                  when p.id is null then ' (não está no estoque)'
                  when p.situacao = 'com_entregador' then ' (está com entregador)'
                  else ' (é de outra empresa)'
                end,
           ', ' order by c)
    into v_problemas
    from unnest(v_codigos) as c
    left join public.pacotes p
      on p.codigo = c and p.situacao in ('estoque', 'com_entregador')
   where p.id is null or p.situacao <> 'estoque' or p.empresa_id <> p_empresa_id;
  if v_problemas is not null then
    raise exception 'Não foi possível registrar a devolução: %', v_problemas;
  end if;

  insert into public.lotes (tipo, data, empresa_id, quantidade, observacao)
  values ('devolucao', v_data, p_empresa_id, cardinality(v_codigos),
          nullif(trim(p_observacao), ''))
  returning id into v_lote;

  update public.pacotes
     set situacao = 'devolvido', data_devolucao = v_data,
         devolucao_lote_id = v_lote, atualizado_em = now()
   where codigo = any (v_codigos) and situacao = 'estoque';

  return v_lote;
end;
$$;

-- ---------------------------------------------------------------------
-- Resumos para as telas (security_invoker: respeitam a RLS de quem consulta)
-- ---------------------------------------------------------------------

-- Cartão por empresa na tela Estoque
create view public.resumo_empresas
with (security_invoker = true)
as
select e.id as empresa_id,
       e.nome,
       count(p.id)                                               as entradas,
       count(p.id) filter (where p.situacao = 'estoque')         as em_estoque,
       count(p.id) filter (where p.situacao = 'com_entregador')  as entregues,
       count(p.id) filter (where p.situacao = 'devolvido')       as devolvidos,
       coalesce(sum(p.valor_empresa) filter (where p.situacao = 'com_entregador'), 0) as valor_entregues
  from public.empresas e
  left join public.pacotes p on p.empresa_id = e.id
 where e.excluido_em is null
 group by e.id, e.nome;

-- Por entregador e por dia: saiu, retornou, entregues e valor (extrato)
create view public.resumo_entregador_dia
with (security_invoker = true)
as
select s.entregador_id,
       s.data,
       count(*)                                              as saiu,
       count(*) filter (where s.retornado_em is not null)    as retornou,
       count(*) filter (where s.retornado_em is null)        as entregues,
       coalesce(sum(s.valor_entregador) filter (where s.retornado_em is null), 0) as valor
  from public.saidas s
 group by s.entregador_id, s.data;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.lotes   enable row level security;
alter table public.pacotes enable row level security;
alter table public.saidas  enable row level security;

create policy "lotes: admin vê todos"
  on public.lotes for select to authenticated
  using ((select public.is_admin()));

create policy "lotes: entregador vê os dele"
  on public.lotes for select to authenticated
  using (entregador_id = (select public.meu_entregador_id()));

create policy "pacotes: só admin vê"
  on public.pacotes for select to authenticated
  using ((select public.is_admin()));

create policy "saidas: admin vê todas"
  on public.saidas for select to authenticated
  using ((select public.is_admin()));

create policy "saidas: entregador vê as dele"
  on public.saidas for select to authenticated
  using (entregador_id = (select public.meu_entregador_id()));

-- Só leitura pela API. Gravação apenas pelas funções registrar_*().
revoke all on public.lotes, public.pacotes, public.saidas from anon, authenticated;
grant select on public.lotes, public.pacotes, public.saidas to authenticated;
revoke all on public.resumo_empresas, public.resumo_entregador_dia from anon, authenticated;
grant select on public.resumo_empresas, public.resumo_entregador_dia to authenticated;

revoke execute on function
  public.hoje(),
  public.limpar_codigos(text[]),
  public.exigir_admin(),
  public.situacao_pacotes(text[]),
  public.registrar_entrada(bigint, date, text[], text),
  public.registrar_saida(bigint, date, text[]),
  public.registrar_retorno(text[], bigint, text),
  public.registrar_devolucao(bigint, date, text[], text)
from public, anon;

grant execute on function
  public.hoje(),
  public.limpar_codigos(text[]),
  public.exigir_admin(),
  public.situacao_pacotes(text[]),
  public.registrar_entrada(bigint, date, text[], text),
  public.registrar_saida(bigint, date, text[]),
  public.registrar_retorno(text[], bigint, text),
  public.registrar_devolucao(bigint, date, text[], text)
to authenticated;

-- ---------------------------------------------------------------------
-- Tempo real: as telas atualizam sozinhas quando alguém bipa
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.lotes, public.saidas;
  end if;
end;
$$;
