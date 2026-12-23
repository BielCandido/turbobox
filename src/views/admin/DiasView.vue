<script setup lang="ts">
import { computed, ref } from 'vue'
import Icone from '@/components/Icone.vue'
import JanelaModal from '@/components/JanelaModal.vue'
import { codigosDoLote } from '@/lib/consulta'
import { desfazerLote, fecharDia, inicioQuinzena, nomeQuinzena } from '@/lib/financeiro'
import { ESTILO_OPERACAO, diaSemana, hoje, type TipoOperacao } from '@/lib/pacotes'
import { supabase } from '@/lib/supabase'
import { useTempoReal } from '@/lib/tempoReal'
import { useAvisosStore } from '@/stores/avisos'

const avisos = useAvisosStore()

interface Lote {
  id: number
  tipo: TipoOperacao
  data: string
  quantidade: number
  observacao: string | null
  criado_em: string
  empresas: { nome: string } | null
  entregadores: { nome: string } | null
}

const DIAS_ATRAS = 62
const carregando = ref(true)
const lotes = ref<Lote[]>([])
const fechados = ref(new Set<string>())
const aberto = ref<string | null>(hoje())

async function carregar() {
  const desde = new Date(Date.now() - DIAS_ATRAS * 864e5).toISOString().slice(0, 10)
  const [l, f] = await Promise.all([
    supabase
      .from('lotes')
      .select('id, tipo, data, quantidade, observacao, criado_em, empresas(nome), entregadores(nome)')
      .is('excluido_em', null)
      .gte('data', desde)
      .order('criado_em', { ascending: false }),
    supabase.from('fechamentos_dia').select('data').gte('data', desde),
  ])
  carregando.value = false
  if (l.error || f.error) return avisos.erro('Não foi possível carregar os dias.')
  lotes.value = (l.data ?? []) as unknown as Lote[]
  fechados.value = new Set((f.data ?? []).map((x) => x.data))
}
useTempoReal(carregar, ['lotes', 'fechamentos_dia'])

// Dias com lançamento (e sempre hoje), agrupados por quinzena
const quinzenas = computed(() => {
  const porDia = new Map<string, Lote[]>([[hoje(), []]])
  for (const l of lotes.value) porDia.set(l.data, [...(porDia.get(l.data) ?? []), l])
  for (const d of fechados.value) if (!porDia.has(d)) porDia.set(d, [])

  const grupos = new Map<string, { data: string; lotes: Lote[] }[]>()
  for (const data of [...porDia.keys()].sort().reverse()) {
    const q = inicioQuinzena(data)
    grupos.set(q, [...(grupos.get(q) ?? []), { data, lotes: porDia.get(data)! }])
  }
  return [...grupos.entries()].map(([inicio, dias]) => ({ inicio, dias }))
})

function totais(ls: Lote[]) {
  const t: Record<TipoOperacao, number> = { entrada: 0, saida: 0, retorno: 0, devolucao: 0 }
  for (const l of ls) t[l.tipo] += l.quantidade
  return t
}

function resumoDia(ls: Lote[]) {
  const t = totais(ls)
  const partes = (Object.keys(t) as TipoOperacao[]).filter((k) => t[k]).map((k) => `${ROTULO[k]} ${t[k]}`)
  return partes.length ? partes.join(' · ') : 'Sem lançamentos'
}

const ROTULO = Object.fromEntries(Object.entries(ESTILO_OPERACAO).map(([k, v]) => [k, v.rotulo])) as Record<TipoOperacao, string>

function hora(iso: string) {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
}

async function alternarDia(data: string) {
  const fechar = !fechados.value.has(data)
  const ok = await avisos.confirmar({
    titulo: fechar ? `Fechar o dia ${diaSemana(data)}?` : `Reabrir o dia ${diaSemana(data)}?`,
    texto: fechar
      ? 'Ninguém vai conseguir lançar, retornar ou desfazer nada com esta data até o dia ser reaberto.'
      : 'Os lançamentos deste dia voltam a poder ser alterados.',
    botao: fechar ? 'Fechar dia' : 'Reabrir',
  })
  if (!ok) return
  try {
    await fecharDia(data, fechar)
    avisos.sucesso(fechar ? 'Dia fechado.' : 'Dia reaberto.')
    await carregar()
  } catch (e) {
    avisos.erro((e as Error).message)
  }
}

// ---- Códigos de um lançamento (para conferir antes de desfazer) ----
const janela = ref(false)
const loteAberto = ref<Lote | null>(null)
const codigos = ref<string[] | null>(null)

async function verCodigos(l: Lote) {
  loteAberto.value = l
  codigos.value = null
  janela.value = true
  try {
    const r = await codigosDoLote(l.tipo, l.id)
    if (loteAberto.value?.id === l.id) codigos.value = r
  } catch (e) {
    if (loteAberto.value?.id !== l.id) return
    janela.value = false
    avisos.erro((e as Error).message)
  }
}

async function desfazer(l: Lote) {
  const alvo = l.empresas?.nome ?? l.entregadores?.nome ?? ''
  const ok = await avisos.confirmar({
    titulo: 'Desfazer lançamento?',
    texto: `${ROTULO[l.tipo]} de ${l.quantidade} pacote(s) · ${alvo}, às ${hora(l.criado_em)}. Os pacotes voltam para onde estavam antes. O registro fica guardado como excluído.`,
    botao: 'Desfazer',
    perigo: true,
  })
  if (!ok) return
  try {
    await desfazerLote(l.id)
    janela.value = false
    avisos.sucesso('Lançamento desfeito.')
    await carregar()
  } catch (e) {
    avisos.erro((e as Error).message)
  }
}
</script>

<template>
  <div class="space-y-6">
    <p v-if="carregando" class="py-6 text-center text-suave">Carregando…</p>

    <section v-for="q in quinzenas" :key="q.inicio" class="space-y-2">
      <h2 class="rotulo">{{ nomeQuinzena(q.inicio) }}</h2>

      <div v-for="d in q.dias" :key="d.data" class="overflow-hidden rounded-md border border-white/[0.06] bg-cartao">
        <div v-if="fechados.has(d.data)" class="faixa h-1.5" />
        <button class="flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-painel" @click="aberto = aberto === d.data ? null : d.data">
          <div>
            <p class="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
              <Icone v-if="fechados.has(d.data)" nome="cadeado" :tamanho="16" class="text-laranja" />
              {{ diaSemana(d.data) }}
              <span v-if="d.data === hoje()" class="etiqueta bg-laranja/15 text-laranja">hoje</span>
            </p>
            <p class="text-sm text-suave">
              {{ resumoDia(d.lotes) }}
            </p>
          </div>
          <Icone nome="avancar" class="text-suave transition" :class="{ 'rotate-90': aberto === d.data }" />
        </button>

        <div v-if="aberto === d.data" class="space-y-3 border-t border-white/[0.06] p-3">
          <ul v-if="d.lotes.length" class="space-y-1.5">
            <li v-for="l in d.lotes" :key="l.id" class="flex items-center justify-between gap-2 rounded-md bg-painel py-2 pl-3 pr-1" :class="ESTILO_OPERACAO[l.tipo].marca">
              <button class="min-h-11 min-w-0 flex-1 text-left" :aria-label="`Ver os códigos: ${ROTULO[l.tipo]} das ${hora(l.criado_em)}`" @click="verCodigos(l)">
                <p class="truncate">
                  <span class="font-semibold">{{ ROTULO[l.tipo] }}</span>
                  <span class="text-suave"> · {{ l.empresas?.nome ?? l.entregadores?.nome }}</span>
                </p>
                <p class="text-xs tabular-nums text-suave">{{ hora(l.criado_em) }}<span v-if="l.observacao"> · {{ l.observacao }}</span> · <span class="underline underline-offset-2">ver códigos</span></p>
              </button>
              <div class="flex items-center gap-1">
                <span class="numero px-2 text-2xl">{{ l.quantidade }}</span>
                <button v-if="!fechados.has(d.data)" class="botao-texto !text-vermelho" @click="desfazer(l)">Desfazer</button>
              </div>
            </li>
          </ul>
          <button class="botao-secundario w-full" @click="alternarDia(d.data)">
            <Icone nome="cadeado" /> {{ fechados.has(d.data) ? 'Reabrir dia' : 'Fechar dia' }}
          </button>
        </div>
      </div>
    </section>

    <p class="text-sm text-suave">Mostra os últimos {{ DIAS_ATRAS }} dias. Para ver os valores de cada quinzena, use o Financeiro.</p>

    <JanelaModal v-model="janela" :titulo="loteAberto ? ROTULO[loteAberto.tipo] : ''">
      <template v-if="loteAberto">
        <p class="-mt-2 mb-3 text-suave">
          {{ loteAberto.empresas?.nome ?? loteAberto.entregadores?.nome }} · {{ diaSemana(loteAberto.data) }}, {{ hora(loteAberto.criado_em) }} ·
          <b class="text-texto">{{ loteAberto.quantidade }}</b> pacote{{ loteAberto.quantidade === 1 ? '' : 's' }}
        </p>
        <p v-if="!codigos" class="py-3 text-center text-suave">Carregando…</p>
        <ul v-else class="divide-y divide-white/[0.06] rounded-md bg-painel">
          <li v-for="c in codigos" :key="c" class="break-all px-3 py-2.5 font-mono tracking-wide">{{ c }}</li>
        </ul>
        <button v-if="!fechados.has(loteAberto.data)" class="botao-perigo mt-4 w-full" @click="desfazer(loteAberto)">Desfazer lançamento</button>
      </template>
    </JanelaModal>
  </div>
</template>
