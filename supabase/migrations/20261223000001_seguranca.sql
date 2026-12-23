-- =====================================================================
-- Segurança: a conferência de período fechado é interna.
-- Um entregador logado podia chamar exigir_periodo_aberto direto e, pela mensagem de erro,
-- descobrir o nome de empresas e de outros entregadores com quinzena fechada.
-- As operações (entrada, saída, retorno…) continuam usando a função normalmente.
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================
revoke execute on function public.exigir_periodo_aberto(date[], bigint[], bigint[])
  from public, anon, authenticated;
