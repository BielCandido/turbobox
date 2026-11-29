<script setup lang="ts">
import LayoutBase from '@/components/LayoutBase.vue'
import type { ItemMenu } from '@/types'

const itens: ItemMenu[] = [
  { nome: 'entregador-extrato', rotulo: 'Extrato', icone: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h4' },
  { nome: 'entregador-retorno', rotulo: 'Retorno', icone: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3' },
  { nome: 'entregador-perfil', rotulo: 'Perfil', icone: 'M20 21v-1a6 6 0 0 0-12 0v1M14 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z' },
]
</script>

<template>
  <LayoutBase :itens="itens" />
</template>
