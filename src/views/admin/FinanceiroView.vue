<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import DetalheFinanceiro from '@/components/DetalheFinanceiro.vue'
import Icone from '@/components/Icone.vue'
import JanelaModal from '@/components/JanelaModal.vue'
import { formatarMoeda } from '@/lib/formato'
import {
  fimQuinzena,
  inicioQuinzena,
  nomeQuinzena,
  periodoQuinzena,
  quinzenaAnterior,
  quinzenaAtual,
  quinzenasEmAberto,
  resumoQuinzena,
  situacao,
  type LinhaResumo,
  type QuinzenaAberta,
  type TipoRef,
} from '@/lib/financeiro'
import { baixarCsv, dinheiro, gerarCsv } from '@/lib/planilha'
import { useTempoReal } from '@/lib/tempoReal'
import { useAvisosStore } from '@/stores/avisos'

const avisos = useAvisosStore()

const inicio = ref(quinzenaAtual())
const linhas = ref<LinhaResumo[]>([])
const carregando = ref(true)

// Quinzenas anteriores com valor em aberto, para nada ficar esquecido ao virar o período
const emAberto = ref<QuinzenaAberta[]>([])
async function carregarEmAberto() {
  try {
    emAberto.value = await quinzenasEmAberto()
  } catch {
    /* é só um lembrete: a falha de conexão já é avisada ao carregar a quinzena */
  }
}

async function carregar() {
  try {
    const pedida = inicio.value
    const r = await resumoQuinzena(pedida)
    // Trocou de quinzena enquanto carregava: esta resposta já não vale
    if (pedida === inicio.value) linhas.value = r
  } catch (e) {
    avisos.erro((e as Error).message)
  } finally {
    carregando.value = false
  }
}
function carregarTudo() {
  carregarEmAberto()
  return carregar()
}
useTempoReal(carregarTudo, ['lotes', 'baixas', 'fechamentos_quinzena'])
watch(inicio, () => {
  carregando.value = true
  carregar()
})

// ---- Navegação entre quinzenas ----
function anterior() {
  inicio.value = quinzenaAnterior(inicio.value)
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

// ---- Planilha da quinzena ----
function baixarQuinzena() {
  const csv = gerarCsv(linhas.value, [
    { titulo: 'Quinzena', valor: () => `${nomeQuinzena(inicio.value)} (${periodoQuinzena(inicio.value)})` },
    { titulo: 'Tipo', valor: (l) => (l.tipo === 'empresa' ? 'Empresa (a receber)' : 'Entregador (a pagar)') },
    { titulo: 'Nome', valor: (l) => l.nome },
    { titulo: 'Entregues', valor: (l) => l.entregues },
    { titulo: 'Total (R$)', valor: (l) => dinheiro(l.total) },
    { titulo: 'Recebido ou pago (R$)', valor: (l) => dinheiro(l.baixado) },
    { titulo: 'Falta (R$)', valor: (l) => dinheiro(l.pendente) },
    { titulo: 'Situação', valor: (l) => situacao(l, l.tipo).texto },
    { titulo: 'Quinzena fechada', valor: (l) => l.fechada },
  ])
  baixarCsv(`turbobox-quinzena-${inicio.value}`, csv)
}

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
  <div class="space-y-6">
    <!-- Seletor de quinzena -->
    <div class="flex items-stretch rounded-md border border-white/[0.06] bg-cartao">
      <button class="flex w-14 items-center justify-center text-suave active:bg-painel" aria-label="Quinzena anterior" @click="anterior">
        <Icone nome="voltar" :tamanho="24" />
      </button>
      <div class="flex-1 border-x border-white/[0.06] px-2 py-2.5 text-center">
        <p class="font-display text-xl font-bold uppercase tracking-wide">{{ nomeQuinzena(inicio).split(' de ')[0] }}</p>
        <p class="text-sm tabular-nums text-suave">
          {{ nomeQuinzena(inicio).split(' de ')[1] }} · {{ periodoQuinzena(inicio) }}
          <button v-if="!ehAtual" class="ml-1 font-medium text-laranja underline underline-offset-4" @click="inicio = quinzenaAtual()">voltar para a atual</button>
        </p>
      </div>
      <button class="flex w-14 items-center justify-center text-suave active:bg-painel" aria-label="Próxima quinzena" @click="proxima">
        <Icone nome="avancar" :tamanho="24" />
      </button>
    </div>

    <section v-if="ehAtual && emAberto.length">
      <h2 class="rotulo mb-2">Em aberto de quinzenas anteriores</h2>
      <ul class="divide-y divide-white/[0.06] overflow-hidden rounded-md border border-l-4 border-white/[0.06] border-l-vermelho bg-cartao">
        <li v-for="q in emAberto" :key="q.inicio">
          <button class="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2.5 text-left active:bg-painel" @click="inicio = q.inicio">
            <div>
              <p class="font-semibold">{{ nomeQuinzena(q.inicio) }}</p>
              <p class="text-sm tabular-nums text-suave">
                <span v-if="q.receber > 0">a receber <b class="text-azul">{{ formatarMoeda(q.receber) }}</b></span>
                <span v-if="q.receber > 0 && q.pagar > 0"> · </span>
                <span v-if="q.pagar > 0">a pagar <b class="text-vermelho">{{ formatarMoeda(q.pagar) }}</b></span>
              </p>
            </div>
            <Icone nome="avancar" class="text-suave" />
          </button>
        </li>
      </ul>
    </section>

    <p v-if="carregando" class="py-6 text-center text-suave">Carregando…</p>

    <template v-else>
      <section v-for="b in blocos" :key="b.titulo">
        <div class="mb-2 flex items-end justify-between gap-3">
          <div>
            <h2 class="rotulo">{{ b.titulo }}</h2>
            <p class="numero text-4xl" :class="b.cor">{{ formatarMoeda(soma(b.ls, 'total')) }}</p>
          </div>
          <p class="pb-1 text-right text-sm text-suave">
            {{ b.feito }} <b class="tabular-nums text-verde">{{ formatarMoeda(soma(b.ls, 'baixado')) }}</b><br />
            falta <b class="tabular-nums text-texto">{{ formatarMoeda(soma(b.ls, 'pendente')) }}</b>
          </p>
        </div>

        <p v-if="!b.ls.length" class="rounded-md border border-dashed border-white/10 px-4 py-4 text-sm text-suave">
          Nenhuma entrega nesta quinzena.
        </p>
        <ul v-else class="divide-y divide-white/[0.06] overflow-hidden rounded-md border border-white/[0.06] bg-cartao">
          <li v-for="l in b.ls" :key="l.referencia_id">
            <button class="flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-painel" @click="aberto = { tipo: l.tipo, id: l.referencia_id }">
              <div class="min-w-0">
                <p class="flex items-center gap-1.5 truncate font-semibold">
                  <Icone v-if="l.fechada" nome="cadeado" :tamanho="16" class="text-azul" />
                  {{ l.nome }}
                </p>
                <p class="mt-1 flex items-center gap-2 text-sm text-suave">
                  <span class="etiqueta" :class="situacao(l, l.tipo).tag">{{ situacao(l, l.tipo).texto }}</span>
                  {{ l.entregues }} entregues
                </p>
              </div>
              <div class="text-right">
                <p class="numero text-2xl">{{ formatarMoeda(l.total) }}</p>
                <p v-if="l.pendente > 0.004 && l.baixado > 0" class="text-xs tabular-nums text-suave">falta {{ formatarMoeda(l.pendente) }}</p>
              </div>
            </button>
          </li>
        </ul>
      </section>

      <button v-if="linhas.length" class="botao-secundario w-full" @click="baixarQuinzena">
        <Icone nome="planilha" class="text-verde" /> Baixar planilha da quinzena
      </button>
    </template>

    <JanelaModal v-model="janela" :titulo="linhaAberta?.nome ?? ''">
      <DetalheFinanceiro v-if="linhaAberta" :linha="linhaAberta" :inicio="inicio" @alterado="carregarTudo" />
    </JanelaModal>
  </div>
</template>
