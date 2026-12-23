<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()

const login = ref('')
const senha = ref('')
const mostrarSenha = ref(false)
const enviando = ref(false)
const erro = ref('')
const recarregar = () => window.location.reload()

async function entrar() {
  erro.value = ''
  if (!login.value.trim() || !senha.value) {
    erro.value = 'Preencha login e senha.'
    return
  }
  enviando.value = true
  try {
    await auth.entrar(login.value, senha.value)
    router.replace(auth.ehAdmin ? { name: 'admin-inicio' } : { name: 'entregador-extrato' })
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <main class="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-6">
    <div class="mb-8">
      <div class="faixa mb-6 h-2 w-24 rounded-sm" />
      <img src="/logo.svg" alt="" class="mb-4 h-14 w-14" />
      <h1 class="font-display text-5xl font-bold uppercase leading-none tracking-wide">TurboBox</h1>
      <p class="mt-2 text-suave">Controle de pacotes e entregas</p>
    </div>

    <div v-if="auth.semConexao" class="mb-6 rounded-md border-l-4 border-vermelho bg-vermelho/10 px-3 py-2">
      <p>Sem internet para confirmar o seu login. Você não precisa digitar tudo de novo.</p>
      <button type="button" class="botao-texto" @click="recarregar">Tentar de novo</button>
    </div>

    <form class="space-y-4" @submit.prevent="entrar">
      <div>
        <label class="rotulo" for="login">Login</label>
        <input
          id="login"
          v-model="login"
          class="campo"
          autocomplete="username"
          autocapitalize="none"
          autocorrect="off"
          spellcheck="false"
          placeholder="ex.: joao"
        />
      </div>
      <div>
        <label class="rotulo" for="senha">Senha</label>
        <div class="relative">
          <input
            id="senha"
            v-model="senha"
            class="campo pr-20"
            :type="mostrarSenha ? 'text' : 'password'"
            autocomplete="current-password"
          />
          <button
            type="button"
            class="absolute inset-y-0 right-0 px-3 text-sm font-medium text-suave"
            @click="mostrarSenha = !mostrarSenha"
          >
            {{ mostrarSenha ? 'Ocultar' : 'Mostrar' }}
          </button>
        </div>
      </div>

      <p v-if="erro" class="rounded-md border-l-4 border-vermelho bg-vermelho/10 px-3 py-2.5 text-sm text-texto" role="alert">{{ erro }}</p>

      <button class="botao-primario w-full" :disabled="enviando">
        {{ enviando ? 'Entrando…' : 'Entrar' }}
      </button>
    </form>

    <p class="mt-8 text-sm text-suave">Esqueceu a senha? Peça ao administrador para redefinir.</p>
  </main>
</template>
