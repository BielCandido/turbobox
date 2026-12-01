<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import BipagemPainel from '@/components/BipagemPainel.vue'
import { NOMES_OPERACAO, type TipoOperacao } from '@/lib/pacotes'

const rota = useRoute()
const tipo = computed(() => rota.params.tipo as TipoOperacao)
</script>

<template>
  <div class="space-y-3">
    <div class="flex items-center gap-2">
      <RouterLink :to="{ name: 'admin-estoque' }" class="rounded-lg px-2 py-1 text-suave hover:bg-painel" aria-label="Voltar ao estoque">←</RouterLink>
      <h2 class="text-lg font-bold">{{ NOMES_OPERACAO[tipo].titulo }}</h2>
    </div>
    <!-- :key recria o painel ao trocar de operação, limpando a lista -->
    <BipagemPainel :key="tipo" :tipo="tipo" />
  </div>
</template>
