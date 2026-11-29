<script setup lang="ts">
import { useAvisosStore } from '@/stores/avisos'

const avisos = useAvisosStore()

const cores = {
  sucesso: 'border-verde/40 bg-verde/15 text-verde',
  erro: 'border-vermelho/40 bg-vermelho/15 text-vermelho',
  info: 'border-azul/40 bg-azul/15 text-azul',
}
</script>

<template>
  <!-- Mensagens rápidas -->
  <div class="pointer-events-none fixed inset-x-0 top-0 z-50 flex flex-col items-center gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
    <TransitionGroup name="aviso">
      <button
        v-for="a in avisos.avisos"
        :key="a.id"
        class="pointer-events-auto w-full max-w-md rounded-xl border px-4 py-3 text-left text-sm font-medium backdrop-blur"
        :class="cores[a.tipo]"
        @click="avisos.fechar(a.id)"
      >
        {{ a.texto }}
      </button>
    </TransitionGroup>
  </div>

  <!-- Confirmação -->
  <Transition name="fade">
    <div
      v-if="avisos.confirmacao"
      class="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
      @click.self="avisos.confirmacao.responder(false)"
    >
      <div class="w-full max-w-sm rounded-2xl bg-cartao p-5">
        <h2 class="text-lg font-bold">{{ avisos.confirmacao.titulo }}</h2>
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
