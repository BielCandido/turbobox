<script setup lang="ts">
// Tela de bipagem usada nas quatro operações (entrada, saída, retorno e devolução).
// Cada código bipado é conferido na hora com o banco, para avisar problemas antes
// de confirmar. A regra que vale de verdade é a do banco, conferida ao confirmar.
import { computed, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import LeitorCodigo from '@/components/LeitorCodigo.vue'
import {
  NOMES_OPERACAO,
  consultarSituacao,
  hoje,
  problemaDoCodigo,
  registrarOperacao,
  sinalLeitura,
  type SituacaoCodigo,
  type TipoOperacao,
} from '@/lib/pacotes'
import { supabase } from '@/lib/supabase'
import { useAvisosStore } from '@/stores/avisos'

const props = defineProps<{ tipo: TipoOperacao; souEntregador?: boolean }>()
const emit = defineEmits<{ registrado: [] }>()

const avisos = useAvisosStore()
const nomes = computed(() => NOMES_OPERACAO[props.tipo])
const usaEmpresa = computed(() => props.tipo === 'entrada' || props.tipo === 'devolucao')
const usaEntregador = computed(() => !props.souEntregador && (props.tipo === 'saida' || props.tipo === 'retorno'))
const escolheData = computed(() => props.tipo !== 'retorno')
const usaObservacao = computed(() => props.tipo !== 'saida')

// ---- Escolhas do topo ----
interface Opcao {
  id: number
  nome: string
}
const empresas = ref<Opcao[]>([])
const entregadores = ref<Opcao[]>([])
const empresaId = ref<number | null>(null)
const entregadorId = ref<number | null>(null)
const data = ref(hoje())
const observacao = ref('')

onMounted(async () => {
  if (usaEmpresa.value) {
    const { data: d } = await supabase.from('empresas').select('id, nome').eq('ativo', true).is('excluido_em', null).order('nome')
    empresas.value = d ?? []
    if (empresas.value.length === 1) empresaId.value = empresas.value[0]!.id
  }
  if (usaEntregador.value) {
    const { data: d } = await supabase.from('entregadores').select('id, nome').eq('ativo', true).is('excluido_em', null).order('nome')
    entregadores.value = d ?? []
  }
})

const faltaEscolha = computed(() => {
  if (usaEmpresa.value && !empresaId.value) return 'Escolha a empresa'
  if (usaEntregador.value && !entregadorId.value) return 'Escolha o entregador'
  return ''
})

// ---- Lista de bipados ----
interface Item {
  codigo: string
  consultando: boolean
  situacao?: SituacaoCodigo
  erroConsulta?: boolean
}
const itens = ref<Item[]>([])
const leitor = ref<InstanceType<typeof LeitorCodigo> | null>(null)

function problema(item: Item) {
  if (item.consultando) return null
  if (item.erroConsulta) return 'não foi possível conferir (será conferido ao confirmar)'
  return problemaDoCodigo(props.tipo, item.situacao, {
    empresaId: empresaId.value,
    entregadorId: entregadorId.value,
    souEntregador: props.souEntregador,
  })
}

const comProblema = computed(() => itens.value.filter((i) => problema(i) && !i.erroConsulta))

async function bipar(codigo: string) {
  if (itens.value.some((i) => i.codigo === codigo)) {
    sinalLeitura(false)
    avisos.erro(`${codigo} já foi bipado nesta lista.`)
    return
  }
  const item: Item = { codigo, consultando: true }
  itens.value.unshift(item)
  const reativo = itens.value[0]!
  try {
    const [s] = await consultarSituacao([codigo])
    reativo.situacao = s
  } catch {
    reativo.erroConsulta = true
  }
  reativo.consultando = false
  sinalLeitura(!problema(reativo))
}

function remover(codigo: string) {
  itens.value = itens.value.filter((i) => i.codigo !== codigo)
  leitor.value?.focar()
}

function removerComProblema() {
  const fora = new Set(comProblema.value.map((i) => i.codigo))
  itens.value = itens.value.filter((i) => !fora.has(i.codigo))
}

async function limpar() {
  const ok = await avisos.confirmar({
    titulo: 'Limpar a lista?',
    texto: `Os ${itens.value.length} códigos bipados serão descartados.`,
    botao: 'Limpar',
    perigo: true,
  })
  if (ok) itens.value = []
}

// Trocar a empresa ou o entregador muda quais códigos são válidos; o problema()
// é recalculado sozinho. Só devolve o foco ao campo de leitura.
watch([empresaId, entregadorId], () => leitor.value?.focar())

// ---- Confirmar ----
const salvando = ref(false)
const textoBotao = computed(() => {
  const n = itens.value.length
  const alvo =
    (usaEntregador.value && entregadores.value.find((e) => e.id === entregadorId.value)?.nome) ||
    (usaEmpresa.value && empresas.value.find((e) => e.id === empresaId.value)?.nome)
  return `${nomes.value.botao}: ${n} pacote${n === 1 ? '' : 's'}${alvo ? ` · ${alvo}` : ''}`
})

async function confirmar() {
  if (faltaEscolha.value) return avisos.erro(faltaEscolha.value + '.')
  if (!itens.value.length) return avisos.erro('Nenhum pacote bipado.')
  if (itens.value.some((i) => i.consultando)) return avisos.erro('Aguarde terminar de conferir os códigos.')
  if (comProblema.value.length) return avisos.erro('Remova os pacotes marcados em vermelho antes de confirmar.')

  salvando.value = true
  try {
    await registrarOperacao({
      tipo: props.tipo,
      codigos: itens.value.map((i) => i.codigo).reverse(),
      data: escolheData.value ? data.value : hoje(),
      empresaId: empresaId.value,
      entregadorId: entregadorId.value,
      observacao: observacao.value,
    })
    avisos.sucesso(`${nomes.value.feito}: ${itens.value.length} pacote${itens.value.length === 1 ? '' : 's'}.`)
    itens.value = []
    observacao.value = ''
    emit('registrado')
  } catch (e) {
    avisos.erro((e as Error).message)
  } finally {
    salvando.value = false
    leitor.value?.focar()
  }
}

// Não deixa sair da tela sem querer com pacotes bipados e não confirmados
onBeforeRouteLeave(async () => {
  if (!itens.value.length) return true
  return avisos.confirmar({
    titulo: 'Sair sem confirmar?',
    texto: `Há ${itens.value.length} pacotes bipados que ainda não foram registrados.`,
    botao: 'Sair e descartar',
    perigo: true,
  })
})
</script>

<template>
  <div class="space-y-3">
    <div class="cartao space-y-3">
      <div v-if="usaEmpresa">
        <label class="rotulo" for="bip-empresa">Empresa *</label>
        <select id="bip-empresa" v-model="empresaId" class="campo">
          <option :value="null" disabled>Escolha…</option>
          <option v-for="e in empresas" :key="e.id" :value="e.id">{{ e.nome }}</option>
        </select>
      </div>
      <div v-if="usaEntregador">
        <label class="rotulo" for="bip-entregador">Entregador *</label>
        <select id="bip-entregador" v-model="entregadorId" class="campo">
          <option :value="null" disabled>Escolha…</option>
          <option v-for="e in entregadores" :key="e.id" :value="e.id">{{ e.nome }}</option>
        </select>
      </div>
      <div v-if="escolheData">
        <label class="rotulo" for="bip-data">Data</label>
        <input id="bip-data" v-model="data" type="date" class="campo" :max="hoje()" />
      </div>
      <p v-else class="text-sm text-suave">
        {{ souEntregador ? 'Bipe os pacotes que saíram hoje e não foram entregues. Eles voltam para o estoque.' : 'Os pacotes voltam para o estoque com a data de hoje.' }}
      </p>
    </div>

    <LeitorCodigo ref="leitor" :desativado="salvando" @lido="bipar" />

    <div class="flex items-center justify-between px-1">
      <p class="text-sm text-suave">
        <span class="text-2xl font-bold text-texto">{{ itens.length }}</span>
        bipado{{ itens.length === 1 ? '' : 's' }}
        <span v-if="comProblema.length" class="text-vermelho"> · {{ comProblema.length }} com problema</span>
      </p>
      <div class="flex gap-3 text-sm">
        <button v-if="comProblema.length" class="text-vermelho underline" @click="removerComProblema">Remover com problema</button>
        <button v-if="itens.length" class="text-suave underline" @click="limpar">Limpar</button>
      </div>
    </div>

    <ul v-if="itens.length" class="divide-y divide-white/5 overflow-hidden rounded-2xl bg-cartao">
      <li v-for="item in itens" :key="item.codigo" class="flex items-center gap-3 px-4 py-2.5">
        <span
          class="h-2.5 w-2.5 shrink-0 rounded-full"
          :class="item.consultando ? 'animate-pulse bg-suave' : problema(item) ? (item.erroConsulta ? 'bg-laranja' : 'bg-vermelho') : 'bg-verde'"
        />
        <div class="min-w-0 flex-1">
          <p class="truncate font-mono text-sm">{{ item.codigo }}</p>
          <p v-if="problema(item)" class="text-xs" :class="item.erroConsulta ? 'text-laranja' : 'text-vermelho'">{{ problema(item) }}</p>
          <p v-else-if="item.situacao?.empresa && !item.consultando" class="text-xs text-suave">{{ item.situacao.empresa }}</p>
        </div>
        <button class="rounded-full p-2 text-suave hover:bg-painel" :aria-label="`Remover ${item.codigo}`" @click="remover(item.codigo)">✕</button>
      </li>
    </ul>
    <p v-else class="cartao text-center text-sm text-suave">
      Use o leitor, a câmera ou digite o código. Cada pacote aparece aqui.
    </p>

    <textarea v-if="usaObservacao && itens.length" v-model="observacao" class="campo" rows="2" placeholder="Observação (opcional)" />

    <div class="sticky bottom-20 pt-1">
      <button class="botao-primario w-full shadow-lg shadow-black/40" :disabled="salvando || !itens.length" @click="confirmar">
        {{ salvando ? 'Registrando…' : faltaEscolha && itens.length ? faltaEscolha : textoBotao }}
      </button>
    </div>
  </div>
</template>
