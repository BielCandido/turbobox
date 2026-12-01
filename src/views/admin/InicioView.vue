<script setup lang="ts">
import { ref } from 'vue'
import { formatarMoeda } from '@/lib/formato'
import { supabase } from '@/lib/supabase'
import { useTempoReal } from '@/lib/tempoReal'

const carregando = ref(true)
const estoque = ref(0)
const aReceber = ref(0)
const aPagar = ref(0)

async function carregar() {
  const [est, emp, ent] = await Promise.all([
    supabase.from('pacotes').select('id', { count: 'exact', head: true }).eq('situacao', 'estoque'),
    supabase.from('resumo_empresas').select('valor_entregues'),
    supabase.from('resumo_entregador_dia').select('valor'),
  ])
  carregando.value = false
  estoque.value = est.count ?? 0
  aReceber.value = (emp.data ?? []).reduce((t, e) => t + Number(e.valor_entregues), 0)
  aPagar.value = (ent.data ?? []).reduce((t, e) => t + Number(e.valor), 0)
}
useTempoReal(carregar)

const atalhos = [
  { tipo: 'entrada', rotulo: 'Nova entrada' },
  { tipo: 'saida', rotulo: 'Nova saída' },
  { tipo: 'retorno', rotulo: 'Novo retorno' },
] as const
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-2 gap-3">
      <div class="cartao col-span-2">
        <p class="text-sm text-suave">Estoque total</p>
        <p class="mt-1 text-3xl font-bold text-laranja">{{ carregando ? '…' : `${estoque} pacote${estoque === 1 ? '' : 's'}` }}</p>
      </div>
      <div class="cartao">
        <p class="text-sm text-suave">A receber</p>
        <p class="mt-1 text-2xl font-bold text-azul">{{ formatarMoeda(aReceber) }}</p>
      </div>
      <div class="cartao">
        <p class="text-sm text-suave">Recebido</p>
        <p class="mt-1 text-2xl font-bold text-verde">{{ formatarMoeda(0) }}</p>
      </div>
      <div class="cartao">
        <p class="text-sm text-suave">A pagar</p>
        <p class="mt-1 text-2xl font-bold text-vermelho">{{ formatarMoeda(aPagar) }}</p>
      </div>
      <div class="cartao">
        <p class="text-sm text-suave">Pago</p>
        <p class="mt-1 text-2xl font-bold text-verde">{{ formatarMoeda(0) }}</p>
      </div>
    </div>
    <p class="px-1 text-xs text-suave">
      Valores totais dos pacotes entregues. Marcar como recebido ou pago entra na etapa do financeiro.
    </p>

    <div class="grid grid-cols-3 gap-2">
      <RouterLink
        v-for="a in atalhos"
        :key="a.tipo"
        :to="{ name: 'admin-operacao', params: { tipo: a.tipo } }"
        class="botao-secundario px-2 text-sm"
      >
        {{ a.rotulo }}
      </RouterLink>
    </div>
    <button class="botao-secundario w-full" disabled>Fechar dia (em breve)</button>

    <RouterLink :to="{ name: 'admin-cadastros' }" class="block text-center text-sm text-suave underline">
      Cadastrar empresas e entregadores
    </RouterLink>
  </div>
</template>
