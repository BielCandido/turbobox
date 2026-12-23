// Testa as migrações do banco num Postgres em memória (PGlite), sem tocar no Supabase.
// Simula o login do Supabase (auth.uid) e os papéis anon/authenticated.
// Rodar: npm run testar:banco
import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const repo = fileURLToPath(new URL('../supabase/migrations/', import.meta.url))
const db = new PGlite()

await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth; create schema extensions;
  grant usage on schema auth, public to anon, authenticated;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('teste.uid', true), '')::uuid $$;
  grant execute on function auth.uid() to anon, authenticated;
`)
for (const f of fs.readdirSync(repo).sort()) await db.exec(fs.readFileSync(repo + f, 'utf8'))

const ADM = '00000000-0000-0000-0000-00000000000a'
const W = '00000000-0000-0000-0000-00000000000b'
const Z = '00000000-0000-0000-0000-00000000000c'
await db.exec(`
  insert into auth.users values ('${ADM}','adm@x'),('${W}','w@x'),('${Z}','z@x');
  insert into perfis (id,papel,nome,login) values ('${ADM}','admin','Adm','adm'),('${W}','entregador','W','w'),('${Z}','entregador','Z','z');
  insert into empresas (nome, valor_por_pacote) values ('A', 2.50), ('B', 3.00);
  insert into entregadores (usuario_id, nome, valor_por_pacote) values ('${W}','W',2.00),('${Z}','Z',2.00);
`)

let falhas = 0
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALHA') + ' ' + msg); if (!cond) falhas++ }

async function como(uid, sql, params) {
  await db.exec(`reset role; select set_config('teste.uid', '${uid ?? ''}', false); set role ${uid ? 'authenticated' : 'anon'};`)
  try { return { linhas: (await db.query(sql, params)).rows } }
  catch (e) { return { erro: e.message } }
  finally { await db.exec('reset role') }
}

const cod = (pref, n, ini = 1) => Array.from({ length: n }, (_, i) => `${pref}${String(i + ini).padStart(4, '0')}`)
const A = cod('A', 100), B = cod('B', 50)

// Teste de aceite da especificação, adaptado para pacotes
let r = await como(ADM, `select registrar_entrada(1, '2026-12-01', $1)`, [A]); ok(!r.erro, 'entrada de 100 da empresa A ' + (r.erro ?? ''))
r = await como(ADM, `select registrar_entrada(2, '2026-12-02', $1)`, [B]); ok(!r.erro, 'entrada de 50 da empresa B ' + (r.erro ?? ''))
r = await como(ADM, `select registrar_entrada(1, null, $1)`, [['A0001']]); ok(/já estão no estoque/.test(r.erro), 'recusa entrada de código já no estoque')
r = await como(ADM, `select registrar_entrada(1, null, $1)`, [[' ', '']]); ok(/Nenhum pacote/.test(r.erro), 'recusa lista vazia')

const saida = [...A, ...B.slice(0, 20)] // 120 pacotes
r = await como(ADM, `select registrar_saida(1, current_date, $1)`, [[...saida, 'X9999']]); ok(/X9999 \(não está no estoque\)/.test(r.erro), 'recusa saída de código fora do estoque')
r = await como(ADM, `select registrar_saida(1, hoje(), $1)`, [saida]); ok(!r.erro, 'saída de 120 para W ' + (r.erro ?? ''))
r = await como(ADM, `select registrar_saida(2, hoje(), $1)`, [['A0001']]); ok(/já está com W/.test(r.erro), 'avisa que o pacote já está com outro entregador')

// Retorno pelo próprio entregador
r = await como(Z, `select registrar_retorno($1)`, [['B0001']]); ok(/não está com este entregador/.test(r.erro), 'entregador Z não retorna pacote do W')
r = await como(W, `select registrar_retorno($1)`, [B.slice(10, 20)]); ok(!r.erro, 'W retorna 10 pacotes ' + (r.erro ?? ''))
r = await como(W, `select registrar_retorno($1)`, [['B0011']]); ok(!!r.erro, 'não retorna o mesmo pacote duas vezes')

r = await como(ADM, `select registrar_devolucao(2, null, $1)`, [['A0050']]); ok(/está com entregador/.test(r.erro), 'devolução recusa pacote com entregador')
r = await como(ADM, `select registrar_devolucao(1, null, $1)`, [['B0030']]); ok(/outra empresa/.test(r.erro), 'devolução recusa pacote de outra empresa')
r = await como(ADM, `select registrar_devolucao(2, '2026-12-04', $1)`, [B.slice(40, 50)]); ok(!r.erro, 'devolução de 10 à empresa B ' + (r.erro ?? ''))

r = await como(ADM, `select * from resumo_empresas order by nome`)
const [ra, rb] = r.linhas
const estoque = (await como(ADM, `select count(*)::int n from pacotes where situacao='estoque'`)).linhas[0].n
ok(estoque === 30, `estoque total = 30 (deu ${estoque})`)
ok(Number(ra.entregues) === 100 && Number(rb.entregues) === 10, `entregues A=100, B=10 (deu ${ra.entregues}, ${rb.entregues})`)
ok(Number(rb.em_estoque) === 30, `empresa B com 30 em estoque (deu ${rb.em_estoque})`)
ok(Number(ra.valor_entregues) === 250 && Number(rb.valor_entregues) === 30, `a receber A=250, B=30 (deu ${ra.valor_entregues}, ${rb.valor_entregues})`)
r = await como(W, `select * from resumo_entregador_dia`)
ok(r.linhas.length === 1 && Number(r.linhas[0].entregues) === 110 && Number(r.linhas[0].valor) === 220, `W: 110 entregues, R$ 220 (deu ${JSON.stringify(r.linhas)})`)

// Valor congelado: mudar o preço não altera o histórico
await db.exec(`update empresas set valor_por_pacote = 9 where id = 1; update entregadores set valor_por_pacote = 9 where id = 1;`)
r = await como(ADM, `select valor_entregues from resumo_empresas where nome='A'`); ok(Number(r.linhas[0].valor_entregues) === 250, 'mudar o preço da empresa não altera o que já entrou')
r = await como(W, `select valor from resumo_entregador_dia`); ok(Number(r.linhas[0].valor) === 220, 'mudar o preço do entregador não altera o que já saiu')

// Segurança
r = await como(W, `select count(*)::int n from pacotes`); ok(r.linhas?.[0].n === 0, 'entregador não vê a tabela de pacotes')
r = await como(W, `select count(*)::int n from resumo_empresas`); ok(r.linhas?.[0].n === 0, 'entregador não vê o resumo das empresas')
r = await como(Z, `select count(*)::int n from saidas`); ok(r.linhas?.[0].n === 0, 'Z não vê as saídas do W')
r = await como(W, `select count(*)::int n from saidas`); ok(r.linhas?.[0].n === 120, 'W vê as próprias 120 saídas')
r = await como(W, `insert into saidas (pacote_id,codigo,entregador_id,data,valor_entregador,lote_id) values (1,'x',1,current_date,1,1)`); ok(!!r.erro, 'entregador não grava direto em saidas')
r = await como(ADM, `update pacotes set situacao='estoque'`); ok(!!r.erro, 'nem o admin grava direto em pacotes (só pelas funções)')
r = await como(W, `select registrar_entrada(1, null, $1)`, [['Q1']]); ok(/Somente o administrador/.test(r.erro), 'entregador não registra entrada')
r = await como(W, `select registrar_saida(1, null, $1)`, [['A0002']]); ok(/Somente o administrador/.test(r.erro), 'entregador não registra saída')
r = await como(W, `select * from situacao_pacotes($1)`, [['A0001', 'B0030']]); ok(r.linhas?.length === 1 && r.linhas[0].empresa === null, 'entregador só consulta os próprios pacotes, sem ver a empresa')
r = await como(null, `select count(*) from saidas`); ok(!!r.erro, 'visitante sem login não lê saidas')
r = await como(null, `select registrar_retorno($1)`, [['A0001']]); ok(!!r.erro, 'visitante sem login não registra retorno')

// Retorno de pacote que saiu em outro dia: entregador não pode, admin pode
await db.exec(`update saidas set data = data - 1 where codigo = 'A0001'`)
r = await como(W, `select registrar_retorno($1)`, [['A0001']]); ok(/só pode retornar no mesmo dia/.test(r.erro), 'entregador não retorna pacote de outro dia')
r = await como(ADM, `select registrar_retorno($1, 1)`, [['A0001']]); ok(!r.erro, 'admin pode retornar pacote de outro dia (correção) ' + (r.erro ?? ''))

// Código pode voltar a ser usado depois de devolvido
r = await como(ADM, `select registrar_entrada(2, null, $1)`, [['B0041']]); ok(!r.erro, 'código devolvido pode entrar de novo ' + (r.erro ?? ''))
r = await como(ADM, `select * from situacao_pacotes($1)`, [['B0041']]); ok(r.linhas?.[0]?.situacao === 'estoque', 'consulta mostra a situação atual do código reusado')

// Repetidos na mesma lista contam uma vez
r = await como(ADM, `select limpar_codigos($1) c`, [[' x ', 'y', 'x', '', null]]); ok(JSON.stringify(r.linhas[0].c) === '["x","y"]', 'limpa espaços, vazios e repetidos ' + JSON.stringify(r.linhas?.[0]))

// =====================================================================
console.log('\n--- Etapa 3: financeiro e fechamentos ---')
const val = (x) => Number(x)
const dataStr = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10))

r = await como(ADM, `select inicio_quinzena('2026-12-20') a, fim_quinzena('2026-12-16') b, fim_quinzena('2026-02-01') c, fim_quinzena('2026-02-16') d, inicio_quinzena('2026-12-15') e`)
const q = r.linhas[0]
ok(dataStr(q.a) === '2026-12-16' && dataStr(q.b) === '2026-12-31' && dataStr(q.c) === '2026-02-15' && dataStr(q.d) === '2026-02-28' && dataStr(q.e) === '2026-12-01', 'quinzenas: 1 a 15 e 16 ao fim do mês ' + JSON.stringify(q))

// Cenário em novembro: empresa C (R$ 3,00) e entregador Z (R$ 2,00)
await db.exec(`insert into empresas (nome, valor_por_pacote) values ('C', 3.00)`)
const C = cod('C', 10)
r = await como(ADM, `select registrar_entrada(3, '2026-11-02', $1)`, [C]); ok(!r.erro, 'entrada de 10 da empresa C em 02/11 ' + (r.erro ?? ''))
r = await como(ADM, `select registrar_saida(2, '2026-11-03', $1) id`, [C]); ok(!r.erro, 'saída de 10 para Z em 03/11 ' + (r.erro ?? ''))
const loteSaidaZ = r.linhas?.[0].id
r = await como(ADM, `select registrar_retorno($1, 2) id`, [C.slice(8)]); ok(!r.erro, 'retorno de 2 do Z ' + (r.erro ?? ''))
const loteRetornoZ = r.linhas?.[0].id

r = await como(ADM, `select * from resumo_quinzena('2026-11-05')`)
const rc = r.linhas?.find((x) => x.tipo === 'empresa' && x.nome === 'C')
const rz = r.linhas?.find((x) => x.tipo === 'entregador' && x.nome === 'Z')
ok(val(rc?.entregues) === 8 && val(rc?.total) === 24, `quinzena: empresa C com 8 entregues = R$ 24 (deu ${rc?.entregues}, ${rc?.total})`)
ok(val(rz?.entregues) === 8 && val(rz?.total) === 16, `quinzena: Z com 8 entregues = R$ 16 (deu ${rz?.entregues}, ${rz?.total})`)
ok(!r.linhas?.some((x) => x.nome === 'A'), 'quinzena de novembro não mistura entregas de dezembro')

// Baixas
r = await como(ADM, `insert into baixas (tipo, referencia_id, periodo_inicio, valor) values ('receber', 3, '2026-11-01', 10) returning id`); ok(!r.erro, 'admin marca R$ 10 recebido da empresa C ' + (r.erro ?? ''))
const baixaC = r.linhas?.[0].id
r = await como(ADM, `select pendente, baixado from resumo_quinzena('2026-11-01') where tipo='empresa' and nome='C'`)
ok(val(r.linhas[0].pendente) === 14 && val(r.linhas[0].baixado) === 10, 'pendente da empresa C = R$ 14 depois de receber R$ 10')
r = await como(ADM, `insert into baixas (tipo, referencia_id, periodo_inicio, valor) values ('pagar', 2, '2026-11-01', 16)`); ok(!r.erro, 'admin marca R$ 16 pago ao Z')
r = await como(Z, `select tipo, valor from baixas`); ok(r.linhas?.length === 1 && r.linhas[0].tipo === 'pagar', 'Z vê só o próprio pagamento, não o recebido da empresa')
r = await como(W, `select count(*)::int n from baixas`); ok(r.linhas?.[0].n === 0, 'W não vê pagamentos do Z')
r = await como(Z, `insert into baixas (tipo, referencia_id, periodo_inicio, valor) values ('pagar', 2, '2026-11-01', 999)`); ok(!!r.erro, 'entregador não registra pagamento para si')
r = await como(ADM, `update baixas set excluido_em = now() where id = $1`, [baixaC]); ok(!r.erro, 'desfazer baixa (exclusão lógica)')
r = await como(ADM, `select pendente from resumo_quinzena('2026-11-01') where tipo='empresa' and nome='C'`); ok(val(r.linhas[0].pendente) === 24, 'depois de desfazer, volta a R$ 24 pendente')
r = await como(ADM, `delete from baixas where id = $1`, [baixaC]); ok(!!r.erro, 'baixa não é apagada de vez')

// Relatório dia a dia
r = await como(Z, `select * from relatorio_quinzena('entregador', 2, '2026-11-01')`)
ok(r.linhas?.length === 1 && val(r.linhas[0].saiu) === 10 && val(r.linhas[0].retornou) === 2 && val(r.linhas[0].valor) === 16, 'Z vê o próprio relatório: saiu 10, retornou 2, R$ 16')
r = await como(Z, `select * from relatorio_quinzena('entregador', 1, '2026-11-01')`); ok(/Acesso negado/.test(r.erro), 'Z não vê o relatório do W')
r = await como(Z, `select * from relatorio_quinzena('empresa', 3, '2026-11-01')`); ok(/Acesso negado/.test(r.erro), 'entregador não vê relatório de empresa')
r = await como(ADM, `select * from relatorio_quinzena('empresa', 3, '2026-11-01')`); ok(val(r.linhas?.[0].valor) === 24, 'relatório da empresa C: R$ 24')

// Fechamento do dia
r = await como(ADM, `select fechar_dia('2026-11-03')`); ok(!r.erro, 'fecha o dia 03/11')
r = await como(W, `select exigir_periodo_aberto(array['2026-11-03']::date[], array[3]::bigint[], array[2]::bigint[])`); ok(/permission denied/.test(r.erro), 'entregador não consulta períodos fechados ' + (r.erro ?? ''))
await db.exec(`insert into empresas (nome, valor_por_pacote) values ('D', 1.00)`)
r = await como(ADM, `select registrar_entrada(4, '2026-11-03', $1)`, [['D1']]); ok(/dia 03\/11 está fechado/.test(r.erro), 'dia fechado recusa entrada nova ' + (r.erro ?? ''))
r = await como(ADM, `select desfazer_lote($1)`, [loteRetornoZ]); ok(/está fechado/.test(r.erro), 'dia fechado impede desfazer retorno daquele dia')
r = await como(ADM, `select registrar_retorno($1, 2)`, [['C0001']]); ok(/está fechado/.test(r.erro), 'dia fechado impede retorno de pacote que saiu nele')
r = await como(ADM, `insert into baixas (tipo, referencia_id, periodo_inicio, valor) values ('receber', 3, '2026-11-01', 24)`); ok(!r.erro, 'baixa funciona mesmo com o dia fechado')
r = await como(W, `select fechar_dia('2026-11-04')`); ok(/Somente o administrador/.test(r.erro), 'entregador não fecha dia')
r = await como(ADM, `select fechar_dia('2026-11-03', false)`); ok(!r.erro, 'reabre o dia 03/11')
r = await como(ADM, `select registrar_entrada(4, '2026-11-03', $1)`, [['D1']]); ok(!r.erro, 'dia reaberto aceita lançamento ' + (r.erro ?? ''))

// Fechamento da quinzena (individual)
r = await como(ADM, `select fechar_quinzena('empresa', 3, '2026-11-07')`); ok(!r.erro, 'fecha a 1ª quinzena de novembro da empresa C')
r = await como(ADM, `select registrar_entrada(3, '2026-11-10', $1)`, [['C0099']]); ok(/Quinzena fechada: empresa C/.test(r.erro), 'quinzena fechada da C recusa entrada da C ' + (r.erro ?? ''))
r = await como(ADM, `select registrar_entrada(4, '2026-11-10', $1)`, [['D2']]); ok(!r.erro, 'quinzena da C fechada não trava a empresa D ' + (r.erro ?? ''))
r = await como(ADM, `select registrar_entrada(3, '2026-11-20', $1)`, [['C0098']]); ok(!r.erro, 'a 2ª quinzena da C continua aberta ' + (r.erro ?? ''))
r = await como(ADM, `select registrar_retorno($1, 2)`, [['C0001']]); ok(/Quinzena fechada: empresa C/.test(r.erro), 'retorno de pacote da C saído na quinzena fechada é recusado')
r = await como(ADM, `select fechada from resumo_quinzena('2026-11-01') where tipo='empresa' and nome='C'`); ok(r.linhas?.[0].fechada === true, 'resumo mostra a quinzena da C como fechada')
r = await como(ADM, `select fechar_quinzena('entregador', 2, '2026-11-01')`); ok(!r.erro, 'fecha a quinzena do Z')
r = await como(ADM, `select registrar_saida(2, '2026-11-12', $1)`, [['D2']]); ok(/entregador Z/.test(r.erro), 'quinzena fechada do Z recusa saída para ele ' + (r.erro ?? ''))
r = await como(ADM, `select registrar_saida(1, '2026-11-12', $1)`, [['D2']]); ok(!r.erro, 'saída para o W no mesmo dia continua livre ' + (r.erro ?? ''))
await como(ADM, `select fechar_quinzena('empresa', 3, '2026-11-01', false), fechar_quinzena('entregador', 2, '2026-11-01', false)`)
r = await como(ADM, `select registrar_entrada(3, '2026-11-10', $1)`, [['C0099']]); ok(!r.erro, 'quinzena reaberta aceita lançamento ' + (r.erro ?? ''))

// Desfazer lançamentos
r = await como(ADM, `select desfazer_lote($1)`, [loteSaidaZ]); ok(/já retornaram/.test(r.erro), 'não desfaz saída com pacotes já retornados')
r = await como(ADM, `select desfazer_lote($1)`, [loteRetornoZ]); ok(!r.erro, 'desfaz o retorno ' + (r.erro ?? ''))
r = await como(ADM, `select count(*)::int n from pacotes where codigo = any($1) and situacao = 'com_entregador'`, [C.slice(8)]); ok(r.linhas[0].n === 2, 'pacotes do retorno desfeito voltam para o entregador')
r = await como(ADM, `select desfazer_lote($1)`, [loteSaidaZ]); ok(!r.erro, 'agora desfaz a saída ' + (r.erro ?? ''))
r = await como(ADM, `select count(*)::int n from pacotes where codigo = any($1) and situacao = 'estoque'`, [C]); ok(r.linhas[0].n === 10, 'os 10 pacotes da C voltam ao estoque')
r = await como(ADM, `select count(*)::int n from saidas where lote_id = $1`, [loteSaidaZ]); ok(r.linhas[0].n === 0, 'saídas do lote desfeito somem do cálculo')
r = await como(ADM, `select desfazer_lote($1)`, [loteSaidaZ]); ok(/já desfeito/.test(r.erro), 'não desfaz duas vezes')
r = await como(ADM, `select id from lotes where tipo='entrada' and empresa_id=3 and data='2026-11-02'`)
const loteEntradaC = r.linhas[0].id
r = await como(ADM, `select registrar_saida(1, '2026-11-20', $1)`, [['C0001']])
r = await como(ADM, `select desfazer_lote($1)`, [loteEntradaC]); ok(/já saíram/.test(r.erro), 'não desfaz entrada com pacote que já saiu')
r = await como(ADM, `select registrar_entrada(4, '2026-11-21', $1) id`, [['E1', 'E2']])
const loteE = r.linhas[0].id
r = await como(ADM, `select desfazer_lote($1)`, [loteE]); ok(!r.erro, 'desfaz entrada sem movimento ' + (r.erro ?? ''))
r = await como(ADM, `select count(*)::int n from pacotes where codigo in ('E1','E2')`); ok(r.linhas[0].n === 0, 'pacotes da entrada desfeita saem do estoque')
r = await como(ADM, `select excluido_em is not null x from lotes where id = $1`, [loteE]); ok(r.linhas[0].x === true, 'o lançamento desfeito fica guardado como excluído')
r = await como(ADM, `select registrar_devolucao(4, '2026-11-22', $1) id`, [['D1']])
const loteDev = r.linhas[0].id
r = await como(ADM, `select desfazer_lote($1)`, [loteDev]); ok(!r.erro, 'desfaz devolução ' + (r.erro ?? ''))
r = await como(ADM, `select situacao from pacotes where codigo='D1'`); ok(r.linhas[0].situacao === 'estoque', 'pacote da devolução desfeita volta ao estoque')
r = await como(W, `select desfazer_lote($1)`, [loteDev]); ok(/Somente o administrador/.test(r.erro), 'entregador não desfaz lançamento')

// Totais e acesso
r = await como(ADM, `select * from totais_gerais()`); ok(!r.erro && val(r.linhas[0].recebido) === 24 && val(r.linhas[0].pago) === 16, 'totais gerais somam recebido e pago ' + JSON.stringify(r.linhas?.[0] ?? r.erro))
r = await como(W, `select * from totais_gerais()`); ok(/Somente o administrador/.test(r.erro), 'entregador não vê os totais gerais')
r = await como(W, `select * from resumo_quinzena('2026-11-01')`); ok(/Somente o administrador/.test(r.erro), 'entregador não vê o resumo da quinzena')
r = await como(W, `select count(*)::int n from entregas`); ok(r.linhas?.[0].n === 0, 'entregador não vê a visão de entregas (valor da empresa)')
r = await como(null, `select count(*) from baixas`); ok(!!r.erro, 'visitante não vê baixas')

// Script de zerar o movimento (supabase/scripts/zerar-movimento.sql), rodado como dono do banco
await db.exec(`update empresas set excluido_em = now() where nome = 'B'`)
const zerar = fs.readFileSync(fileURLToPath(new URL('../supabase/scripts/zerar-movimento.sql', import.meta.url)), 'utf8')
let zerou
try { zerou = (await db.exec(zerar)).at(-1).rows[0] } catch (e) { zerou = { erro: e.message } }
ok(zerou && !zerou.erro && Object.values(zerou).every((n) => Number(n) === 0), 'zerar movimento apaga pacotes, saídas, lançamentos e baixas ' + JSON.stringify(zerou))
r = await db.query(`select (select count(*)::int from empresas) e, (select count(*)::int from empresas where nome = 'B') b, (select count(*)::int from entregadores) w, (select count(*)::int from perfis) p`)
ok(r.rows[0].e === 3 && r.rows[0].b === 0 && r.rows[0].w === 2 && r.rows[0].p === 3, 'zerar movimento mantém cadastros ativos e logins, e apaga empresa excluída')
r = await como(ADM, `select registrar_entrada(1, '2026-12-01', $1) id`, [['NOVO1']]); ok(!r.erro, 'depois de zerar, a operação volta a funcionar ' + (r.erro ?? ''))

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTudo certo.')
process.exit(falhas ? 1 : 0)
