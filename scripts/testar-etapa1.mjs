// Teste automático da Etapa 1 (login, cadastros e regras de acesso).
// Uso: npm run testar:etapa1
//
// O que faz:
//   1. Entra como administrador (pede e-mail e senha no terminal; nada fica salvo).
//   2. Cria uma empresa de teste e um entregador de teste (pela Edge Function).
//   3. Entra como esse entregador e confere que ele NÃO vê empresas nem outros dados,
//      não consegue mudar o próprio valor por pacote e não consegue criar entregadores.
//   4. Limpa: exclui a empresa de teste e desativa/exclui o entregador de teste.

import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { createClient } from '@supabase/supabase-js'

// ---------- configuração ----------
const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
)
const URL_SUPABASE = env.VITE_SUPABASE_URL
const CHAVE = env.VITE_SUPABASE_ANON_KEY
const DOMINIO_LOGIN = 'turbobox.app'

const novoCliente = () => createClient(URL_SUPABASE, CHAVE, { auth: { persistSession: false } })

// ---------- utilitários ----------
function perguntar(texto, oculto = false) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    if (oculto) {
      rl._writeToOutput = (s) => {
        if (s.includes(texto)) rl.output.write(s)
        else rl.output.write('*')
      }
    }
    rl.question(texto, (r) => {
      rl.close()
      if (oculto) process.stdout.write('\n')
      resolve(r.trim())
    })
  })
}

let falhas = 0
function confere(descricao, ok, detalhe = '') {
  if (ok) console.log(`  ✅ ${descricao}`)
  else {
    falhas++
    console.log(`  ❌ ${descricao}${detalhe ? ` — ${detalhe}` : ''}`)
  }
}

async function chamarFuncao(cliente, corpo) {
  const { data, error } = await cliente.functions.invoke('gerenciar-entregador', { body: corpo })
  if (error) {
    let msg = error.message
    try {
      const json = await error.context?.json()
      if (json?.erro) msg = json.erro
    } catch {}
    return { erro: msg, status: error.context?.status }
  }
  return { data }
}

// ---------- teste ----------
const sufixo = Date.now().toString().slice(-6)
const loginEntregador = `teste${sufixo}`
const senhaEntregador = `Teste-${sufixo}!`

console.log('\n=== Teste da Etapa 1 — TurboBox ===\n')
const email = (await perguntar('E-mail do administrador: ')) || 'turbobox.app7@gmail.com'
const senha = await perguntar('Senha do administrador: ', true)

const admin = novoCliente()
let empresaId = null
let entregadorId = null

try {
  console.log('\n1) Administrador')
  const { error: erroLogin } = await admin.auth.signInWithPassword({ email, password: senha })
  confere('login do administrador', !erroLogin, erroLogin?.message)
  if (erroLogin) throw new Error('Sem login do administrador não dá para continuar.')

  const { data: ehAdmin } = await admin.rpc('is_admin')
  confere('banco reconhece como administrador', ehAdmin === true)

  console.log('\n2) Cadastros')
  const { data: empresa, error: erroEmpresa } = await admin
    .from('empresas')
    .insert({ nome: `Empresa TESTE ${sufixo}`, valor_por_pacote: 2.5 })
    .select()
    .single()
  confere('cadastrar empresa', !erroEmpresa, erroEmpresa?.message)
  empresaId = empresa?.id ?? null

  const criado = await chamarFuncao(admin, {
    acao: 'criar',
    nome: `Entregador TESTE ${sufixo}`,
    login: loginEntregador,
    senha: senhaEntregador,
    valor_por_pacote: 2,
  })
  confere('cadastrar entregador (Edge Function)', !criado.erro, criado.erro)
  entregadorId = criado.data?.entregador?.id ?? null

  const repetido = await chamarFuncao(admin, {
    acao: 'criar',
    nome: 'Repetido',
    login: loginEntregador,
    senha: senhaEntregador,
    valor_por_pacote: 2,
  })
  confere('recusa login repetido', Boolean(repetido.erro))

  if (!entregadorId) throw new Error('Entregador não foi criado; parando os testes de acesso.')

  console.log('\n3) Entregador (regras de acesso no servidor)')
  const ent = novoCliente()
  const { error: erroLoginEnt } = await ent.auth.signInWithPassword({
    email: `${loginEntregador}@${DOMINIO_LOGIN}`,
    password: senhaEntregador,
  })
  confere('entregador entra com login curto', !erroLoginEnt, erroLoginEnt?.message)

  const { data: ehAdminEnt } = await ent.rpc('is_admin')
  confere('entregador NÃO é administrador', ehAdminEnt === false)

  const { data: empresasVistas } = await ent.from('empresas').select('id')
  confere('entregador NÃO vê empresas', (empresasVistas ?? []).length === 0, `viu ${empresasVistas?.length}`)

  const { data: entregadoresVistos } = await ent.from('entregadores').select('id, valor_por_pacote')
  confere(
    'entregador vê só o próprio cadastro',
    entregadoresVistos?.length === 1 && entregadoresVistos[0].id === entregadorId,
    `viu ${entregadoresVistos?.length}`,
  )

  const { data: perfisVistos } = await ent.from('perfis').select('id')
  confere('entregador vê só o próprio perfil', perfisVistos?.length === 1, `viu ${perfisVistos?.length}`)

  await ent.from('entregadores').update({ valor_por_pacote: 99 }).eq('id', entregadorId)
  const { data: depois } = await admin.from('entregadores').select('valor_por_pacote').eq('id', entregadorId).single()
  confere('entregador NÃO consegue mudar o próprio valor por pacote', Number(depois?.valor_por_pacote) === 2)

  const { error: erroEmpIns } = await ent.from('empresas').insert({ nome: 'Invasora', valor_por_pacote: 1 })
  confere('entregador NÃO consegue cadastrar empresa', Boolean(erroEmpIns))

  const { error: erroDados } = await ent.rpc('atualizar_meus_dados', { p_telefone: '31999990000', p_pix: 'pix-teste' })
  confere('entregador atualiza o próprio telefone e PIX', !erroDados, erroDados?.message)

  const tentativa = await chamarFuncao(ent, { acao: 'criar', nome: 'X', login: `x${sufixo}`, senha: '123456', valor_por_pacote: 1 })
  confere('entregador NÃO consegue criar entregadores', tentativa.status === 403, tentativa.erro)

  const anonimo = novoCliente()
  const { data: anonEmp } = await anonimo.from('empresas').select('id')
  confere('visitante sem login NÃO vê nada', (anonEmp ?? []).length === 0)

  console.log('\n4) Acesso do entregador')
  const novaSenha = `Nova-${sufixo}!`
  const redef = await chamarFuncao(admin, { acao: 'redefinir_senha', entregador_id: entregadorId, senha: novaSenha })
  confere('administrador redefine a senha', !redef.erro, redef.erro)
  const { error: erroNova } = await novoCliente().auth.signInWithPassword({
    email: `${loginEntregador}@${DOMINIO_LOGIN}`,
    password: novaSenha,
  })
  confere('entregador entra com a senha nova', !erroNova, erroNova?.message)

  const desat = await chamarFuncao(admin, { acao: 'definir_ativo', entregador_id: entregadorId, ativo: false })
  confere('administrador desativa o acesso', !desat.erro, desat.erro)
  const { error: erroBloq } = await novoCliente().auth.signInWithPassword({
    email: `${loginEntregador}@${DOMINIO_LOGIN}`,
    password: novaSenha,
  })
  confere('entregador desativado NÃO consegue entrar', Boolean(erroBloq))
} catch (e) {
  console.log(`\n⚠️  ${e.message}`)
  falhas++
} finally {
  console.log('\n5) Limpeza')
  const agora = new Date().toISOString()
  if (empresaId) {
    const { error } = await admin.from('empresas').update({ excluido_em: agora, ativo: false }).eq('id', empresaId)
    confere('empresa de teste excluída', !error, error?.message)
  }
  if (entregadorId) {
    await chamarFuncao(admin, { acao: 'definir_ativo', entregador_id: entregadorId, ativo: false })
    const { error } = await admin.from('entregadores').update({ excluido_em: agora, ativo: false }).eq('id', entregadorId)
    confere('entregador de teste desativado e excluído', !error, error?.message)
  }
  await admin.auth.signOut()

  console.log(falhas ? `\nResultado: ${falhas} falha(s).\n` : '\nResultado: tudo certo! ✅\n')
  process.exit(falhas ? 1 : 0)
}
