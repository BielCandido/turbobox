<script setup lang="ts">
// Tela de bipagem usada nas quatro operações (entrada, saída, retorno e devolução).
// Cada código bipado é conferido na hora com o banco, para avisar problemas antes
// de confirmar. A regra que vale de verdade é a do banco, conferida ao confirmar.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import Icone from '@/components/Icone.vue'
import LeitorCodigo, { type UltimaLeitura } from '@/components/LeitorCodigo.vue'
import {
  ESTILO_OPERACAO,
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
import { useAuthStore } from '@/stores/auth'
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
  await recuperarRascunho()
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
    codigo: item.codigo,
    empresaId: empresaId.value,
    entregadorId: entregadorId.value,
    souEntregador: props.souEntregador,
  })
}

const comProblema = computed(() => itens.value.filter((i) => problema(i) && !i.erroConsulta))

// Resultado do último bipe, mostrado junto da imagem da câmera
const avisoRepetido = ref('')
const ultimoCodigo = ref('')
const ultima = computed<UltimaLeitura | null>(() => {
  const codigo = ultimoCodigo.value
  const item = itens.value.find((i) => i.codigo === codigo)
  if (!item) return null
  if (avisoRepetido.value === codigo) return { codigo, estado: 'problema', texto: 'já estava na lista' }
  if (item.consultando) return { codigo, estado: 'conferindo', texto: 'conferindo…' }
  if (item.erroConsulta) return { codigo, estado: 'conferindo', texto: 'na lista, será conferido ao confirmar' }
  const p = problema(item)
  return p ? { codigo, estado: 'problema', texto: p } : { codigo, estado: 'ok', texto: 'na lista' }
})

async function bipar(codigo: string) {
  ultimoCodigo.value = codigo
  avisoRepetido.value = ''
  if (itens.value.some((i) => i.codigo === codigo)) {
    avisoRepetido.value = codigo
    sinalLeitura(false)
    avisos.erro(`${codigo} já foi bipado nesta lista.`)
    return
  }
  // O bipe sai na hora, sem esperar a internet. Se houver problema, o som de erro vem depois.
  sinalLeitura(true)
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
  if (problema(reativo) && !reativo.erroConsulta) sinalLeitura(false)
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

// ---- Rascunho no aparelho ----
// A lista bipada fica salva no celular enquanto não é confirmada. Se a tela recarregar,
// o celular desligar ou o navegador fechar no meio, ela volta ao abrir de novo.
interface Rascunho {
  codigos: string[]
  empresaId: number | null
  entregadorId: number | null
  data: string
  observacao: string
}
const auth = useAuthStore()
const chaveRascunho = computed(() => `turbobox:bipagem:${auth.perfil?.id ?? ''}:${props.tipo}`)
let recuperado = false

function salvarRascunho() {
  if (!recuperado) return
  try {
    if (!itens.value.length) return localStorage.removeItem(chaveRascunho.value)
    const r: Rascunho = {
      codigos: itens.value.map((i) => i.codigo),
      empresaId: empresaId.value,
      entregadorId: entregadorId.value,
      data: data.value,
      observacao: observacao.value,
    }
    localStorage.setItem(chaveRascunho.value, JSON.stringify(r))
  } catch {
    /* sem espaço ou modo privado: segue só na memória */
  }
}

async function recuperarRascunho() {
  let r: Rascunho | null = null
  try {
    r = JSON.parse(localStorage.getItem(chaveRascunho.value) ?? 'null')
  } catch {
    r = null
  }
  recuperado = true
  if (!r?.codigos?.length) return
  // Só volta a empresa/entregador se ainda existir na lista
  if (r.empresaId && empresas.value.some((e) => e.id === r.empresaId)) empresaId.value = r.empresaId
  if (r.entregadorId && entregadores.value.some((e) => e.id === r.entregadorId)) entregadorId.value = r.entregadorId
  if (r.data && r.data <= hoje()) data.value = r.data
  observacao.value = r.observacao ?? ''
  itens.value = r.codigos.map((codigo) => ({ codigo, consultando: true }))
  avisos.sucesso(`Lista recuperada: ${r.codigos.length} pacote${r.codigos.length === 1 ? '' : 's'} ainda não confirmado${r.codigos.length === 1 ? '' : 's'}.`)
  try {
    const situacoes = await consultarSituacao(r.codigos)
    const porCodigo = new Map(situacoes.map((s) => [s.codigo, s]))
    for (const item of itens.value) item.situacao = porCodigo.get(item.codigo)
  } catch {
    for (const item of itens.value) item.erroConsulta = true
  }
  for (const item of itens.value) item.consultando = false
}

watch([itens, empresaId, entregadorId, data, observacao], salvarRascunho, { deep: true })

// Aviso do navegador ao fechar ou recarregar a página com lista pendente
function avisarSaida(e: BeforeUnloadEvent) {
  if (itens.value.length) e.preventDefault()
}
window.addEventListener('beforeunload', avisarSaida)
onBeforeUnmount(() => window.removeEventListener('beforeunload', avisarSaida))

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
  const ok = await avisos.confirmar({
    titulo: 'Sair sem confirmar?',
    texto:
      itens.value.length === 1
        ? 'Há 1 pacote bipado que ainda não foi registrado. A lista será descartada.'
        : `Há ${itens.value.length} pacotes bipados que ainda não foram registrados. A lista será descartada.`,
    botao: 'Sair e descartar',
    perigo: true,
  })
  if (ok) {
    itens.value = []
    salvarRascunho()
  }
  return ok
})
</script>

<template>
  <div class="space-y-3">
    <div class="cartao space-y-3" :class="ESTILO_OPERACAO[tipo].marca">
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

    <LeitorCodigo ref="leitor" :desativado="salvando" :ultima="ultima" :total="itens.length" @lido="bipar" />

    <div class="flex items-end justify-between gap-3">
      <div>
        <p class="rotulo">Bipados</p>
        <p class="numero text-6xl">{{ itens.length }}</p>
      </div>
      <div class="flex flex-col items-end gap-1 pb-1">
        <span v-if="comProblema.length" class="etiqueta bg-vermelho/15 text-vermelho">{{ comProblema.length }} com problema</span>
        <div class="flex gap-3">
          <button v-if="comProblema.length" class="botao-texto !text-vermelho" @click="removerComProblema">Tirar os com problema</button>
          <button v-if="itens.length" class="botao-texto" @click="limpar">Limpar</button>
        </div>
      </div>
    </div>

    <ul v-if="itens.length" class="space-y-1.5">
      <li
        v-for="item in itens"
        :key="item.codigo"
        class="flex items-center gap-3 rounded-md border-l-4 bg-cartao py-2 pl-3 pr-1"
        :class="item.consultando ? 'animate-pulse border-l-suave' : problema(item) ? (item.erroConsulta ? 'border-l-laranja' : 'border-l-vermelho bg-vermelho/[0.06]') : 'border-l-verde'"
      >
        <div class="min-w-0 flex-1">
          <p class="truncate font-mono tracking-wide">{{ item.codigo }}</p>
          <p v-if="problema(item)" class="text-xs" :class="item.erroConsulta ? 'text-laranja' : 'text-vermelho'">{{ problema(item) }}</p>
          <p v-else-if="item.situacao?.empresa && !item.consultando" class="text-xs text-suave">{{ item.situacao.empresa }}</p>
        </div>
        <button class="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-suave active:bg-painel" :aria-label="`Remover ${item.codigo}`" @click="remover(item.codigo)">
          <Icone nome="fechar" :tamanho="18" />
        </button>
      </li>
    </ul>
    <div v-else class="rounded-md border border-dashed border-white/10 px-4 py-6 text-suave">
      <p class="font-medium text-texto">Bipe o primeiro pacote.</p>
      <p class="mt-1 text-sm">Use o leitor, a câmera ou digite o código e aperte Enter. Verde está certo, vermelho tem problema.</p>
    </div>

    <textarea v-if="usaObservacao && itens.length" v-model="observacao" class="campo" rows="2" placeholder="Observação (opcional)" />

    <div class="sticky bottom-20 pt-1">
      <button class="botao-primario min-h-14 w-full shadow-lg shadow-black/60" :disabled="salvando || !itens.length" @click="confirmar">
        {{ salvando ? 'Registrando…' : faltaEscolha && itens.length ? faltaEscolha : textoBotao }}
      </button>
    </div>
  </div>
</template>
