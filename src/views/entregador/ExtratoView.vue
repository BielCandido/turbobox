<script setup lang="ts">
import { computed, ref } from 'vue'
import Icone from '@/components/Icone.vue'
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
  if (res.error || hj.error || bx.error) return avisos.erro('Não foi possível carregar o extrato.')
  carregando.value = false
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
  <div class="space-y-6">
    <div class="cartao marca-saida">
      <p class="rotulo">Com você hoje</p>
      <p class="numero mt-1 text-6xl text-laranja">{{ carregando ? '–' : comigoHoje.length }}</p>
      <p class="text-sm text-suave">pacote{{ comigoHoje.length === 1 ? '' : 's' }} para entregar</p>
      <div v-if="pacotesHoje.length" class="mt-3 flex gap-2">
        <RouterLink v-if="comigoHoje.length" :to="{ name: 'entregador-retorno' }" class="botao-secundario flex-1">
          <Icone nome="retorno" class="text-azul" /> Registrar retorno
        </RouterLink>
        <button class="botao-texto" @click="verPacotes = !verPacotes">{{ verPacotes ? 'Esconder' : 'Ver códigos' }}</button>
      </div>
      <ul v-if="verPacotes" class="mt-3 divide-y divide-white/[0.06] rounded-md bg-painel">
        <li v-for="(p, i) in pacotesHoje" :key="i" class="flex items-center justify-between px-3 py-2.5">
          <span class="font-mono" :class="{ 'text-suave line-through': p.retornado }">{{ p.codigo }}</span>
          <span v-if="p.retornado" class="etiqueta bg-azul/15 text-azul">voltou</span>
        </li>
      </ul>
    </div>

    <section>
      <h2 class="rotulo mb-2">Meu dinheiro</h2>
      <dl class="grid grid-cols-3 divide-x divide-white/[0.06] rounded-md border border-white/[0.06] bg-cartao py-4">
        <div class="px-3">
          <dt class="text-[11px] uppercase tracking-wider text-suave">Ganhei</dt>
          <dd class="numero mt-1 text-xl">{{ carregando ? '–' : formatarMoeda(totais.ganho) }}</dd>
        </div>
        <div class="px-3">
          <dt class="text-[11px] uppercase tracking-wider text-suave">Já recebi</dt>
          <dd class="numero mt-1 text-xl text-verde">{{ carregando ? '–' : formatarMoeda(pago) }}</dd>
        </div>
        <div class="px-3">
          <dt class="text-[11px] uppercase tracking-wider text-suave">A receber</dt>
          <dd class="numero mt-1 text-xl text-laranja">{{ carregando ? '–' : formatarMoeda(totais.ganho - pago) }}</dd>
        </div>
      </dl>
      <p v-if="!carregando" class="mt-2 text-sm text-suave">{{ totais.entregues }} pacote{{ totais.entregues === 1 ? '' : 's' }} entregue{{ totais.entregues === 1 ? '' : 's' }} no total.</p>
    </section>

    <section>
      <h2 class="rotulo mb-2">Por dia</h2>
      <p v-if="!carregando && !dias.length" class="rounded-md border border-dashed border-white/10 px-4 py-4 text-sm text-suave">
        Nenhuma saída ainda. Quando o administrador lançar pacotes para você, eles aparecem aqui.
      </p>
      <ul v-else class="divide-y divide-white/[0.06] overflow-hidden rounded-md border border-white/[0.06] bg-cartao">
        <li v-for="d in dias" :key="d.data" class="flex items-center justify-between gap-3 px-4 py-3">
          <div>
            <p class="font-display text-lg font-bold uppercase tracking-wide">{{ diaSemana(d.data) }}</p>
            <p class="text-sm tabular-nums text-suave">saiu {{ d.saiu }} · voltou {{ d.retornou }}</p>
          </div>
          <div class="text-right">
            <p class="numero text-2xl">{{ d.entregues }}</p>
            <p class="text-sm tabular-nums text-verde">{{ formatarMoeda(d.valor) }}</p>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
