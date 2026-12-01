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

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTudo certo.')
process.exit(falhas ? 1 : 0)
