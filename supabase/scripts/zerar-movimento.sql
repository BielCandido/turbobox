-- =====================================================================
-- ZERAR O MOVIMENTO (usar UMA VEZ, antes de começar a usar de verdade)
--
-- Apaga TODOS os pacotes, saídas, lançamentos, recebimentos/pagamentos e
-- fechamentos. Mantém as empresas, os entregadores e os logins.
-- Também apaga de vez as empresas que já estavam excluídas no app.
--
-- NÃO TEM COMO DESFAZER. Antes, baixe as planilhas no app (Início → Planilhas)
-- ou rode o backup, se quiser guardar alguma coisa.
--
-- Como usar: painel do Supabase → SQL Editor → cole tudo → Run.
-- =====================================================================
begin;

truncate table
  public.saidas,
  public.pacotes,
  public.lotes,
  public.baixas,
  public.fechamentos_dia,
  public.fechamentos_quinzena
restart identity;

delete from public.empresas where excluido_em is not null;

commit;

-- Conferência: tudo deve dar 0
select
  (select count(*) from public.pacotes) as pacotes,
  (select count(*) from public.saidas)  as saidas,
  (select count(*) from public.lotes)   as lancamentos,
  (select count(*) from public.baixas)  as baixas;
