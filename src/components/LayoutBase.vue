<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useAvisosStore } from '@/stores/avisos'
import Icone from '@/components/Icone.vue'
import { ESTILO_OPERACAO, type TipoOperacao } from '@/lib/pacotes'
import type { ItemMenu } from '@/types'

defineProps<{ itens: ItemMenu[] }>()

const auth = useAuthStore()
const avisos = useAvisosStore()
const rota = useRoute()
const router = useRouter()

// Na bipagem, o título é a própria operação (Entrada, Saída, …)
const titulo = computed(() =>
  rota.name === 'admin-operacao'
    ? (ESTILO_OPERACAO[rota.params.tipo as TipoOperacao]?.rotulo ?? 'Bipagem')
    : (rota.meta.titulo ?? 'TurboBox'),
)

async function sair() {
  const ok = await avisos.confirmar({ titulo: 'Sair do app?', texto: 'Você precisará entrar de novo com login e senha.', botao: 'Sair' })
  if (!ok) return
  await auth.sair()
  router.replace({ name: 'login' })
}
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-3xl flex-col">
    <header class="sticky top-0 z-30 bg-fundo pt-[env(safe-area-inset-top)]">
      <div class="faixa h-1 opacity-90" />
      <div class="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
        <div class="flex items-center gap-3">
          <img src="/logo.svg" alt="" class="h-8 w-8" />
          <div>
            <h1 class="titulo-pagina leading-none">{{ titulo }}</h1>
            <p class="mt-0.5 text-xs text-suave">{{ auth.perfil?.nome }}</p>
          </div>
        </div>
        <button class="flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm text-suave active:bg-painel" @click="sair">
          <Icone nome="sair" :tamanho="18" /> Sair
        </button>
      </div>
    </header>

    <main class="flex-1 px-4 pb-28 pt-4">
      <RouterView />
    </main>

    <nav class="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.08] bg-cartao pb-[env(safe-area-inset-bottom)]">
      <ul class="mx-auto flex max-w-3xl">
        <li v-for="item in itens" :key="item.nome" class="flex-1">
          <RouterLink
            :to="{ name: item.nome }"
            class="relative flex min-h-14 flex-col items-center justify-center gap-1 font-display text-[12px] font-semibold uppercase tracking-wider text-suave"
            exact-active-class="aba-ativa !text-laranja"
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

<style scoped>
/* Marca da aba atual: barra laranja em cima, como a etiqueta de uma prateleira */
.aba-ativa::before {
  content: '';
  position: absolute;
  inset: 0 25% auto;
  height: 3px;
  background: var(--color-laranja);
}
</style>
