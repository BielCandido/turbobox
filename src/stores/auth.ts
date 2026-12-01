import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { Session } from '@supabase/supabase-js'
import { loginParaEmail, supabase, supabaseConfigurado } from '@/lib/supabase'
import type { Perfil } from '@/types'

export const useAuthStore = defineStore('auth', () => {
  const sessao = ref<Session | null>(null)
  const perfil = ref<Perfil | null>(null)
  const carregado = ref(false)

  const logado = computed(() => Boolean(sessao.value && perfil.value))
  const ehAdmin = computed(() => perfil.value?.papel === 'admin')

  async function carregarPerfil() {
    if (!sessao.value) {
      perfil.value = null
      return
    }
    const { data } = await supabase
      .from('perfis')
      .select('id, papel, nome, login, ativo')
      .eq('id', sessao.value.user.id)
      .maybeSingle()
    perfil.value = data && data.ativo ? (data as Perfil) : null
  }

  let iniciando: Promise<void> | null = null

  /** Lê a sessão salva no aparelho. Chamado uma vez antes da primeira rota. */
  function iniciar() {
    if (!supabaseConfigurado) {
      carregado.value = true
      return Promise.resolve()
    }
    iniciando ??= (async () => {
      const { data } = await supabase.auth.getSession()
      sessao.value = data.session
      await carregarPerfil()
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
    if (!perfil.value) {
      await supabase.auth.signOut()
      throw new Error('Usuário sem perfil ativo. Fale com o administrador.')
    }
  }

  async function sair() {
    await supabase.auth.signOut()
    sessao.value = null
    perfil.value = null
  }

  return { sessao, perfil, carregado, logado, ehAdmin, iniciar, entrar, sair }
})
