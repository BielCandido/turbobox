<script setup lang="ts">
import { computed, ref } from 'vue'
import Icone from '@/components/Icone.vue'
import JanelaModal from '@/components/JanelaModal.vue'
import { ESTILO_OPERACAO, hoje, type TipoOperacao } from '@/lib/pacotes'
import { supabase } from '@/lib/supabase'
import { useTempoReal } from '@/lib/tempoReal'
import { useAvisosStore } from '@/stores/avisos'

const avisos = useAvisosStore()

interface ResumoEmpresa {
  empresa_id: number
  nome: string
  entradas: number
  em_estoque: number
  entregues: number
  devolvidos: number
}
interface ComEntregador {
  entregador_id: number
  nome: string
  saiu: number
  retornou: number
  entregues: number
}
interface Lote {
  id: number
  tipo: TipoOperacao
  quantidade: number
  criado_em: string
  empresas: { nome: string } | null
  entregadores: { nome: string } | null
}

const carregando = ref(true)
const estoque = ref(0)
const empresas = ref<ResumoEmpresa[]>([])
const hojeEntregadores = ref<ComEntregador[]>([])
const lotes = ref<Lote[]>([])

const emRota = computed(() => hojeEntregadores.value.reduce((t, e) => t + e.entregues, 0))

async function carregar() {
  const dia = hoje()
  const [est, emp, dias, ent, lts] = await Promise.all([
    supabase.from('pacotes').select('id', { count: 'exact', head: true }).eq('situacao', 'estoque'),
    supabase.from('resumo_empresas').select('*').order('nome'),
    supabase.from('resumo_entregador_dia').select('*').eq('data', dia),
    supabase.from('entregadores').select('id, nome'),
    supabase
      .from('lotes')
      .select('id, tipo, quantidade, criado_em, empresas(nome), entregadores(nome)')
      .eq('data', dia)
      .is('excluido_em', null)
      .order('criado_em', { ascending: false })
      .limit(15),
  ])
  if (est.error || emp.error || dias.error || ent.error || lts.error) {
    avisos.erro('Não foi possível carregar o estoque.')
    return
  }
  carregando.value = false
  estoque.value = est.count ?? 0
  empresas.value = emp.data as ResumoEmpresa[]
  const nomes = new Map((ent.data ?? []).map((e) => [e.id, e.nome]))
  hojeEntregadores.value = (dias.data ?? [])
    .map((d) => ({ ...d, nome: nomes.get(d.entregador_id) ?? '—' }) as ComEntregador)
    .sort((a, b) => a.nome.localeCompare(b.nome))
  lotes.value = (lts.data ?? []) as unknown as Lote[]
}
useTempoReal(carregar)

const operacoes: TipoOperacao[] = ['entrada', 'saida', 'retorno', 'devolucao']

function hora(iso: string) {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
}

// ---- Pacotes de um entregador hoje ----
const janela = ref(false)
const detalhe = ref<{ nome: string; pacotes: { codigo: string; retornado: boolean }[] } | null>(null)

async function verPacotes(e: ComEntregador) {
  detalhe.value = { nome: e.nome, pacotes: [] }
  janela.value = true
  const { data, error } = await supabase
    .from('saidas')
    .select('codigo, retornado_em')
    .eq('entregador_id', e.entregador_id)
    .eq('data', hoje())
    .order('codigo')
  if (error) return avisos.erro('Não foi possível carregar os pacotes.')
  detalhe.value.pacotes = (data ?? []).map((s) => ({ codigo: s.codigo, retornado: !!s.retornado_em }))
}
</script>

<template>
  <div class="space-y-6">
    <!-- Painel: o que tem no galpão e o que está na rua -->
    <div class="grid grid-cols-2 gap-3">
      <RouterLink :to="{ name: 'admin-pacotes' }" class="cartao active:bg-painel">
        <p class="rotulo">No estoque</p>
        <p class="numero mt-1 text-5xl text-laranja">{{ carregando ? '–' : estoque }}</p>
      </RouterLink>
      <div class="cartao">
        <p class="rotulo">Em rota hoje</p>
        <p class="numero mt-1 text-5xl text-azul">{{ carregando ? '–' : emRota }}</p>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-2">
      <RouterLink
        v-for="op in operacoes"
        :key="op"
        :to="{ name: 'admin-operacao', params: { tipo: op } }"
        class="botao-secundario min-h-16 justify-start"
        :class="ESTILO_OPERACAO[op].marca"
      >
        <Icone :nome="ESTILO_OPERACAO[op].icone" :class="ESTILO_OPERACAO[op].cor" :tamanho="22" />
        {{ ESTILO_OPERACAO[op].rotulo }}
      </RouterLink>
    </div>

    <RouterLink :to="{ name: 'admin-pacotes' }" class="botao-secundario w-full"><Icone nome="busca" :tamanho="22" /> Procurar pacote</RouterLink>

    <section v-if="hojeEntregadores.length">
      <h2 class="rotulo mb-2">Com os entregadores hoje</h2>
      <ul class="divide-y divide-white/[0.06] overflow-hidden rounded-md border border-white/[0.06] bg-cartao">
        <li v-for="e in hojeEntregadores" :key="e.entregador_id">
          <button class="flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-painel" @click="verPacotes(e)">
            <div class="min-w-0">
              <p class="truncate font-semibold">{{ e.nome }}</p>
              <p class="text-sm text-suave">saiu {{ e.saiu }} · voltou {{ e.retornou }}</p>
            </div>
            <div class="flex items-center gap-2">
              <p class="numero text-3xl text-azul">{{ e.entregues }}</p>
              <Icone nome="avancar" class="text-suave" />
            </div>
          </button>
        </li>
      </ul>
    </section>

    <section>
      <h2 class="rotulo mb-2">Por empresa</h2>
      <p v-if="!carregando && !empresas.length" class="cartao text-suave">
        Nenhuma empresa ainda.
        <RouterLink :to="{ name: 'admin-cadastros' }" class="font-medium text-laranja underline underline-offset-4">Cadastre a primeira</RouterLink>
        para lançar entradas.
      </p>
      <div class="space-y-2">
        <div v-for="e in empresas" :key="e.empresa_id" class="cartao">
          <p class="font-semibold">{{ e.nome }}</p>
          <dl class="mt-3 grid grid-cols-4 divide-x divide-white/[0.06]">
            <div class="px-1 first:pl-0">
              <dt class="text-[11px] uppercase tracking-wider text-suave">Entrou</dt>
              <dd class="numero mt-1 text-2xl">{{ e.entradas }}</dd>
            </div>
            <div class="px-2">
              <dt class="text-[11px] uppercase tracking-wider text-suave">Estoque</dt>
              <dd class="numero mt-1 text-2xl text-laranja">{{ e.em_estoque }}</dd>
            </div>
            <div class="px-2">
              <dt class="text-[11px] uppercase tracking-wider text-suave">Entregue</dt>
              <dd class="numero mt-1 text-2xl text-verde">{{ e.entregues }}</dd>
            </div>
            <div class="px-2">
              <dt class="text-[11px] uppercase tracking-wider text-suave">Devolvido</dt>
              <dd class="numero mt-1 text-2xl text-vermelho">{{ e.devolvidos }}</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>

    <section v-if="lotes.length">
      <h2 class="rotulo mb-2">Lançamentos de hoje</h2>
      <ul class="space-y-1.5">
        <li
          v-for="l in lotes"
          :key="l.id"
          class="flex items-center justify-between gap-3 rounded-md bg-cartao px-3 py-2.5"
          :class="ESTILO_OPERACAO[l.tipo].marca"
        >
          <div class="min-w-0">
            <p class="truncate">
              <span class="font-semibold">{{ ESTILO_OPERACAO[l.tipo].rotulo }}</span>
              <span class="text-suave"> · {{ l.empresas?.nome ?? l.entregadores?.nome }}</span>
            </p>
            <p class="text-xs tabular-nums text-suave">{{ hora(l.criado_em) }}</p>
          </div>
          <span class="numero text-2xl">{{ l.quantidade }}</span>
        </li>
      </ul>
    </section>

    <JanelaModal v-model="janela" :titulo="detalhe?.nome ?? ''">
      <p class="mb-3 text-suave">
        Hoje: <b class="text-texto">{{ detalhe?.pacotes.filter((p) => !p.retornado).length }}</b> com ele ·
        <b class="text-texto">{{ detalhe?.pacotes.filter((p) => p.retornado).length }}</b> voltaram
      </p>
      <ul class="divide-y divide-white/[0.06] rounded-md bg-painel">
        <li v-for="(p, i) in detalhe?.pacotes" :key="i" class="flex items-center justify-between px-3 py-2.5">
          <span class="font-mono" :class="{ 'text-suave line-through': p.retornado }">{{ p.codigo }}</span>
          <span v-if="p.retornado" class="etiqueta bg-azul/15 text-azul">voltou</span>
        </li>
      </ul>
    </JanelaModal>
  </div>
</template>
