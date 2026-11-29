<script setup lang="ts">
import EmBreve from '@/components/EmBreve.vue'
</script>

<template>
  <EmBreve
    etapa="Etapa 2"
    :itens="[
      'Entrada: escolher a empresa e bipar o lote',
      'Saída: escolher o entregador e bipar os pacotes',
      'Retorno e devolução à empresa por bipagem',
      'Leitura pela câmera do celular ou por leitor Bluetooth/USB',
      'Estoque total, em rota hoje e cartão por empresa',
    ]"
  />
</template>
