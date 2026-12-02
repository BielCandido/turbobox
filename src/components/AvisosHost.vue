<script setup lang="ts">
import Icone from '@/components/Icone.vue'
import { useAvisosStore } from '@/stores/avisos'

const avisos = useAvisosStore()

// Fundo sólido (legível no sol) e barra de cor à esquerda com o significado
const cores = {
  sucesso: 'border-l-verde text-verde',
  erro: 'border-l-vermelho text-vermelho',
  info: 'border-l-azul text-azul',
}
const icones = { sucesso: 'check', erro: 'alerta', info: 'alerta' } as const
</script>

<template>
  <!-- Mensagens rápidas -->
  <div class="pointer-events-none fixed inset-x-0 top-0 z-50 flex flex-col items-center gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
    <TransitionGroup name="aviso">
      <button
        v-for="a in avisos.avisos"
        :key="a.id"
        class="pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-md border border-l-4 border-white/10 bg-painel px-4 py-3 text-left font-medium shadow-lg shadow-black/50"
        :class="cores[a.tipo]"
        @click="avisos.fechar(a.id)"
      >
        <Icone :nome="icones[a.tipo]" class="mt-0.5" />
        <span class="text-texto">{{ a.texto }}</span>
      </button>
    </TransitionGroup>
  </div>

  <!-- Confirmação -->
  <Transition name="fade">
    <div
      v-if="avisos.confirmacao"
      class="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
      @click.self="avisos.confirmacao.responder(false)"
    >
      <div class="w-full max-w-sm rounded-md border-t-4 bg-cartao p-5" :class="avisos.confirmacao.perigo ? 'border-vermelho' : 'border-laranja'">
        <h2 class="font-display text-xl font-bold uppercase tracking-wide">{{ avisos.confirmacao.titulo }}</h2>
        <p class="mt-2 text-suave">{{ avisos.confirmacao.texto }}</p>
        <div class="mt-5 grid grid-cols-2 gap-3">
          <button class="botao-secundario" @click="avisos.confirmacao.responder(false)">Cancelar</button>
          <button
            :class="avisos.confirmacao.perigo ? 'botao bg-vermelho text-white' : 'botao-primario'"
            @click="avisos.confirmacao.responder(true)"
          >
            {{ avisos.confirmacao.botao }}
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.aviso-enter-active,
.aviso-leave-active,
.fade-enter-active,
.fade-leave-active {
  transition: all 0.2s ease;
}
.aviso-enter-from,
.aviso-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
