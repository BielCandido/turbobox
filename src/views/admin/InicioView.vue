<script setup lang="ts">
import { ref } from 'vue'
import ExportarPlanilhas from '@/components/ExportarPlanilhas.vue'
import Icone from '@/components/Icone.vue'
import { fecharDia } from '@/lib/financeiro'
import { formatarMoeda } from '@/lib/formato'
import { ESTILO_OPERACAO, hoje } from '@/lib/pacotes'
import { supabase } from '@/lib/supabase'
import { useTempoReal } from '@/lib/tempoReal'
import { useAvisosStore } from '@/stores/avisos'

const avisos = useAvisosStore()

const carregando = ref(true)
const falhou = ref(false)
const estoque = ref(0)
const totais = ref({ a_receber: 0, recebido: 0, a_pagar: 0, pago: 0 })
const diaFechado = ref(false)

async function carregar() {
  const [est, tot, fech] = await Promise.all([
    supabase.from('pacotes').select('id', { count: 'exact', head: true }).eq('situacao', 'estoque'),
    supabase.rpc('totais_gerais'),
    supabase.from('fechamentos_dia').select('data').eq('data', hoje()).maybeSingle(),
  ])
  // Sem resposta do banco, não mostra zero como se fosse verdade: mantém o último número.
  falhou.value = !!(est.error || tot.error || fech.error)
  if (falhou.value) return
  carregando.value = false
  estoque.value = est.count ?? 0
  const t = (tot.data as Record<string, number>[] | null)?.[0]
  if (t) totais.value = { a_receber: +t.a_receber!, recebido: +t.recebido!, a_pagar: +t.a_pagar!, pago: +t.pago! }
  diaFechado.value = !!fech.data
}
useTempoReal(carregar, ['lotes', 'baixas', 'fechamentos_dia'])

const atalhos = ['entrada', 'saida', 'retorno'] as const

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
  <div class="space-y-6">
    <div v-if="falhou" class="flex items-center justify-between gap-3 rounded-md border-l-4 border-vermelho bg-vermelho/10 py-1 pl-3 pr-2 text-sm">
      <p>Sem conexão. {{ carregando ? 'Os números aparecem quando a internet voltar.' : 'Os números podem estar desatualizados.' }}</p>
      <button class="botao-texto shrink-0" @click="carregar">Tentar de novo</button>
    </div>

    <RouterLink :to="{ name: 'admin-estoque' }" class="cartao flex items-end justify-between">
      <div>
        <p class="rotulo">No estoque agora</p>
        <p class="numero mt-1 text-6xl text-laranja">{{ carregando ? '–' : estoque }}</p>
      </div>
      <p class="pb-1 text-sm text-suave">pacote{{ estoque === 1 ? '' : 's' }}</p>
    </RouterLink>

    <!-- Atalhos do dia a dia: a ação principal (saída) em laranja -->
    <div class="grid grid-cols-3 gap-2">
      <RouterLink
        v-for="a in atalhos"
        :key="a"
        :to="{ name: 'admin-operacao', params: { tipo: a } }"
        class="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-md font-display text-[15px] font-semibold uppercase tracking-wide"
        :class="a === 'saida' ? 'bg-laranja text-white' : 'border border-white/10 bg-painel'"
      >
        <Icone :nome="ESTILO_OPERACAO[a].icone" :tamanho="24" :class="a === 'saida' ? '' : ESTILO_OPERACAO[a].cor" />
        {{ ESTILO_OPERACAO[a].rotulo }}
      </RouterLink>
    </div>

    <RouterLink :to="{ name: 'admin-pacotes' }" class="botao-secundario w-full"><Icone nome="busca" :tamanho="22" /> Procurar pacote</RouterLink>

    <section>
      <h2 class="rotulo mb-2">Dinheiro</h2>
      <RouterLink :to="{ name: 'admin-financeiro' }" class="block divide-y divide-white/[0.06] rounded-md border border-white/[0.06] bg-cartao">
        <div class="grid grid-cols-2 divide-x divide-white/[0.06]">
          <div class="p-4">
            <p class="text-xs uppercase tracking-wider text-suave">A receber</p>
            <p class="numero mt-1 text-3xl text-azul">{{ carregando ? '–' : formatarMoeda(totais.a_receber) }}</p>
          </div>
          <div class="p-4">
            <p class="text-xs uppercase tracking-wider text-suave">A pagar</p>
            <p class="numero mt-1 text-3xl text-vermelho">{{ carregando ? '–' : formatarMoeda(totais.a_pagar) }}</p>
          </div>
        </div>
        <div class="grid grid-cols-2 divide-x divide-white/[0.06] text-sm">
          <p class="px-4 py-2.5 text-suave">Recebido <b class="ml-1 tabular-nums text-verde">{{ carregando ? '–' : formatarMoeda(totais.recebido) }}</b></p>
          <p class="px-4 py-2.5 text-suave">Pago <b class="ml-1 tabular-nums text-verde">{{ carregando ? '–' : formatarMoeda(totais.pago) }}</b></p>
        </div>
      </RouterLink>
    </section>

    <div>
      <div v-if="diaFechado" class="faixa h-1.5 rounded-t-md" />
      <button class="botao-secundario w-full" :disabled="carregando" :class="{ 'rounded-t-none': diaFechado }" @click="alternarDia">
        <Icone nome="cadeado" />
        {{ diaFechado ? 'Dia de hoje fechado · reabrir' : 'Fechar o dia de hoje' }}
      </button>
    </div>

    <ExportarPlanilhas />
  </div>
</template>
