// Edge Function: criação e manutenção do login dos entregadores.
// Só o administrador pode chamar. Usa a chave de serviço (que fica só no servidor)
// porque criar usuários e trocar senhas exige permissão de administrador do Auth.
//
// Ações (corpo JSON):
//   { acao: "criar", nome, login, senha, telefone?, pix?, valor_por_pacote }
//   { acao: "redefinir_senha", entregador_id, senha }
//   { acao: "definir_ativo", entregador_id, ativo }

import { createClient } from 'npm:@supabase/supabase-js@2'

const DOMINIO_LOGIN = 'turbobox.app'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function resposta(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

function erro(mensagem: string, status = 400) {
  return resposta({ erro: mensagem }, status)
}

function normalizarLogin(login: string) {
  return login.trim().toLowerCase()
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return erro('Método não permitido.', 405)

  const url = Deno.env.get('SUPABASE_URL')!
  const chaveServico = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const admin = createClient(url, chaveServico, { auth: { persistSession: false } })

  // Quem está chamando?
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: quem, error: erroUsuario } = await admin.auth.getUser(token)
  if (erroUsuario || !quem.user) return erro('Faça login novamente.', 401)

  const { data: perfil } = await admin
    .from('perfis')
    .select('papel, ativo')
    .eq('id', quem.user.id)
    .single()
  if (!perfil || perfil.papel !== 'admin' || !perfil.ativo) {
    return erro('Apenas o administrador pode fazer isso.', 403)
  }

  let corpo: Record<string, unknown>
  try {
    corpo = await req.json()
  } catch {
    return erro('Requisição inválida.')
  }

  switch (corpo.acao) {
    case 'criar':
      return await criar(admin, corpo, quem.user.id)
    case 'redefinir_senha':
      return await redefinirSenha(admin, corpo)
    case 'definir_ativo':
      return await definirAtivo(admin, corpo)
    default:
      return erro('Ação desconhecida.')
  }
})

type Admin = ReturnType<typeof createClient>

async function criar(admin: Admin, c: Record<string, unknown>, criadoPor: string) {
  const nome = String(c.nome ?? '').trim()
  const login = normalizarLogin(String(c.login ?? ''))
  const senha = String(c.senha ?? '')
  const valor = Number(c.valor_por_pacote)

  if (!nome) return erro('Informe o nome.')
  if (!/^[a-z0-9._-]{3,30}$/.test(login)) {
    return erro('Login deve ter de 3 a 30 caracteres: letras sem acento, números, ponto, traço ou sublinhado.')
  }
  if (senha.length < 6) return erro('A senha precisa ter pelo menos 6 caracteres.')
  if (!Number.isFinite(valor) || valor < 0) return erro('Valor por pacote inválido.')

  const { data: existente } = await admin.from('perfis').select('id').eq('login', login).maybeSingle()
  if (existente) return erro('Esse login já está em uso.')

  const { data: novo, error: erroAuth } = await admin.auth.admin.createUser({
    email: `${login}@${DOMINIO_LOGIN}`,
    password: senha,
    email_confirm: true,
  })
  if (erroAuth || !novo.user) return erro(`Não foi possível criar o login: ${erroAuth?.message ?? ''}`)

  const id = novo.user.id
  const { error: erroPerfil } = await admin
    .from('perfis')
    .insert({ id, papel: 'entregador', nome, login })
  if (erroPerfil) {
    await admin.auth.admin.deleteUser(id)
    return erro(`Não foi possível criar o perfil: ${erroPerfil.message}`)
  }

  const { data: entregador, error: erroEntregador } = await admin
    .from('entregadores')
    .insert({
      usuario_id: id,
      nome,
      telefone: String(c.telefone ?? '').trim() || null,
      pix: String(c.pix ?? '').trim() || null,
      valor_por_pacote: valor,
      criado_por: criadoPor,
      atualizado_por: criadoPor,
    })
    .select()
    .single()
  if (erroEntregador) {
    await admin.from('perfis').delete().eq('id', id)
    await admin.auth.admin.deleteUser(id)
    return erro(`Não foi possível salvar o entregador: ${erroEntregador.message}`)
  }

  return resposta({ entregador })
}

async function buscarUsuarioDoEntregador(admin: Admin, entregadorId: unknown) {
  const { data } = await admin
    .from('entregadores')
    .select('usuario_id')
    .eq('id', Number(entregadorId))
    .single()
  return data?.usuario_id as string | undefined
}

async function redefinirSenha(admin: Admin, c: Record<string, unknown>) {
  const senha = String(c.senha ?? '')
  if (senha.length < 6) return erro('A senha precisa ter pelo menos 6 caracteres.')

  const usuarioId = await buscarUsuarioDoEntregador(admin, c.entregador_id)
  if (!usuarioId) return erro('Entregador não encontrado.', 404)

  const { error } = await admin.auth.admin.updateUserById(usuarioId, { password: senha })
  if (error) return erro(`Não foi possível trocar a senha: ${error.message}`)
  return resposta({ ok: true })
}

async function definirAtivo(admin: Admin, c: Record<string, unknown>) {
  const ativo = Boolean(c.ativo)
  const usuarioId = await buscarUsuarioDoEntregador(admin, c.entregador_id)
  if (!usuarioId) return erro('Entregador não encontrado.', 404)

  // Desativado = não consegue mais entrar no app. O histórico continua guardado.
  const { error: erroAuth } = await admin.auth.admin.updateUserById(usuarioId, {
    ban_duration: ativo ? 'none' : '876000h',
  })
  if (erroAuth) return erro(`Não foi possível alterar o acesso: ${erroAuth.message}`)

  await admin.from('perfis').update({ ativo }).eq('id', usuarioId)
  await admin.from('entregadores').update({ ativo }).eq('id', Number(c.entregador_id))
  return resposta({ ok: true })
}
