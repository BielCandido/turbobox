-- =====================================================================
-- TurboBox Simples — Etapa 3: financeiro, baixas e fechamentos
-- =====================================================================
--   - Quinzenas: 1ª = dias 1 a 15; 2ª = dia 16 até o fim do mês.
--   - A receber da empresa = pacotes dela entregues no período × valor congelado na entrada.
--   - A pagar ao entregador = pacotes entregues por ele no período × valor congelado na saída.
--   - Baixas: cada "marcar como recebido/pago" vira uma baixa. Pendente = total − baixas.
--     Pode haver mais de uma (pagamento parcial). "Desfazer" exclui a baixa (exclusão lógica).
--   - Fechamento do dia: bloqueia criar ou desfazer lançamentos daquele dia.
--   - Fechamento da quinzena (por empresa ou por entregador): bloqueia só os
--     lançamentos que mexem com aquela empresa ou aquele entregador no período.
--   - Baixas podem ser feitas mesmo com o período fechado.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Quinzena de uma data
-- ---------------------------------------------------------------------
create or replace function public.inicio_quinzena(p_data date)
returns date
language sql
immutable
set search_path = ''
as $$
  select case when extract(day from p_data) <= 15
              then date_trunc('month', p_data)::date
              else date_trunc('month', p_data)::date + 15 end;
$$;

create or replace function public.fim_quinzena(p_inicio date)
returns date
language sql
immutable
set search_path = ''
as $$
  select case when extract(day from p_inicio) = 1
              then p_inicio + 14
              else (date_trunc('month', p_inicio) + interval '1 month - 1 day')::date end;
$$;

-- ---------------------------------------------------------------------
-- Fechamentos
-- ---------------------------------------------------------------------
create table public.fechamentos_dia (
  data         date primary key,
  fechado_em   timestamptz not null default now(),
  fechado_por  uuid references auth.users (id) default auth.uid()
);

create table public.fechamentos_quinzena (
  tipo            text not null check (tipo in ('empresa', 'entregador')),
  referencia_id   bigint not null,
  periodo_inicio  date not null check (extract(day from periodo_inicio) in (1, 16)),
  fechado_em      timestamptz not null default now(),
  fechado_por     uuid references auth.users (id) default auth.uid(),
  primary key (tipo, referencia_id, periodo_inicio)
);

-- ---------------------------------------------------------------------
-- Baixas (recebido da empresa / pago ao entregador)
-- ---------------------------------------------------------------------
create table public.baixas (
  id              bigint generated always as identity primary key,
  tipo            text not null check (tipo in ('receber', 'pagar')),
  referencia_id   bigint not null,
  periodo_inicio  date not null check (extract(day from periodo_inicio) in (1, 16)),
  valor           numeric(10, 2) not null check (valor > 0),
  data            date not null default public.hoje(),
  observacao      text,
  criado_em       timestamptz not null default now(),
  criado_por      uuid references auth.users (id) default auth.uid(),
  excluido_em     timestamptz,
  excluido_por    uuid references auth.users (id)
);

create index baixas_ref_idx on public.baixas (tipo, referencia_id, periodo_inicio);

-- Lotes ganham exclusão lógica ("desfazer lançamento")
alter table public.lotes
  add column excluido_em  timestamptz,
  add column excluido_por uuid references auth.users (id);

-- ---------------------------------------------------------------------
-- Entregas com a empresa (admin). Base de todos os cálculos.
-- ---------------------------------------------------------------------
create view public.entregas
with (security_invoker = true)
as
select s.id,
       s.data,
       s.entregador_id,
       s.valor_entregador,
       s.retornado_em,
       p.empresa_id,
       p.valor_empresa,
       p.codigo
  from public.saidas s
  join public.pacotes p on p.id = s.pacote_id;

-- ---------------------------------------------------------------------
-- Conferência de bloqueios (usada por todas as operações)
-- ---------------------------------------------------------------------
create or replace function public.exigir_periodo_aberto(
  p_datas date[],
  p_empresas bigint[],
  p_entregadores bigint[]
)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_msg text;
begin
  select string_agg(to_char(data, 'DD/MM'), ', ' order by data) into v_msg
    from public.fechamentos_dia
   where data = any (p_datas);
  if v_msg is not null then
    raise exception 'O dia % está fechado. Reabra o dia para fazer alterações.', v_msg;
  end if;

  select string_agg(
           case f.tipo when 'empresa' then 'empresa ' || e.nome else 'entregador ' || en.nome end
           || ' (' || to_char(f.periodo_inicio, 'DD/MM') || ' a '
           || to_char(public.fim_quinzena(f.periodo_inicio), 'DD/MM') || ')',
           ', ')
    into v_msg
    from public.fechamentos_quinzena f
    left join public.empresas e on f.tipo = 'empresa' and e.id = f.referencia_id
    left join public.entregadores en on f.tipo = 'entregador' and en.id = f.referencia_id
   where f.periodo_inicio in (select distinct public.inicio_quinzena(d) from unnest(p_datas) d)
     and ((f.tipo = 'empresa' and f.referencia_id = any (p_empresas))
       or (f.tipo = 'entregador' and f.referencia_id = any (p_entregadores)));
  if v_msg is not null then
    raise exception 'Quinzena fechada: %. Reabra a quinzena para fazer alterações.', v_msg;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- As operações da etapa 2 passam a respeitar os fechamentos.
-- (Mesmas regras de antes, mais a conferência de período.)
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
  v_data    date := coalesce(p_data, public.hoje());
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

  perform public.exigir_periodo_aberto(array[v_data], array[p_empresa_id], '{}');

  select string_agg(codigo, ', ' order by codigo) into v_repetidos
    from public.pacotes
   where codigo = any (v_codigos) and situacao in ('estoque', 'com_entregador');
  if v_repetidos is not null then
    raise exception 'Estes pacotes já estão no estoque ou com entregador: %', v_repetidos;
  end if;

  insert into public.lotes (tipo, data, empresa_id, quantidade, observacao)
  values ('entrada', v_data, p_empresa_id, cardinality(v_codigos), nullif(trim(p_observacao), ''))
  returning id into v_lote;

  insert into public.pacotes (codigo, empresa_id, valor_empresa, data_entrada, entrada_lote_id)
  select c, p_empresa_id, v_valor, v_data, v_lote
    from unnest(v_codigos) as c;

  return v_lote;
end;
$$;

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
  v_codigos   text[] := public.limpar_codigos(p_codigos);
  v_valor     numeric(10, 2);
  v_lote      bigint;
  v_data      date := coalesce(p_data, public.hoje());
  v_problemas text;
  v_empresas  bigint[];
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

  select array_agg(distinct empresa_id) into v_empresas
    from public.pacotes where codigo = any (v_codigos) and situacao = 'estoque';
  perform public.exigir_periodo_aberto(array[v_data], v_empresas, array[p_entregador_id]);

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
  v_datas      date[];
  v_empresas   bigint[];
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

  -- O retorno muda os entregues do dia da saída: esse dia (e hoje) precisam estar abertos
  select array_agg(distinct s.data) || public.hoje(), array_agg(distinct p.empresa_id)
    into v_datas, v_empresas
    from public.pacotes p
    join public.saidas s on s.pacote_id = p.id and s.retornado_em is null
   where p.codigo = any (v_codigos) and p.situacao = 'com_entregador';
  perform public.exigir_periodo_aberto(v_datas, v_empresas, array[v_entregador]);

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

  perform public.exigir_periodo_aberto(array[v_data], array[p_empresa_id], '{}');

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
-- DESFAZER LANÇAMENTO (excluir lote)
-- Só é possível se os pacotes daquele lote não andaram depois.
-- ---------------------------------------------------------------------
create or replace function public.desfazer_lote(p_lote_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  l          public.lotes;
  v_n        integer;
  v_datas    date[];
  v_empresas bigint[];
begin
  perform public.exigir_admin();

  select * into l from public.lotes where id = p_lote_id and excluido_em is null for update;
  if not found then
    raise exception 'Lançamento não encontrado ou já desfeito.';
  end if;

  if l.tipo = 'entrada' then
    perform public.exigir_periodo_aberto(array[l.data], array[l.empresa_id], '{}');
    select count(*) into v_n from public.pacotes p
     where p.entrada_lote_id = l.id
       and (p.situacao <> 'estoque'
            or exists (select 1 from public.saidas s where s.pacote_id = p.id));
    if v_n > 0 then
      raise exception 'Não dá para desfazer: % pacote(s) desta entrada já saíram para entregador ou foram devolvidos.', v_n;
    end if;
    delete from public.pacotes where entrada_lote_id = l.id;

  elsif l.tipo = 'saida' then
    select count(*) into v_n from public.saidas where lote_id = l.id and retornado_em is not null;
    if v_n > 0 then
      raise exception 'Não dá para desfazer: % pacote(s) desta saída já retornaram. Desfaça o retorno primeiro.', v_n;
    end if;
    select array_agg(distinct p.empresa_id) into v_empresas
      from public.saidas s join public.pacotes p on p.id = s.pacote_id where s.lote_id = l.id;
    perform public.exigir_periodo_aberto(array[l.data], v_empresas, array[l.entregador_id]);
    update public.pacotes p
       set situacao = 'estoque', entregador_id = null, atualizado_em = now()
      from public.saidas s
     where s.lote_id = l.id and s.pacote_id = p.id;
    delete from public.saidas where lote_id = l.id;

  elsif l.tipo = 'retorno' then
    select count(*) into v_n
      from public.saidas s join public.pacotes p on p.id = s.pacote_id
     where s.retorno_lote_id = l.id
       and (p.situacao <> 'estoque'
            or exists (select 1 from public.saidas s2 where s2.pacote_id = p.id and s2.id > s.id));
    if v_n > 0 then
      raise exception 'Não dá para desfazer: % pacote(s) deste retorno já saíram de novo ou foram devolvidos.', v_n;
    end if;
    select array_agg(distinct s.data) || l.data, array_agg(distinct p.empresa_id)
      into v_datas, v_empresas
      from public.saidas s join public.pacotes p on p.id = s.pacote_id
     where s.retorno_lote_id = l.id;
    perform public.exigir_periodo_aberto(v_datas, v_empresas, array[l.entregador_id]);
    update public.pacotes p
       set situacao = 'com_entregador', entregador_id = s.entregador_id, atualizado_em = now()
      from public.saidas s
     where s.retorno_lote_id = l.id and s.pacote_id = p.id;
    update public.saidas set retornado_em = null, retorno_lote_id = null where retorno_lote_id = l.id;

  elsif l.tipo = 'devolucao' then
    perform public.exigir_periodo_aberto(array[l.data], array[l.empresa_id], '{}');
    -- Se o código já entrou de novo depois, não dá para voltar o antigo ao estoque
    select count(*) into v_n from public.pacotes p
     where p.devolucao_lote_id = l.id
       and exists (select 1 from public.pacotes p2
                    where p2.codigo = p.codigo and p2.situacao in ('estoque', 'com_entregador'));
    if v_n > 0 then
      raise exception 'Não dá para desfazer: % pacote(s) desta devolução já entraram de novo.', v_n;
    end if;
    update public.pacotes
       set situacao = 'estoque', data_devolucao = null, devolucao_lote_id = null, atualizado_em = now()
     where devolucao_lote_id = l.id;
  end if;

  update public.lotes set excluido_em = now(), excluido_por = auth.uid() where id = l.id;
end;
$$;

-- ---------------------------------------------------------------------
-- Fechar / reabrir
-- ---------------------------------------------------------------------
create or replace function public.fechar_dia(p_data date, p_fechar boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  if p_fechar then
    insert into public.fechamentos_dia (data) values (p_data) on conflict (data) do nothing;
  else
    delete from public.fechamentos_dia where data = p_data;
  end if;
end;
$$;

create or replace function public.fechar_quinzena(
  p_tipo text,
  p_referencia_id bigint,
  p_periodo_inicio date,
  p_fechar boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  if p_fechar then
    insert into public.fechamentos_quinzena (tipo, referencia_id, periodo_inicio)
    values (p_tipo, p_referencia_id, public.inicio_quinzena(p_periodo_inicio))
    on conflict do nothing;
  else
    delete from public.fechamentos_quinzena
     where tipo = p_tipo and referencia_id = p_referencia_id
       and periodo_inicio = public.inicio_quinzena(p_periodo_inicio);
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Resumo financeiro de uma quinzena (tela Financeiro)
-- ---------------------------------------------------------------------
create or replace function public.resumo_quinzena(p_periodo_inicio date)
returns table (
  tipo           text,
  referencia_id  bigint,
  nome           text,
  entregues      bigint,
  total          numeric,
  baixado        numeric,
  pendente       numeric,
  fechada        boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ini date := public.inicio_quinzena(p_periodo_inicio);
  v_fim date := public.fim_quinzena(public.inicio_quinzena(p_periodo_inicio));
begin
  perform public.exigir_admin();

  return query
  with mov as (
    select 'empresa'::text as tipo, p.empresa_id as ref, count(*) as n, sum(p.valor_empresa) as v
      from public.saidas s join public.pacotes p on p.id = s.pacote_id
     where s.data between v_ini and v_fim and s.retornado_em is null
     group by p.empresa_id
    union all
    select 'entregador', s.entregador_id, count(*), sum(s.valor_entregador)
      from public.saidas s
     where s.data between v_ini and v_fim and s.retornado_em is null
     group by s.entregador_id
  ),
  bx as (
    select case b.tipo when 'receber' then 'empresa' else 'entregador' end as tipo,
           b.referencia_id as ref, sum(b.valor) as v
      from public.baixas b
     where b.periodo_inicio = v_ini and b.excluido_em is null
     group by 1, 2
  ),
  refs as (
    select 'empresa'::text as tipo, e.id as ref, e.nome
      from public.empresas e where e.excluido_em is null
    union all
    select 'entregador', en.id, en.nome
      from public.entregadores en where en.excluido_em is null
  )
  select r.tipo, r.ref, r.nome,
         coalesce(m.n, 0)::bigint,
         coalesce(m.v, 0)::numeric,
         coalesce(b.v, 0)::numeric,
         (coalesce(m.v, 0) - coalesce(b.v, 0))::numeric,
         exists (select 1 from public.fechamentos_quinzena f
                  where f.tipo = r.tipo and f.referencia_id = r.ref and f.periodo_inicio = v_ini)
    from refs r
    left join mov m on m.tipo = r.tipo and m.ref = r.ref
    left join bx b on b.tipo = r.tipo and b.ref = r.ref
   where m.n is not null or b.v is not null
      or exists (select 1 from public.fechamentos_quinzena f
                  where f.tipo = r.tipo and f.referencia_id = r.ref and f.periodo_inicio = v_ini)
   order by r.tipo, r.nome;
end;
$$;

-- ---------------------------------------------------------------------
-- Relatório dia a dia de uma empresa ou entregador na quinzena
-- (entregador pode pedir o próprio)
-- ---------------------------------------------------------------------
create or replace function public.relatorio_quinzena(
  p_tipo text,
  p_referencia_id bigint,
  p_periodo_inicio date
)
returns table (
  data       date,
  saiu       bigint,
  retornou   bigint,
  entregues  bigint,
  valor      numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ini date := public.inicio_quinzena(p_periodo_inicio);
  v_fim date := public.fim_quinzena(public.inicio_quinzena(p_periodo_inicio));
begin
  if not (public.is_admin()
          or (p_tipo = 'entregador' and p_referencia_id = public.meu_entregador_id())) then
    raise exception 'Acesso negado.';
  end if;

  if p_tipo = 'empresa' then
    return query
    select s.data, count(*), count(*) filter (where s.retornado_em is not null),
           count(*) filter (where s.retornado_em is null),
           coalesce(sum(p.valor_empresa) filter (where s.retornado_em is null), 0)
      from public.saidas s join public.pacotes p on p.id = s.pacote_id
     where p.empresa_id = p_referencia_id and s.data between v_ini and v_fim
     group by s.data order by s.data;
  else
    return query
    select s.data, count(*), count(*) filter (where s.retornado_em is not null),
           count(*) filter (where s.retornado_em is null),
           coalesce(sum(s.valor_entregador) filter (where s.retornado_em is null), 0)
      from public.saidas s
     where s.entregador_id = p_referencia_id and s.data between v_ini and v_fim
     group by s.data order by s.data;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Totais gerais para a tela Início
-- ---------------------------------------------------------------------
create or replace function public.totais_gerais()
returns table (a_receber numeric, recebido numeric, a_pagar numeric, pago numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  return query
  select
    (select coalesce(sum(p.valor_empresa), 0) from public.saidas s
       join public.pacotes p on p.id = s.pacote_id where s.retornado_em is null)
      - (select coalesce(sum(valor), 0) from public.baixas where tipo = 'receber' and excluido_em is null),
    (select coalesce(sum(valor), 0) from public.baixas where tipo = 'receber' and excluido_em is null),
    (select coalesce(sum(s.valor_entregador), 0) from public.saidas s where s.retornado_em is null)
      - (select coalesce(sum(valor), 0) from public.baixas where tipo = 'pagar' and excluido_em is null),
    (select coalesce(sum(valor), 0) from public.baixas where tipo = 'pagar' and excluido_em is null);
end;
$$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.fechamentos_dia      enable row level security;
alter table public.fechamentos_quinzena enable row level security;
alter table public.baixas               enable row level security;

create policy "fechamentos_dia: admin vê"
  on public.fechamentos_dia for select to authenticated
  using ((select public.is_admin()));

create policy "fechamentos_quinzena: admin vê"
  on public.fechamentos_quinzena for select to authenticated
  using ((select public.is_admin()));

create policy "baixas: admin faz tudo"
  on public.baixas for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "baixas: entregador vê os pagamentos dele"
  on public.baixas for select to authenticated
  using (tipo = 'pagar' and referencia_id = (select public.meu_entregador_id())
         and excluido_em is null);

revoke all on public.fechamentos_dia, public.fechamentos_quinzena, public.baixas, public.entregas
  from anon, authenticated;
grant select on public.fechamentos_dia, public.fechamentos_quinzena, public.entregas to authenticated;
-- Baixas: o admin grava direto (protegido pela RLS); exclusão é lógica, então sem DELETE
grant select, insert, update on public.baixas to authenticated;

revoke execute on function
  public.inicio_quinzena(date),
  public.fim_quinzena(date),
  public.exigir_periodo_aberto(date[], bigint[], bigint[]),
  public.desfazer_lote(bigint),
  public.fechar_dia(date, boolean),
  public.fechar_quinzena(text, bigint, date, boolean),
  public.resumo_quinzena(date),
  public.relatorio_quinzena(text, bigint, date),
  public.totais_gerais()
from public, anon;

grant execute on function
  public.inicio_quinzena(date),
  public.fim_quinzena(date),
  public.exigir_periodo_aberto(date[], bigint[], bigint[]),
  public.desfazer_lote(bigint),
  public.fechar_dia(date, boolean),
  public.fechar_quinzena(text, bigint, date, boolean),
  public.resumo_quinzena(date),
  public.relatorio_quinzena(text, bigint, date),
  public.totais_gerais()
to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.baixas, public.fechamentos_dia, public.fechamentos_quinzena;
  end if;
end;
$$;
