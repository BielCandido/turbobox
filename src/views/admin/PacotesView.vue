<script setup lang="ts">
// Procura um pacote (inteiro ou por um pedaço do código) e mostra por onde ele passou.
// Embaixo, o que está no estoque, começando pelo que está parado há mais tempo.
import { ref, watch } from 'vue'
import Icone from '@/components/Icone.vue'
import LeitorCodigo from '@/components/LeitorCodigo.vue'
import {
  LIMITE_BUSCA,
  buscarPacotes,
  diasDesde,
  listarEstoque,
  type PacoteAchado,
  type PacoteEmEstoque,
} from '@/lib/consulta'
import { diaMes } from '@/lib/pacotes'
import { supabase } from '@/lib/supabase'
import { useTempoReal } from '@/lib/tempoReal'
import { useAvisosStore } from '@/stores/avisos'

const avisos = useAvisosStore()

// ---- Busca ----
const leitor = ref<InstanceType<typeof LeitorCodigo> | null>(null)
const termo = ref('')
const procurando = ref(false)
const achados = ref<PacoteAchado[] | null>(null)
let pedido = 0

async function procurar(codigo: string) {
  leitor.value?.fecharCamera()
  const meu = ++pedido
  termo.value = codigo
  procurando.value = true
  achados.value = null
  try {
    const r = await buscarPacotes(codigo)
    if (meu === pedido) achados.value = r
  } catch (e) {
    if (meu !== pedido) return
    termo.value = ''
    avisos.erro((e as Error).message)
  } finally {
    if (meu === pedido) procurando.value = false
  }
}

function limparBusca() {
  pedido++
  termo.value = ''
  achados.value = null
  procurando.value = false
}

function situacao(p: PacoteAchado) {
  if (p.situacao === 'estoque') return { texto: 'No estoque', tag: 'bg-laranja/15 text-laranja', marca: 'marca-saida' }
  if (p.situacao === 'devolvido') return { texto: 'Devolvido', tag: 'bg-vermelho/15 text-vermelho', marca: 'marca-devolucao' }
  return { texto: `Com ${p.entregadores?.nome ?? 'entregador'}`, tag: 'bg-verde/15 text-verde', marca: 'marca-entrada' }
}

function historico(p: PacoteAchado) {
  const passos = [{ data: diaMes(p.data_entrada), texto: `Entrou, de ${p.empresas?.nome ?? 'empresa'}` }]
  for (const s of p.saidas) {
    const nome = s.entregadores?.nome ?? 'entregador'
    passos.push({ data: diaMes(s.data), texto: `Saiu com ${nome}` })
    if (s.retornado_em) {
      const dia = new Date(s.retornado_em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
      passos.push({ data: dia, texto: `Voltou de ${nome}` })
    }
  }
  if (p.data_devolucao) passos.push({ data: diaMes(p.data_devolucao), texto: 'Devolvido à empresa' })
  return passos
}

// ---- Estoque ----
const POR_VEZ = 50
const DIAS_PARADO = 3
const empresas = ref<{ id: number; nome: string }[]>([])
const empresaId = ref<number | null>(null)
const estoque = ref<PacoteEmEstoque[]>([])
const total = ref(0)
const carregando = ref(true)
let carga = 0

async function carregarEstoque(mais = false) {
  const minha = ++carga
  try {
    const de = mais ? estoque.value.length : 0
    // Ao atualizar, mantém a quantidade que a pessoa já tinha aberto
    const quantos = mais ? POR_VEZ : Math.max(POR_VEZ, estoque.value.length)
    const r = await listarEstoque(empresaId.value, de, quantos)
    if (minha !== carga) return
    estoque.value = mais ? [...estoque.value, ...r.pacotes] : r.pacotes
    total.value = r.total
    carregando.value = false
  } catch (e) {
    if (minha === carga) avisos.erro((e as Error).message)
  }
}

useTempoReal(async () => {
  carregarEstoque()
  if (empresas.value.length) return
  const { data } = await supabase.from('empresas').select('id, nome').is('excluido_em', null).order('nome')
  empresas.value = data ?? []
})
watch(empresaId, () => {
  estoque.value = []
  carregando.value = true
  carregarEstoque()
})

function tempo(data: string) {
  const d = diasDesde(data)
  return d <= 0 ? 'chegou hoje' : d === 1 ? 'há 1 dia' : `há ${d} dias`
}
</script>

<template>
  <div class="space-y-6">
    <RouterLink :to="{ name: 'admin-estoque' }" class="-ml-1 -mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-suave">
      <Icone nome="voltar" :tamanho="18" /> Estoque
    </RouterLink>

    <section class="space-y-3">
      <LeitorCodigo ref="leitor" @lido="procurar" />
      <p v-if="!termo" class="text-sm text-suave">Bipe o pacote ou digite só um pedaço do código e aperte Enter.</p>

      <template v-else>
        <div class="flex items-center justify-between gap-3">
          <p class="min-w-0 truncate text-suave">Procurando <span class="font-mono text-texto">{{ termo }}</span></p>
          <button class="botao-texto shrink-0" @click="limparBusca">Limpar busca</button>
        </div>
        <p v-if="procurando" class="py-3 text-center text-suave">Carregando…</p>
        <p v-else-if="achados && !achados.length" class="rounded-md border border-dashed border-white/10 px-4 py-4 text-sm text-suave">
          Nenhum pacote com esse código. Confira os números ou veja se a entrada foi bipada.
        </p>
        <article v-for="p in achados?.slice(0, LIMITE_BUSCA)" :key="p.id" class="cartao" :class="situacao(p).marca">
          <p class="break-all font-mono text-lg tracking-wide">{{ p.codigo }}</p>
          <span class="etiqueta mt-1" :class="situacao(p).tag">{{ situacao(p).texto }}</span>
          <ol class="mt-3 space-y-1.5 border-t border-white/[0.06] pt-3">
            <li v-for="(h, i) in historico(p)" :key="i" class="flex gap-3">
              <span class="numero w-12 shrink-0 pt-0.5 text-lg text-suave">{{ h.data }}</span>
              <span>{{ h.texto }}</span>
            </li>
          </ol>
        </article>
        <p v-if="achados && achados.length > LIMITE_BUSCA" class="text-sm text-suave">
          Há mais pacotes parecidos. Digite mais números do código para achar o certo.
        </p>
      </template>
    </section>

    <section>
      <h2 class="rotulo">No estoque, mais antigos primeiro</h2>
      <p class="numero mb-3 text-4xl text-laranja">{{ carregando ? '–' : total }}</p>
      <select v-if="empresas.length > 1" v-model="empresaId" class="campo mb-2" aria-label="Filtrar por empresa">
        <option :value="null">Todas as empresas</option>
        <option v-for="e in empresas" :key="e.id" :value="e.id">{{ e.nome }}</option>
      </select>
      <p v-if="!carregando && !total" class="rounded-md border border-dashed border-white/10 px-4 py-4 text-sm text-suave">
        Nenhum pacote parado. Tudo o que entrou já saiu ou foi devolvido.
      </p>
      <ul v-if="estoque.length" class="divide-y divide-white/[0.06] overflow-hidden rounded-md border border-white/[0.06] bg-cartao">
        <li v-for="p in estoque" :key="p.id" class="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5">
          <div class="min-w-0">
            <p class="truncate font-mono tracking-wide">{{ p.codigo }}</p>
            <p class="truncate text-sm text-suave">{{ p.empresas?.nome }} · entrou {{ diaMes(p.data_entrada) }}</p>
          </div>
          <span class="shrink-0 text-sm" :class="diasDesde(p.data_entrada) >= DIAS_PARADO ? 'font-semibold text-vermelho' : 'text-suave'">
            {{ tempo(p.data_entrada) }}
          </span>
        </li>
      </ul>
      <button v-if="estoque.length < total" class="botao-secundario mt-2 w-full" @click="carregarEstoque(true)">
        Mostrar mais {{ Math.min(POR_VEZ, total - estoque.length) }}
      </button>
    </section>
  </div>
</template>
