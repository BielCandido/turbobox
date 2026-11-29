<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useAvisosStore } from '@/stores/avisos'
import type { ItemMenu } from '@/types'

defineProps<{ itens: ItemMenu[] }>()

const auth = useAuthStore()
const avisos = useAvisosStore()
const rota = useRoute()
const router = useRouter()

const titulo = computed(() => rota.meta.titulo ?? 'TurboBox')

async function sair() {
  const ok = await avisos.confirmar({ titulo: 'Sair do app?', texto: 'Você precisará entrar de novo com login e senha.', botao: 'Sair' })
  if (!ok) return
  await auth.sair()
  router.replace({ name: 'login' })
}
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-3xl flex-col">
    <header class="sticky top-0 z-30 flex items-center justify-between bg-fundo/90 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur">
      <div class="flex items-center gap-3">
        <img src="/logo.svg" alt="" class="h-8 w-8" />
        <div>
          <h1 class="titulo-pagina leading-tight">{{ titulo }}</h1>
          <p class="text-xs text-suave">{{ auth.perfil?.nome }}</p>
        </div>
      </div>
      <button class="rounded-lg px-3 py-2 text-sm text-suave hover:bg-painel" @click="sair">Sair</button>
    </header>

    <main class="flex-1 px-4 pb-28 pt-2">
      <RouterView />
    </main>

    <nav class="fixed inset-x-0 bottom-0 z-30 border-t border-white/5 bg-cartao/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul class="mx-auto flex max-w-3xl">
        <li v-for="item in itens" :key="item.nome" class="flex-1">
          <RouterLink
            :to="{ name: item.nome }"
            class="flex flex-col items-center gap-1 py-2 text-[11px] text-suave"
            exact-active-class="!text-laranja"
          >
            <svg viewBox="0 0 24 24" class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path :d="item.icone" />
            </svg>
            {{ item.rotulo }}
          </RouterLink>
        </li>
      </ul>
    </nav>
  </div>
</template>
