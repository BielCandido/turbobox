<script setup lang="ts">
import { ref } from 'vue'
import EmpresasLista from './cadastros/EmpresasLista.vue'
import EntregadoresLista from './cadastros/EntregadoresLista.vue'

const aba = ref<'empresas' | 'entregadores'>('empresas')
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-2 gap-1 rounded-xl bg-cartao p-1">
      <button
        v-for="opcao in (['empresas', 'entregadores'] as const)"
        :key="opcao"
        class="rounded-lg py-2 text-sm font-semibold capitalize"
        :class="aba === opcao ? 'bg-painel text-laranja' : 'text-suave'"
        @click="aba = opcao"
      >
        {{ opcao }}
      </button>
    </div>

    <EmpresasLista v-if="aba === 'empresas'" />
    <EntregadoresLista v-else />
  </div>
</template>
