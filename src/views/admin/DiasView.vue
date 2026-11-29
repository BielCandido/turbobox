<script setup lang="ts">
import EmBreve from '@/components/EmBreve.vue'
</script>

<template>
  <EmBreve
    etapa="Etapa 3"
    :itens="[
      'Dias agrupados por quinzena',
      'Lançamentos do dia com corrigir e excluir',
      'Fechar e reabrir o dia',
    ]"
  />
</template>
