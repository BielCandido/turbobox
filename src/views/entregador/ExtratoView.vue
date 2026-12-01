<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatarMoeda } from '@/lib/formato'
import { diaSemana, hoje } from '@/lib/pacotes'
import { supabase } from '@/lib/supabase'
import { useTempoReal } from '@/lib/tempoReal'
import { useAvisosStore } from '@/stores/avisos'

// O banco (RLS) só devolve as saídas do próprio entregador.
const avisos = useAvisosStore()

interface Dia {
  data: string
  saiu: number
  retornou: number
  entregues: number
  valor: number
}

const carregando = ref(true)
const dias = ref<Dia[]>([])
const pacotesHoje = ref<{ codigo: string; retornado: boolean }[]>([])
const pago = ref(0)

async function carregar() {
  const [res, hj, bx] = await Promise.all([
    supabase.from('resumo_entregador_dia').select('data, saiu, retornou, entregues, valor').order('data', { ascending: false }),
    supabase.from('saidas').select('codigo, retornado_em').eq('data', hoje()).order('codigo'),
    supabase.from('baixas').select('valor'),
  ])
  carregando.value = false
  if (res.error || hj.error || bx.error) return avisos.erro('Não foi possível carregar o extrato.')
  dias.value = (res.data ?? []).map((d) => ({ ...d, valor: Number(d.valor) }))
  pacotesHoje.value = (hj.data ?? []).map((s) => ({ codigo: s.codigo, retornado: !!s.retornado_em }))
  pago.value = (bx.data ?? []).reduce((t, b) => t + Number(b.valor), 0)
}
useTempoReal(carregar, ['saidas', 'baixas'])

const totais = computed(() => ({
  entregues: dias.value.reduce((t, d) => t + d.entregues, 0),
  ganho: dias.value.reduce((t, d) => t + d.valor, 0),
}))
const comigoHoje = computed(() => pacotesHoje.value.filter((p) => !p.retornado))
const verPacotes = ref(false)
</script>

<template>
  <div class="space-y-4">
    <div class="cartao">
      <p class="text-sm text-suave">Com você hoje</p>
      <p class="mt-1 text-3xl font-bold text-laranja">{{ carregando ? '…' : comigoHoje.length }} <span class="text-base font-normal text-suave">pacote{{ comigoHoje.length === 1 ? '' : 's' }}</span></p>
      <button v-if="pacotesHoje.length" class="mt-2 text-sm text-azul underline" @click="verPacotes = !verPacotes">
        {{ verPacotes ? 'Esconder códigos' : 'Ver códigos' }}
      </button>
      <ul v-if="verPacotes" class="mt-2 divide-y divide-white/5 rounded-xl bg-painel">
        <li v-for="(p, i) in pacotesHoje" :key="i" class="flex justify-between px-3 py-2 font-mono text-sm">
          <span :class="{ 'text-suave line-through': p.retornado }">{{ p.codigo }}</span>
          <span v-if="p.retornado" class="font-sans text-xs text-azul">retornou</span>
        </li>
      </ul>
      <RouterLink v-if="comigoHoje.length" :to="{ name: 'entregador-retorno' }" class="botao-secundario mt-3 w-full">
        Registrar retorno
      </RouterLink>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <div class="cartao">
        <p class="text-sm text-suave">Total entregue</p>
        <p class="mt-1 text-2xl font-bold text-verde">{{ totais.entregues }}</p>
      </div>
      <div class="cartao">
        <p class="text-sm text-suave">Ganho total</p>
        <p class="mt-1 text-2xl font-bold text-verde">{{ formatarMoeda(totais.ganho) }}</p>
      </div>
    </div>
    <div class="grid grid-cols-2 gap-3">
      <div class="cartao">
        <p class="text-sm text-suave">Já recebi</p>
        <p class="mt-1 text-2xl font-bold">{{ formatarMoeda(pago) }}</p>
      </div>
      <div class="cartao">
        <p class="text-sm text-suave">A receber</p>
        <p class="mt-1 text-2xl font-bold text-laranja">{{ formatarMoeda(totais.ganho - pago) }}</p>
      </div>
    </div>

    <section class="space-y-2">
      <h2 class="px-1 text-sm font-semibold text-suave">Por dia</h2>
      <p v-if="!carregando && !dias.length" class="cartao text-center text-sm text-suave">Nenhuma saída registrada ainda.</p>
      <div v-for="d in dias" :key="d.data" class="cartao flex items-center justify-between">
        <div>
          <p class="font-semibold capitalize">{{ diaSemana(d.data) }}</p>
          <p class="text-sm text-suave">saiu {{ d.saiu }} · retornou {{ d.retornou }} · entregues {{ d.entregues }}</p>
        </div>
        <p class="font-semibold text-verde">{{ formatarMoeda(d.valor) }}</p>
      </div>
    </section>
  </div>
</template>
