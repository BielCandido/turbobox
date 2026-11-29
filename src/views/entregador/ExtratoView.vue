<script setup lang="ts">
import EmBreve from '@/components/EmBreve.vue'
</script>

<template>
  <EmBreve
    etapa="Etapa 2 e 3"
    :itens="[
      'Pacotes que estão com você hoje',
      'Total entregue, ganho, pago e a receber',
      'Histórico por dia',
    ]"
  />
</template>
