<script setup lang="ts">
// Detalhe de uma empresa ou entregador na quinzena: relatório dia a dia,
// marcar recebido/pago, desfazer, fechar/reabrir e enviar pelo WhatsApp.
import { computed, ref, watch } from 'vue'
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
const carregando = ref(true)

async function carregar() {
  carregando.value = true
  try {
    const tabela = ehEmpresa.value ? 'empresas' : 'entregadores'
    const [r, b, t] = await Promise.all([
      relatorioQuinzena(props.linha.tipo, props.linha.referencia_id, props.inicio),
      listarBaixas(props.linha.tipo, props.linha.referencia_id, props.inicio),
      supabase.from(tabela).select('telefone').eq('id', props.linha.referencia_id).maybeSingle(),
    ])
    linhas.value = r
    baixas.value = b
    telefone.value = (t.data as { telefone: string | null } | null)?.telefone ?? null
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
    <p class="text-sm text-suave">{{ nomeQuinzena(inicio) }} · {{ periodoQuinzena(inicio) }}</p>

    <div class="grid grid-cols-3 gap-2 text-center">
      <div class="rounded-xl bg-painel p-2">
        <p class="text-[11px] text-suave">Total</p>
        <p class="font-bold">{{ formatarMoeda(linha.total) }}</p>
      </div>
      <div class="rounded-xl bg-painel p-2">
        <p class="text-[11px] capitalize text-suave">{{ feito }}</p>
        <p class="font-bold text-verde">{{ formatarMoeda(linha.baixado) }}</p>
      </div>
      <div class="rounded-xl bg-painel p-2">
        <p class="text-[11px] text-suave">Pendente</p>
        <p class="font-bold" :class="sit.cor">{{ formatarMoeda(linha.pendente) }}</p>
      </div>
    </div>

    <p v-if="linha.fechada" class="rounded-xl bg-azul/10 px-3 py-2 text-sm text-azul">🔒 Quinzena fechada para {{ linha.nome }}.</p>

    <!-- Dia a dia -->
    <section>
      <h3 class="mb-1 text-sm font-semibold text-suave">Dia a dia</h3>
      <p v-if="carregando" class="py-3 text-center text-sm text-suave">Carregando…</p>
      <p v-else-if="!linhas.length" class="py-3 text-center text-sm text-suave">Nenhuma entrega nesta quinzena.</p>
      <table v-else class="w-full text-sm">
        <thead class="text-left text-[11px] text-suave">
          <tr>
            <th class="py-1 font-normal">Dia</th>
            <th v-if="!ehEmpresa" class="py-1 text-right font-normal">Saiu</th>
            <th v-if="!ehEmpresa" class="py-1 text-right font-normal">Voltou</th>
            <th class="py-1 text-right font-normal">Entregues</th>
            <th class="py-1 text-right font-normal">Valor</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-white/5">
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
      <h3 class="text-sm font-semibold text-suave">Marcar como {{ feito }}</h3>
      <ul v-if="baixas.length" class="divide-y divide-white/5 rounded-xl bg-painel">
        <li v-for="b in baixas" :key="b.id" class="flex items-center justify-between px-3 py-2 text-sm">
          <span>{{ diaMes(b.data) }} · <b class="text-verde">{{ formatarMoeda(b.valor) }}</b></span>
          <button class="text-xs text-vermelho underline" @click="desfazer(b)">Desfazer</button>
        </li>
      </ul>
      <form class="grid grid-cols-[1fr_auto] gap-2" @submit.prevent="baixar">
        <div class="grid grid-cols-2 gap-2">
          <input v-model="valorBaixa" class="campo" inputmode="decimal" placeholder="Valor" aria-label="Valor" />
          <input v-model="dataBaixa" type="date" class="campo" aria-label="Data" :max="hoje()" />
        </div>
        <button class="botao-primario" :disabled="salvando || !valorBaixa">OK</button>
      </form>
      <p class="text-xs text-suave">O valor já vem com o pendente. Dá para trocar se o pagamento for parcial.</p>
    </section>

    <!-- Ações -->
    <div class="grid gap-2">
      <a class="botao-primario bg-verde" :href="linkWhatsApp(texto, telefone)" target="_blank" rel="noopener">Enviar relatório no WhatsApp</a>
      <button class="botao-secundario" @click="copiar">Copiar relatório</button>
      <button class="botao-secundario" @click="alternarFechamento">
        {{ linha.fechada ? 'Reabrir quinzena' : 'Fechar quinzena' }}
      </button>
    </div>
  </div>
</template>
