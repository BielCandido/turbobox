<script setup lang="ts">
import EmBreve from '@/components/EmBreve.vue'
</script>

<template>
  <EmBreve
    etapa="Etapa 3"
    :itens="[
      'Seletor de mês e quinzena',
      'A receber por empresa e a pagar por entregador',
      'Marcar como recebido ou pago (com desfazer)',
      'Relatório da quinzena com texto para WhatsApp',
    ]"
  />
</template>
