<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import DetalheFinanceiro from '@/components/DetalheFinanceiro.vue'
import JanelaModal from '@/components/JanelaModal.vue'
import { formatarMoeda } from '@/lib/formato'
import {
  fimQuinzena,
  inicioQuinzena,
  nomeQuinzena,
  periodoQuinzena,
  quinzenaAtual,
  resumoQuinzena,
  situacao,
  type LinhaResumo,
  type TipoRef,
} from '@/lib/financeiro'
import { useTempoReal } from '@/lib/tempoReal'
import { useAvisosStore } from '@/stores/avisos'

const avisos = useAvisosStore()

const inicio = ref(quinzenaAtual())
const linhas = ref<LinhaResumo[]>([])
const carregando = ref(true)

async function carregar() {
  try {
    linhas.value = await resumoQuinzena(inicio.value)
  } catch (e) {
    avisos.erro((e as Error).message)
  } finally {
    carregando.value = false
  }
}
useTempoReal(carregar, ['lotes', 'baixas', 'fechamentos_quinzena'])
watch(inicio, () => {
  carregando.value = true
  carregar()
})

// ---- Navegação entre quinzenas ----
function anterior() {
  const [a, m, d] = inicio.value.split('-').map(Number)
  if (d === 16) inicio.value = `${a}-${String(m).padStart(2, '0')}-01`
  else {
    const dt = new Date(a!, m! - 2, 16)
    inicio.value = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-16`
  }
}
function proxima() {
  const [a, m, d] = fimQuinzena(inicio.value).split('-').map(Number)
  const dt = new Date(a!, m! - 1, d! + 1)
  inicio.value = inicioQuinzena(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`)
}
const ehAtual = computed(() => inicio.value === quinzenaAtual())

// ---- Totais ----
const grupo = (tipo: TipoRef) => linhas.value.filter((l) => l.tipo === tipo)
const empresas = computed(() => grupo('empresa'))
const entregadores = computed(() => grupo('entregador'))
const soma = (ls: LinhaResumo[], c: 'total' | 'baixado' | 'pendente') => ls.reduce((t, l) => t + l[c], 0)

const blocos = computed(() => [
  { titulo: 'A receber das empresas', feito: 'Recebido', cor: 'text-azul', ls: empresas.value },
  { titulo: 'A pagar aos entregadores', feito: 'Pago', cor: 'text-vermelho', ls: entregadores.value },
])

// ---- Detalhe ----
const aberto = ref<{ tipo: TipoRef; id: number } | null>(null)
const linhaAberta = computed(() => linhas.value.find((l) => l.tipo === aberto.value?.tipo && l.referencia_id === aberto.value?.id) ?? null)
const janela = computed({
  get: () => !!linhaAberta.value,
  set: (v) => {
    if (!v) aberto.value = null
  },
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between rounded-2xl bg-cartao p-2">
      <button class="rounded-xl px-4 py-2 text-lg hover:bg-painel" aria-label="Quinzena anterior" @click="anterior">‹</button>
      <div class="text-center">
        <p class="font-semibold">{{ nomeQuinzena(inicio) }}</p>
        <p class="text-xs text-suave">
          {{ periodoQuinzena(inicio) }}
          <button v-if="!ehAtual" class="ml-1 text-laranja underline" @click="inicio = quinzenaAtual()">ir para a atual</button>
        </p>
      </div>
      <button class="rounded-xl px-4 py-2 text-lg hover:bg-painel" aria-label="Próxima quinzena" @click="proxima">›</button>
    </div>

    <p v-if="carregando" class="py-6 text-center text-suave">Carregando…</p>

    <template v-else>
      <section v-for="b in blocos" :key="b.titulo" class="space-y-2">
        <div class="cartao">
          <p class="text-sm text-suave">{{ b.titulo }}</p>
          <p class="mt-1 text-2xl font-bold" :class="b.cor">{{ formatarMoeda(soma(b.ls, 'total')) }}</p>
          <p class="mt-1 text-xs text-suave">
            {{ b.feito }} {{ formatarMoeda(soma(b.ls, 'baixado')) }} · pendente
            <span class="text-texto">{{ formatarMoeda(soma(b.ls, 'pendente')) }}</span>
          </p>
        </div>

        <p v-if="!b.ls.length" class="px-1 text-sm text-suave">Nenhuma entrega nesta quinzena.</p>
        <button
          v-for="l in b.ls"
          :key="l.referencia_id"
          class="cartao flex w-full items-center justify-between text-left"
          @click="aberto = { tipo: l.tipo, id: l.referencia_id }"
        >
          <div>
            <p class="font-semibold">{{ l.fechada ? '🔒 ' : '' }}{{ l.nome }}</p>
            <p class="text-sm text-suave">{{ l.entregues }} entregues · <span :class="situacao(l, l.tipo).cor">{{ situacao(l, l.tipo).texto }}</span></p>
          </div>
          <div class="text-right">
            <p class="font-semibold">{{ formatarMoeda(l.total) }}</p>
            <p v-if="l.pendente > 0.004 && l.baixado > 0" class="text-xs text-suave">falta {{ formatarMoeda(l.pendente) }}</p>
          </div>
        </button>
      </section>
    </template>

    <JanelaModal v-model="janela" :titulo="linhaAberta?.nome ?? ''">
      <DetalheFinanceiro v-if="linhaAberta" :linha="linhaAberta" :inicio="inicio" @alterado="carregar" />
    </JanelaModal>
  </div>
</template>
