<script setup lang="ts">
import { computed, ref } from 'vue'
import JanelaModal from '@/components/JanelaModal.vue'
import { NOMES_OPERACAO, hoje, type TipoOperacao } from '@/lib/pacotes'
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
  carregando.value = false
  if (est.error || emp.error || dias.error || ent.error || lts.error) {
    avisos.erro('Não foi possível carregar o estoque.')
    return
  }
  estoque.value = est.count ?? 0
  empresas.value = emp.data as ResumoEmpresa[]
  const nomes = new Map((ent.data ?? []).map((e) => [e.id, e.nome]))
  hojeEntregadores.value = (dias.data ?? [])
    .map((d) => ({ ...d, nome: nomes.get(d.entregador_id) ?? '—' }) as ComEntregador)
    .sort((a, b) => a.nome.localeCompare(b.nome))
  lotes.value = (lts.data ?? []) as unknown as Lote[]
}
useTempoReal(carregar)

const operacoes: { tipo: TipoOperacao; rotulo: string; cor: string }[] = [
  { tipo: 'entrada', rotulo: 'Entrada', cor: 'text-verde' },
  { tipo: 'saida', rotulo: 'Saída', cor: 'text-laranja' },
  { tipo: 'retorno', rotulo: 'Retorno', cor: 'text-azul' },
  { tipo: 'devolucao', rotulo: 'Devolução', cor: 'text-vermelho' },
]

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
  <div class="space-y-4">
    <div class="grid grid-cols-2 gap-3">
      <div class="cartao">
        <p class="text-sm text-suave">Estoque total</p>
        <p class="mt-1 text-3xl font-bold text-laranja">{{ carregando ? '…' : estoque }}</p>
      </div>
      <div class="cartao">
        <p class="text-sm text-suave">Em rota hoje</p>
        <p class="mt-1 text-3xl font-bold text-azul">{{ carregando ? '…' : emRota }}</p>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-2">
      <RouterLink
        v-for="op in operacoes"
        :key="op.tipo"
        :to="{ name: 'admin-operacao', params: { tipo: op.tipo } }"
        class="botao-secundario justify-start py-4"
      >
        <span class="text-xl" :class="op.cor">●</span> {{ op.rotulo }}
      </RouterLink>
    </div>

    <section v-if="hojeEntregadores.length" class="space-y-2">
      <h2 class="px-1 text-sm font-semibold text-suave">Com os entregadores hoje</h2>
      <button
        v-for="e in hojeEntregadores"
        :key="e.entregador_id"
        class="cartao flex w-full items-center justify-between text-left"
        @click="verPacotes(e)"
      >
        <div>
          <p class="font-semibold">{{ e.nome }}</p>
          <p class="text-sm text-suave">saiu {{ e.saiu }} · retornou {{ e.retornou }}</p>
        </div>
        <p class="text-2xl font-bold text-azul">{{ e.entregues }}</p>
      </button>
    </section>

    <section class="space-y-2">
      <h2 class="px-1 text-sm font-semibold text-suave">Por empresa</h2>
      <p v-if="!carregando && !empresas.length" class="cartao text-center text-sm text-suave">
        Nenhuma empresa cadastrada.
        <RouterLink :to="{ name: 'admin-cadastros' }" class="text-laranja underline">Cadastrar</RouterLink>
      </p>
      <div v-for="e in empresas" :key="e.empresa_id" class="cartao">
        <p class="font-semibold">{{ e.nome }}</p>
        <div class="mt-2 grid grid-cols-4 gap-2 text-center">
          <div>
            <p class="text-lg font-bold">{{ e.entradas }}</p>
            <p class="text-[11px] text-suave">entradas</p>
          </div>
          <div>
            <p class="text-lg font-bold text-laranja">{{ e.em_estoque }}</p>
            <p class="text-[11px] text-suave">no estoque</p>
          </div>
          <div>
            <p class="text-lg font-bold text-verde">{{ e.entregues }}</p>
            <p class="text-[11px] text-suave">entregues</p>
          </div>
          <div>
            <p class="text-lg font-bold text-vermelho">{{ e.devolvidos }}</p>
            <p class="text-[11px] text-suave">devolvidos</p>
          </div>
        </div>
      </div>
    </section>

    <section v-if="lotes.length" class="space-y-2">
      <h2 class="px-1 text-sm font-semibold text-suave">Lançamentos de hoje</h2>
      <ul class="divide-y divide-white/5 overflow-hidden rounded-2xl bg-cartao">
        <li v-for="l in lotes" :key="l.id" class="flex items-center justify-between px-4 py-2.5 text-sm">
          <span>
            <span class="text-suave">{{ hora(l.criado_em) }}</span>
            · {{ NOMES_OPERACAO[l.tipo].titulo.split(' ')[0] }}
            <span class="text-suave">{{ l.empresas?.nome ?? l.entregadores?.nome }}</span>
          </span>
          <span class="font-semibold">{{ l.quantidade }}</span>
        </li>
      </ul>
    </section>

    <JanelaModal v-model="janela" :titulo="`Pacotes de ${detalhe?.nome ?? ''} hoje`">
      <p class="mb-2 text-sm text-suave">
        {{ detalhe?.pacotes.filter((p) => !p.retornado).length }} com ele ·
        {{ detalhe?.pacotes.filter((p) => p.retornado).length }} retornado(s)
      </p>
      <ul class="divide-y divide-white/5 rounded-xl bg-painel">
        <li v-for="(p, i) in detalhe?.pacotes" :key="i" class="flex justify-between px-3 py-2 font-mono text-sm">
          <span :class="{ 'text-suave line-through': p.retornado }">{{ p.codigo }}</span>
          <span v-if="p.retornado" class="font-sans text-xs text-azul">retornou</span>
        </li>
      </ul>
    </JanelaModal>
  </div>
</template>
