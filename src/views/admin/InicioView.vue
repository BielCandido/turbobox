<script setup lang="ts">
import { ref } from 'vue'
import { fecharDia } from '@/lib/financeiro'
import { formatarMoeda } from '@/lib/formato'
import { hoje } from '@/lib/pacotes'
import { supabase } from '@/lib/supabase'
import { useTempoReal } from '@/lib/tempoReal'
import { useAvisosStore } from '@/stores/avisos'

const avisos = useAvisosStore()

const carregando = ref(true)
const estoque = ref(0)
const totais = ref({ a_receber: 0, recebido: 0, a_pagar: 0, pago: 0 })
const diaFechado = ref(false)

async function carregar() {
  const [est, tot, fech] = await Promise.all([
    supabase.from('pacotes').select('id', { count: 'exact', head: true }).eq('situacao', 'estoque'),
    supabase.rpc('totais_gerais'),
    supabase.from('fechamentos_dia').select('data').eq('data', hoje()).maybeSingle(),
  ])
  carregando.value = false
  estoque.value = est.count ?? 0
  const t = (tot.data as Record<string, number>[] | null)?.[0]
  if (t) totais.value = { a_receber: +t.a_receber!, recebido: +t.recebido!, a_pagar: +t.a_pagar!, pago: +t.pago! }
  diaFechado.value = !!fech.data
}
useTempoReal(carregar, ['lotes', 'baixas', 'fechamentos_dia'])

const cartoes = [
  { chave: 'a_receber', rotulo: 'A receber', cor: 'text-azul' },
  { chave: 'recebido', rotulo: 'Recebido', cor: 'text-verde' },
  { chave: 'a_pagar', rotulo: 'A pagar', cor: 'text-vermelho' },
  { chave: 'pago', rotulo: 'Pago', cor: 'text-verde' },
] as const

const atalhos = [
  { tipo: 'entrada', rotulo: 'Nova entrada' },
  { tipo: 'saida', rotulo: 'Nova saída' },
  { tipo: 'retorno', rotulo: 'Novo retorno' },
] as const

async function alternarDia() {
  const fechar = !diaFechado.value
  const ok = await avisos.confirmar({
    titulo: fechar ? 'Fechar o dia de hoje?' : 'Reabrir o dia de hoje?',
    texto: fechar
      ? 'Ninguém vai conseguir lançar, retornar ou desfazer nada com a data de hoje até o dia ser reaberto.'
      : 'Os lançamentos de hoje voltam a poder ser alterados.',
    botao: fechar ? 'Fechar dia' : 'Reabrir',
  })
  if (!ok) return
  try {
    await fecharDia(hoje(), fechar)
    avisos.sucesso(fechar ? 'Dia fechado.' : 'Dia reaberto.')
    await carregar()
  } catch (e) {
    avisos.erro((e as Error).message)
  }
}
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-2 gap-3">
      <div class="cartao col-span-2">
        <p class="text-sm text-suave">Estoque total</p>
        <p class="mt-1 text-3xl font-bold text-laranja">{{ carregando ? '…' : `${estoque} pacote${estoque === 1 ? '' : 's'}` }}</p>
      </div>
      <RouterLink v-for="c in cartoes" :key="c.chave" :to="{ name: 'admin-financeiro' }" class="cartao block">
        <p class="text-sm text-suave">{{ c.rotulo }}</p>
        <p class="mt-1 text-2xl font-bold" :class="c.cor">{{ formatarMoeda(totais[c.chave]) }}</p>
      </RouterLink>
    </div>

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
    <button class="w-full" :class="diaFechado ? 'botao-secundario' : 'botao-primario'" @click="alternarDia">
      {{ diaFechado ? '🔒 Dia fechado · reabrir' : 'Fechar dia' }}
    </button>

    <RouterLink :to="{ name: 'admin-cadastros' }" class="block text-center text-sm text-suave underline">
      Cadastrar empresas e entregadores
    </RouterLink>
  </div>
</template>
