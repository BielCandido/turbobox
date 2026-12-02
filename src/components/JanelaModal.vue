<script setup lang="ts">
// Janela que sobe de baixo no celular e aparece centralizada no computador.
import Icone from '@/components/Icone.vue'
defineProps<{ titulo: string }>()
const aberta = defineModel<boolean>({ required: true })
</script>

<template>
  <Transition name="janela">
    <div
      v-if="aberta"
      class="fixed inset-0 z-40 flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
      @click.self="aberta = false"
    >
      <div class="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-xl border-t-4 border-laranja bg-cartao p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-md">
        <div class="mb-4 flex items-center justify-between gap-3">
          <h2 class="font-display text-xl font-bold uppercase tracking-wide">{{ titulo }}</h2>
          <button class="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-suave active:bg-painel" aria-label="Fechar" @click="aberta = false">
            <Icone nome="fechar" />
          </button>
        </div>
        <slot />
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.janela-enter-active,
.janela-leave-active {
  transition: opacity 0.2s ease;
}
.janela-enter-from,
.janela-leave-to {
  opacity: 0;
}
</style>
