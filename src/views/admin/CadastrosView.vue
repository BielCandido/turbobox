<script setup lang="ts">
import { ref } from 'vue'
import EmpresasLista from './cadastros/EmpresasLista.vue'
import EntregadoresLista from './cadastros/EntregadoresLista.vue'

const aba = ref<'empresas' | 'entregadores'>('empresas')
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-2 border-b border-white/10">
      <button
        v-for="opcao in (['empresas', 'entregadores'] as const)"
        :key="opcao"
        class="-mb-px min-h-12 border-b-[3px] font-display text-[17px] font-semibold uppercase tracking-wide"
        :class="aba === opcao ? 'border-laranja text-texto' : 'border-transparent text-suave'"
        @click="aba = opcao"
      >
        {{ opcao }}
      </button>
    </div>

    <EmpresasLista v-if="aba === 'empresas'" />
    <EntregadoresLista v-else />
  </div>
</template>
