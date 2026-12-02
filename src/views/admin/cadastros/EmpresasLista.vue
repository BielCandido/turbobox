<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import JanelaModal from '@/components/JanelaModal.vue'
import { formatarMoeda, lerValor } from '@/lib/formato'
import { supabase } from '@/lib/supabase'
import { useAvisosStore } from '@/stores/avisos'
import type { Empresa } from '@/types'

const avisos = useAvisosStore()

const empresas = ref<Empresa[]>([])
const carregando = ref(true)
const mostrarInativas = ref(false)

const visiveis = computed(() => empresas.value.filter((e) => mostrarInativas.value || e.ativo))

async function carregar() {
  carregando.value = true
  const { data, error } = await supabase
    .from('empresas')
    .select('*')
    .is('excluido_em', null)
    .order('nome')
  carregando.value = false
  if (error) return avisos.erro('Não foi possível carregar as empresas.')
  empresas.value = data as Empresa[]
}
onMounted(carregar)

// ---- Formulário ----
const janela = ref(false)
const salvando = ref(false)
const editandoId = ref<number | null>(null)
const form = reactive({ nome: '', valor: '', telefone: '', observacao: '', ativo: true })

function abrirNova() {
  editandoId.value = null
  Object.assign(form, { nome: '', valor: '', telefone: '', observacao: '', ativo: true })
  janela.value = true
}

function abrirEdicao(e: Empresa) {
  editandoId.value = e.id
  Object.assign(form, {
    nome: e.nome,
    valor: String(e.valor_por_pacote).replace('.', ','),
    telefone: e.telefone ?? '',
    observacao: e.observacao ?? '',
    ativo: e.ativo,
  })
  janela.value = true
}

async function salvar(continuar = false) {
  const valor = lerValor(form.valor)
  if (!form.nome.trim()) return avisos.erro('Informe o nome da empresa.')
  if (!Number.isFinite(valor) || valor < 0) return avisos.erro('Informe um valor por pacote válido, ex.: 2,50')

  const dados = {
    nome: form.nome.trim(),
    valor_por_pacote: valor,
    telefone: form.telefone.trim() || null,
    observacao: form.observacao.trim() || null,
    ativo: form.ativo,
  }

  salvando.value = true
  const { error } = editandoId.value
    ? await supabase.from('empresas').update(dados).eq('id', editandoId.value)
    : await supabase.from('empresas').insert(dados)
  salvando.value = false

  if (error) return avisos.erro('Não foi possível salvar a empresa.')
  avisos.sucesso(editandoId.value ? 'Empresa atualizada.' : 'Empresa cadastrada.')
  await carregar()

  if (continuar && !editandoId.value) {
    Object.assign(form, { nome: '', valor: form.valor, telefone: '', observacao: '', ativo: true })
  } else {
    janela.value = false
  }
}

async function excluir() {
  if (!editandoId.value) return
  const ok = await avisos.confirmar({
    titulo: 'Excluir empresa?',
    texto: `"${form.nome}" deixará de aparecer nas listas. O histórico continua guardado.`,
    botao: 'Excluir',
    perigo: true,
  })
  if (!ok) return
  const { error } = await supabase
    .from('empresas')
    .update({ excluido_em: new Date().toISOString(), ativo: false })
    .eq('id', editandoId.value)
  if (error) return avisos.erro('Não foi possível excluir.')
  avisos.sucesso('Empresa excluída.')
  janela.value = false
  await carregar()
}
</script>

<template>
  <div class="space-y-3">
    <button class="botao-primario w-full" @click="abrirNova">Nova empresa</button>

    <label class="flex min-h-11 items-center gap-2 text-sm text-suave">
      <input v-model="mostrarInativas" type="checkbox" class="h-5 w-5 accent-laranja" />
      Mostrar inativas
    </label>

    <p v-if="carregando" class="py-6 text-center text-suave">Carregando…</p>
    <p v-else-if="!visiveis.length" class="rounded-md border border-dashed border-white/10 px-4 py-4 text-sm text-suave">Nenhuma empresa ainda. Cadastre as empresas que mandam pacotes, com o valor que cada uma paga.</p>

    <button
      v-for="e in visiveis"
      :key="e.id"
      class="cartao flex min-h-16 w-full items-center justify-between gap-3 text-left active:bg-painel"
      :class="{ 'opacity-50': !e.ativo }"
      @click="abrirEdicao(e)"
    >
      <div>
        <p class="font-semibold">{{ e.nome }}</p>
        <p class="text-sm text-suave">{{ e.telefone || 'Sem telefone' }}<span v-if="!e.ativo" class="etiqueta ml-1 bg-white/5">inativa</span></p>
      </div>
      <p class="numero text-2xl text-azul">{{ formatarMoeda(e.valor_por_pacote) }}</p>
    </button>

    <JanelaModal v-model="janela" :titulo="editandoId ? 'Editar empresa' : 'Nova empresa'">
      <form class="space-y-3" @submit.prevent="salvar(false)">
        <div>
          <label class="rotulo" for="emp-nome">Nome *</label>
          <input id="emp-nome" v-model="form.nome" class="campo" />
        </div>
        <div>
          <label class="rotulo" for="emp-valor">Valor que a empresa paga por pacote (R$) *</label>
          <input id="emp-valor" v-model="form.valor" class="campo" inputmode="decimal" placeholder="2,50" />
        </div>
        <div>
          <label class="rotulo" for="emp-tel">Telefone</label>
          <input id="emp-tel" v-model="form.telefone" class="campo" type="tel" inputmode="tel" />
        </div>
        <div>
          <label class="rotulo" for="emp-obs">Observação</label>
          <textarea id="emp-obs" v-model="form.observacao" class="campo" rows="2" />
        </div>
        <label v-if="editandoId" class="flex items-center gap-2 text-sm">
          <input v-model="form.ativo" type="checkbox" class="h-5 w-5 accent-laranja" />
          Ativa
        </label>

        <div class="grid gap-2 pt-2">
          <button class="botao-primario" :disabled="salvando">Salvar</button>
          <button v-if="!editandoId" type="button" class="botao-secundario" :disabled="salvando" @click="salvar(true)">
            Salvar e adicionar outra
          </button>
          <button v-if="editandoId" type="button" class="botao-perigo" @click="excluir">Excluir empresa</button>
        </div>
      </form>
    </JanelaModal>
  </div>
</template>
