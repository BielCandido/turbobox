<script setup lang="ts">
import LayoutBase from '@/components/LayoutBase.vue'
import type { ItemMenu } from '@/types'

const itens: ItemMenu[] = [
  { nome: 'admin-inicio', rotulo: 'Início', icone: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { nome: 'admin-estoque', rotulo: 'Estoque', icone: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5' },
  { nome: 'admin-cadastros', rotulo: 'Cadastros', icone: 'M16 20v-1a4 4 0 0 0-8 0v1M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM21 20v-1a3 3 0 0 0-3-3M18 5.5a2.5 2.5 0 0 1 0 5' },
  { nome: 'admin-financeiro', rotulo: 'Financeiro', icone: 'M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6' },
  { nome: 'admin-dias', rotulo: 'Dias', icone: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' },
]
</script>

<template>
  <LayoutBase :itens="itens" />
</template>
