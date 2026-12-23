<script setup lang="ts">
// Detalhe de uma empresa ou entregador na quinzena: relatório dia a dia,
// marcar recebido/pago, desfazer, fechar/reabrir e enviar pelo WhatsApp.
import { computed, ref, watch } from 'vue'
import Icone from '@/components/Icone.vue'
import { formatarMoeda, lerValor } from '@/lib/formato'
import {
  desfazerBaixa,
  fecharQuinzena,
  linkWhatsApp,
  listarBaixas,
  nomeQuinzena,
  periodoQuinzena,
  registrarBaixa,
  relatorioQuinzena,
  situacao,
  textoRelatorio,
  type Baixa,
  type LinhaRelatorio,
  type LinhaResumo,
} from '@/lib/financeiro'
import { diaMes, hoje } from '@/lib/pacotes'
import { supabase } from '@/lib/supabase'
import { useAvisosStore } from '@/stores/avisos'

const props = defineProps<{ linha: LinhaResumo; inicio: string }>()
const emit = defineEmits<{ alterado: [] }>()
const avisos = useAvisosStore()

const ehEmpresa = computed(() => props.linha.tipo === 'empresa')
const feito = computed(() => (ehEmpresa.value ? 'recebido' : 'pago'))
const sit = computed(() => situacao(props.linha, props.linha.tipo))

const linhas = ref<LinhaRelatorio[]>([])
const baixas = ref<Baixa[]>([])
const telefone = ref<string | null>(null)
const pix = ref<string | null>(null)
/** Dia em que o próprio entregador mexeu nos dados, se foi há pouco (proteção contra troca de PIX) */
const pixMudouEm = ref<string | null>(null)
const DIAS_ALERTA_PIX = 15
const carregando = ref(true)

async function carregar() {
  carregando.value = true
  try {
    const [r, b, t] = await Promise.all([
      relatorioQuinzena(props.linha.tipo, props.linha.referencia_id, props.inicio),
      listarBaixas(props.linha.tipo, props.linha.referencia_id, props.inicio),
      ehEmpresa.value
        ? supabase.from('empresas').select('telefone').eq('id', props.linha.referencia_id).maybeSingle()
        : supabase.from('entregadores').select('telefone, pix, usuario_id, atualizado_em, atualizado_por').eq('id', props.linha.referencia_id).maybeSingle(),
    ])
    linhas.value = r
    baixas.value = b
    const cadastro = t.data as {
      telefone: string | null
      pix?: string | null
      usuario_id?: string
      atualizado_em?: string
      atualizado_por?: string | null
    } | null
    telefone.value = cadastro?.telefone ?? null
    pix.value = cadastro?.pix ?? null
    const mudou = cadastro?.atualizado_em ? new Date(cadastro.atualizado_em) : null
    pixMudouEm.value =
      mudou && cadastro?.atualizado_por === cadastro?.usuario_id && Date.now() - mudou.getTime() < DIAS_ALERTA_PIX * 864e5
        ? mudou.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
        : null
  } catch (e) {
    avisos.erro((e as Error).message)
  } finally {
    carregando.value = false
  }
}
watch(() => [props.linha.referencia_id, props.linha.tipo, props.inicio, props.linha.baixado, props.linha.fechada], carregar, { immediate: true })

// ---- Marcar recebido/pago ----
const valorBaixa = ref('')
const dataBaixa = ref(hoje())
const salvando = ref(false)
watch(
  () => props.linha.pendente,
  (p) => (valorBaixa.value = p > 0 ? p.toFixed(2).replace('.', ',') : ''),
  { immediate: true },
)

async function baixar() {
  const valor = lerValor(valorBaixa.value)
  if (!Number.isFinite(valor) || valor <= 0) return avisos.erro('Informe um valor maior que zero.')
  salvando.value = true
  try {
    await registrarBaixa(props.linha.tipo, props.linha.referencia_id, props.inicio, Math.round(valor * 100) / 100, dataBaixa.value)
    avisos.sucesso(`${formatarMoeda(valor)} marcado como ${feito.value}.`)
    emit('alterado')
  } catch (e) {
    avisos.erro((e as Error).message)
  } finally {
    salvando.value = false
  }
}

async function desfazer(b: Baixa) {
  const ok = await avisos.confirmar({
    titulo: 'Desfazer?',
    texto: `O ${feito.value} de ${formatarMoeda(b.valor)} em ${diaMes(b.data)} volta a ficar pendente.`,
    botao: 'Desfazer',
    perigo: true,
  })
  if (!ok) return
  try {
    await desfazerBaixa(b.id)
    avisos.sucesso('Desfeito.')
    emit('alterado')
  } catch (e) {
    avisos.erro((e as Error).message)
  }
}

// ---- Fechar / reabrir quinzena ----
async function alternarFechamento() {
  const fechar = !props.linha.fechada
  const ok = await avisos.confirmar({
    titulo: fechar ? 'Fechar a quinzena?' : 'Reabrir a quinzena?',
    texto: fechar
      ? `Os lançamentos de ${props.linha.nome} de ${periodoQuinzena(props.inicio)} ficam travados. Ainda dá para marcar como ${feito.value}.`
      : `Os lançamentos de ${props.linha.nome} de ${periodoQuinzena(props.inicio)} voltam a poder ser alterados.`,
    botao: fechar ? 'Fechar quinzena' : 'Reabrir',
  })
  if (!ok) return
  try {
    await fecharQuinzena(props.linha.tipo, props.linha.referencia_id, props.inicio, fechar)
    avisos.sucesso(fechar ? 'Quinzena fechada.' : 'Quinzena reaberta.')
    emit('alterado')
  } catch (e) {
    avisos.erro((e as Error).message)
  }
}

// ---- Relatório ----
const texto = computed(() =>
  textoRelatorio({
    tipo: props.linha.tipo,
    nome: props.linha.nome,
    inicio: props.inicio,
    linhas: linhas.value,
    baixado: props.linha.baixado,
  }),
)

async function copiarPix() {
  try {
    await navigator.clipboard.writeText(pix.value ?? '')
    avisos.sucesso('Chave PIX copiada. É só colar no app do banco.')
  } catch {
    avisos.erro('Não foi possível copiar. Segure o dedo na chave para copiar.')
  }
}

async function copiar() {
  try {
    await navigator.clipboard.writeText(texto.value)
    avisos.sucesso('Relatório copiado. É só colar no WhatsApp.')
  } catch {
    avisos.erro('Não foi possível copiar. Use o botão do WhatsApp.')
  }
}
</script>

<template>
  <div class="space-y-4">
    <p class="-mt-2 text-sm text-suave">{{ nomeQuinzena(inicio) }} · {{ periodoQuinzena(inicio) }}</p>

    <dl class="grid grid-cols-3 divide-x divide-white/[0.06] rounded-md bg-painel py-3">
      <div class="px-3">
        <dt class="text-[11px] uppercase tracking-wider text-suave">Total</dt>
        <dd class="numero mt-1 text-xl">{{ formatarMoeda(linha.total) }}</dd>
      </div>
      <div class="px-3">
        <dt class="text-[11px] uppercase tracking-wider text-suave">{{ feito }}</dt>
        <dd class="numero mt-1 text-xl text-verde">{{ formatarMoeda(linha.baixado) }}</dd>
      </div>
      <div class="px-3">
        <dt class="text-[11px] uppercase tracking-wider text-suave">Falta</dt>
        <dd class="numero mt-1 text-xl" :class="sit.cor">{{ formatarMoeda(linha.pendente) }}</dd>
      </div>
    </dl>

    <div v-if="linha.fechada" class="overflow-hidden rounded-md bg-painel">
      <div class="faixa h-1.5" />
      <p class="flex items-center gap-2 px-3 py-2.5 text-sm">
        <Icone nome="cadeado" :tamanho="18" class="text-laranja" />
        Quinzena fechada. Os lançamentos de {{ linha.nome }} neste período estão travados.
      </p>
    </div>

    <!-- Dia a dia -->
    <section>
      <h3 class="rotulo">Dia a dia</h3>
      <p v-if="carregando" class="py-3 text-center text-sm text-suave">Carregando…</p>
      <p v-else-if="!linhas.length" class="py-3 text-center text-sm text-suave">Nenhuma entrega nesta quinzena.</p>
      <table v-else class="w-full tabular-nums">
        <thead class="text-left text-[11px] uppercase tracking-wider text-suave">
          <tr>
            <th class="py-1 font-normal">Dia</th>
            <th v-if="!ehEmpresa" class="py-1 text-right font-normal">Saiu</th>
            <th v-if="!ehEmpresa" class="py-1 text-right font-normal">Voltou</th>
            <th class="py-1 text-right font-normal">Entregues</th>
            <th class="py-1 text-right font-normal">Valor</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-white/[0.06]">
          <tr v-for="l in linhas" :key="l.data">
            <td class="py-1.5">{{ diaMes(l.data) }}</td>
            <td v-if="!ehEmpresa" class="py-1.5 text-right">{{ l.saiu }}</td>
            <td v-if="!ehEmpresa" class="py-1.5 text-right">{{ l.retornou }}</td>
            <td class="py-1.5 text-right font-semibold">{{ l.entregues }}</td>
            <td class="py-1.5 text-right">{{ formatarMoeda(l.valor) }}</td>
          </tr>
        </tbody>
      </table>
    </section>

    <!-- Baixas -->
    <section class="space-y-2">
      <template v-if="!ehEmpresa && !carregando">
        <h3 class="rotulo">Chave PIX</h3>
        <div v-if="pix" class="!mb-4 flex items-center justify-between gap-2 rounded-md bg-painel py-1 pl-3 pr-1">
          <span class="min-w-0 select-all break-all font-mono">{{ pix }}</span>
          <button class="botao-texto min-h-12 shrink-0 !px-3" @click="copiarPix">Copiar</button>
        </div>
        <p v-if="pix && pixMudouEm" class="!mb-4 rounded-md border-l-4 border-vermelho bg-vermelho/10 px-3 py-2 text-sm">
          O entregador mudou os próprios dados em {{ pixMudouEm }}. Confirme a chave com ele antes de pagar.
        </p>
        <p v-if="!pix" class="!mb-4 text-sm text-suave">Sem chave cadastrada. Ele pode preencher no Perfil, ou você em Cadastros.</p>
      </template>
      <h3 class="rotulo">Marcar como {{ feito }}</h3>
      <ul v-if="baixas.length" class="divide-y divide-white/[0.06] rounded-md bg-painel">
        <li v-for="b in baixas" :key="b.id" class="flex items-center justify-between py-1 pl-3 pr-1">
          <span class="tabular-nums">{{ diaMes(b.data) }} · <b class="text-verde">{{ formatarMoeda(b.valor) }}</b></span>
          <button class="botao-texto !text-vermelho" @click="desfazer(b)">Desfazer</button>
        </li>
      </ul>
      <form class="grid grid-cols-[1fr_auto] gap-2" @submit.prevent="baixar">
        <div class="grid grid-cols-2 gap-2">
          <input v-model="valorBaixa" class="campo" inputmode="decimal" placeholder="Valor" aria-label="Valor" />
          <input v-model="dataBaixa" type="date" class="campo" aria-label="Data" :max="hoje()" />
        </div>
        <button class="botao-secundario border-verde/40 text-verde" :disabled="salvando || !valorBaixa" :aria-label="`Marcar como ${feito}`">
          <Icone nome="check" />
        </button>
      </form>
      <p class="text-xs text-suave">O valor já vem com o pendente. Dá para trocar se o pagamento for parcial.</p>
    </section>

    <!-- Ações -->
    <div class="grid gap-2">
      <a class="botao-primario" :href="linkWhatsApp(texto, telefone)" target="_blank" rel="noopener">
        <Icone nome="whatsapp" /> Enviar relatório no WhatsApp
      </a>
      <div class="grid grid-cols-2 gap-2">
        <button class="botao-secundario" @click="copiar"><Icone nome="copiar" /> Copiar</button>
        <button class="botao-secundario" @click="alternarFechamento">
          <Icone nome="cadeado" /> {{ linha.fechada ? 'Reabrir' : 'Fechar quinzena' }}
        </button>
      </div>
    </div>
  </div>
</template>
