import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js'
import { loginParaEmail, supabase, supabaseConfigurado } from '@/lib/supabase'
import type { Perfil } from '@/types'

// Guarda o perfil no aparelho para o app abrir mesmo com internet ruim.
// Serve só para escolher as telas: quem libera os dados é sempre o banco.
const CHAVE_PERFIL = 'turbobox:perfil'
function lerPerfilGuardado(id: string): Perfil | null {
  try {
    const p = JSON.parse(localStorage.getItem(CHAVE_PERFIL) ?? 'null') as Perfil | null
    return p?.id === id ? p : null
  } catch {
    return null
  }
}
function guardarPerfil(p: Perfil | null) {
  try {
    if (p) localStorage.setItem(CHAVE_PERFIL, JSON.stringify(p))
    else localStorage.removeItem(CHAVE_PERFIL)
  } catch {
    /* modo privado: segue sem guardar */
  }
}

export const useAuthStore = defineStore('auth', () => {
  const sessao = ref<Session | null>(null)
  const perfil = ref<Perfil | null>(null)
  const carregado = ref(false)
  /** Não deu para confirmar o login por falta de internet (diferente de não estar logado) */
  const semConexao = ref(false)

  const logado = computed(() => Boolean(sessao.value && perfil.value))
  const ehAdmin = computed(() => perfil.value?.papel === 'admin')

  async function carregarPerfil() {
    if (!sessao.value) {
      perfil.value = null
      return
    }
    const guardado = lerPerfilGuardado(sessao.value.user.id)
    const { data, error } = await supabase
      .from('perfis')
      .select('id, papel, nome, login, ativo')
      .eq('id', sessao.value.user.id)
      .maybeSingle()
      // Com o perfil guardado, não faz a pessoa esperar as novas tentativas automáticas
      .retry(!guardado)
    if (error) {
      perfil.value = guardado
      semConexao.value = !perfil.value
      return
    }
    semConexao.value = false
    perfil.value = data && data.ativo ? (data as Perfil) : null
    guardarPerfil(perfil.value)
  }

  let iniciando: Promise<void> | null = null

  /** Lê a sessão salva no aparelho. Chamado uma vez antes da primeira rota. */
  function iniciar() {
    if (!supabaseConfigurado) {
      carregado.value = true
      return Promise.resolve()
    }
    iniciando ??= (async () => {
      // Com o login vencido e sem internet, a renovação insiste por quase meio minuto:
      // depois de 8s, avisa em vez de deixar a tela em branco.
      const resposta = await Promise.race([
        supabase.auth.getSession(),
        new Promise<null>((ok) => setTimeout(() => ok(null), 8000)),
      ])
      sessao.value = resposta?.data.session ?? null
      await carregarPerfil()
      if (!resposta || (resposta.error && isAuthRetryableFetchError(resposta.error))) semConexao.value = true
      carregado.value = true

      supabase.auth.onAuthStateChange((evento, novaSessao) => {
        sessao.value = novaSessao
        if (evento === 'SIGNED_OUT') perfil.value = null
      })
    })()
    return iniciando
  }

  async function entrar(login: string, senha: string) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: loginParaEmail(login),
      password: senha,
    })
    if (error) {
      const msg = error.message.toLowerCase()
      if (error.code === 'user_banned' || msg.includes('banned')) {
        throw new Error('Seu acesso está desativado. Fale com o administrador.')
      }
      if (error.code === 'invalid_credentials' || msg.includes('invalid login credentials')) {
        throw new Error('Login ou senha incorretos.')
      }
      if (error.code === 'email_not_confirmed') {
        throw new Error('Usuário ainda não confirmado. No painel do Supabase, confirme o usuário.')
      }
      if (error.status === 401 || msg.includes('api key')) {
        throw new Error('App mal configurado: a chave do Supabase no .env.local é inválida.')
      }
      throw new Error('Não foi possível conectar. Verifique a internet e tente de novo.')
    }
    sessao.value = data.session
    await carregarPerfil()
    if (!perfil.value && semConexao.value) {
      throw new Error('Não foi possível conectar. Verifique a internet e tente de novo.')
    }
    if (!perfil.value) {
      await supabase.auth.signOut()
      throw new Error('Usuário sem perfil ativo. Fale com o administrador.')
    }
  }

  async function sair() {
    await supabase.auth.signOut()
    sessao.value = null
    perfil.value = null
    guardarPerfil(null)
  }

  return { sessao, perfil, carregado, semConexao, logado, ehAdmin, iniciar, entrar, sair }
})
