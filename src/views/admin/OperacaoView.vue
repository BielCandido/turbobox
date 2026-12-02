<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import BipagemPainel from '@/components/BipagemPainel.vue'
import Icone from '@/components/Icone.vue'
import type { TipoOperacao } from '@/lib/pacotes'

// O título da operação aparece no cabeçalho (LayoutBase); aqui fica só o caminho de volta.
const rota = useRoute()
const tipo = computed(() => rota.params.tipo as TipoOperacao)
</script>

<template>
  <div class="space-y-3">
    <RouterLink :to="{ name: 'admin-estoque' }" class="-ml-1 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-suave">
      <Icone nome="voltar" :tamanho="18" /> Estoque
    </RouterLink>
    <!-- :key recria o painel ao trocar de operação, limpando a lista -->
    <BipagemPainel :key="tipo" :tipo="tipo" />
  </div>
</template>
