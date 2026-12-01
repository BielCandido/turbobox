<script setup lang="ts">
import { computed, ref } from 'vue'
import { desfazerLote, fecharDia, inicioQuinzena, nomeQuinzena } from '@/lib/financeiro'
import { diaSemana, hoje, type TipoOperacao } from '@/lib/pacotes'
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

const ROTULO: Record<TipoOperacao, string> = { entrada: 'Entrada', saida: 'Saída', retorno: 'Retorno', devolucao: 'Devolução' }
const COR: Record<TipoOperacao, string> = { entrada: 'text-verde', saida: 'text-laranja', retorno: 'text-azul', devolucao: 'text-vermelho' }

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
    avisos.sucesso('Lançamento desfeito.')
    await carregar()
  } catch (e) {
    avisos.erro((e as Error).message)
  }
}
</script>

<template>
  <div class="space-y-5">
    <p v-if="carregando" class="py-6 text-center text-suave">Carregando…</p>

    <section v-for="q in quinzenas" :key="q.inicio" class="space-y-2">
      <h2 class="px-1 text-sm font-semibold text-suave first-letter:uppercase">{{ nomeQuinzena(q.inicio) }}</h2>

      <div v-for="d in q.dias" :key="d.data" class="cartao p-0">
        <button class="flex w-full items-center justify-between p-4 text-left" @click="aberto = aberto === d.data ? null : d.data">
          <div>
            <p class="font-semibold capitalize">
              {{ fechados.has(d.data) ? '🔒 ' : '' }}{{ diaSemana(d.data) }}
              <span v-if="d.data === hoje()" class="ml-1 rounded bg-laranja/15 px-1.5 py-0.5 text-[11px] font-normal text-laranja">hoje</span>
            </p>
            <p class="text-xs text-suave">
              {{ resumoDia(d.lotes) }}
            </p>
          </div>
          <span class="text-suave">{{ aberto === d.data ? '▴' : '▾' }}</span>
        </button>

        <div v-if="aberto === d.data" class="space-y-2 border-t border-white/5 p-4 pt-3">
          <ul v-if="d.lotes.length" class="divide-y divide-white/5">
            <li v-for="l in d.lotes" :key="l.id" class="flex items-center justify-between gap-2 py-2 text-sm">
              <div class="min-w-0">
                <p>
                  <span :class="COR[l.tipo]">●</span>
                  {{ ROTULO[l.tipo] }} · <b>{{ l.quantidade }}</b>
                  <span class="text-suave">{{ l.empresas?.nome ?? l.entregadores?.nome }}</span>
                </p>
                <p class="text-xs text-suave">{{ hora(l.criado_em) }}<span v-if="l.observacao"> · {{ l.observacao }}</span></p>
              </div>
              <button v-if="!fechados.has(d.data)" class="shrink-0 text-xs text-vermelho underline" @click="desfazer(l)">Desfazer</button>
            </li>
          </ul>
          <button class="w-full" :class="fechados.has(d.data) ? 'botao-secundario' : 'botao-primario'" @click="alternarDia(d.data)">
            {{ fechados.has(d.data) ? 'Reabrir dia' : 'Fechar dia' }}
          </button>
        </div>
      </div>
    </section>

    <p class="px-1 text-xs text-suave">Mostra os últimos {{ DIAS_ATRAS }} dias. Para ver os valores de cada quinzena, use o Financeiro.</p>
  </div>
</template>
