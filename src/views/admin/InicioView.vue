<script setup lang="ts">
import EmBreve from '@/components/EmBreve.vue'
import { formatarMoeda } from '@/lib/formato'

// Os valores serão calculados a partir dos pacotes na Etapa 2 e no financeiro na Etapa 3.
const cartoes = [
  { rotulo: 'Estoque total', valor: '0 pacotes', cor: 'text-laranja' },
  { rotulo: 'A receber', valor: formatarMoeda(0), cor: 'text-azul' },
  { rotulo: 'Recebido', valor: formatarMoeda(0), cor: 'text-verde' },
  { rotulo: 'A pagar', valor: formatarMoeda(0), cor: 'text-vermelho' },
  { rotulo: 'Pago', valor: formatarMoeda(0), cor: 'text-verde' },
]
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-2 gap-3">
      <div v-for="(c, i) in cartoes" :key="c.rotulo" class="cartao" :class="{ 'col-span-2': i === 0 }">
        <p class="text-sm text-suave">{{ c.rotulo }}</p>
        <p class="mt-1 text-2xl font-bold" :class="c.cor">{{ c.valor }}</p>
      </div>
    </div>

    <EmBreve
      etapa="Etapa 2"
      :itens="['Atalhos: Nova entrada, Nova saída, Novo retorno, Fechar dia', 'Números reais calculados a partir dos pacotes bipados']"
    />

    <RouterLink :to="{ name: 'admin-cadastros' }" class="botao-secundario w-full">
      Cadastrar empresas e entregadores
    </RouterLink>
  </div>
</template>
