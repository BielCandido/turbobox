<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import JanelaModal from '@/components/JanelaModal.vue'
import { formatarMoeda, lerValor } from '@/lib/formato'
import { gerenciarEntregador, supabase } from '@/lib/supabase'
import { useAvisosStore } from '@/stores/avisos'
import type { Entregador } from '@/types'

const avisos = useAvisosStore()

const entregadores = ref<Entregador[]>([])
const carregando = ref(true)
const mostrarInativos = ref(false)

const visiveis = computed(() => entregadores.value.filter((e) => mostrarInativos.value || e.ativo))

async function carregar() {
  carregando.value = true
  const { data, error } = await supabase
    .from('entregadores')
    .select('*, perfis(login)')
    .is('excluido_em', null)
    .order('nome')
  carregando.value = false
  if (error) return avisos.erro('Não foi possível carregar os entregadores.')
  entregadores.value = data as Entregador[]
}
onMounted(carregar)

// ---- Formulário ----
const janela = ref(false)
const salvando = ref(false)
const editando = ref<Entregador | null>(null)
const form = reactive({ nome: '', login: '', senha: '', telefone: '', pix: '', valor: '' })

function sugerirLogin(nome: string) {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .split(/\s+/)[0]
    ?.replace(/[^a-z0-9._-]/g, '') ?? ''
}

function abrirNovo() {
  editando.value = null
  Object.assign(form, { nome: '', login: '', senha: '', telefone: '', pix: '', valor: '2,00' })
  janela.value = true
}

function abrirEdicao(e: Entregador) {
  editando.value = e
  Object.assign(form, {
    nome: e.nome,
    login: e.perfis?.login ?? '',
    senha: '',
    telefone: e.telefone ?? '',
    pix: e.pix ?? '',
    valor: String(e.valor_por_pacote).replace('.', ','),
  })
  janela.value = true
}

function aoDigitarNome() {
  if (!editando.value) form.login = sugerirLogin(form.nome)
}

async function salvar() {
  const valor = lerValor(form.valor)
  if (!form.nome.trim()) return avisos.erro('Informe o nome.')
  if (!Number.isFinite(valor) || valor < 0) return avisos.erro('Informe um valor por pacote válido, ex.: 2,00')

  salvando.value = true
  try {
    if (editando.value) {
      const nome = form.nome.trim()
      const { error } = await supabase
        .from('entregadores')
        .update({ nome, telefone: form.telefone.trim() || null, pix: form.pix.trim() || null, valor_por_pacote: valor })
        .eq('id', editando.value.id)
      if (error) throw new Error('Não foi possível salvar o entregador.')
      await supabase.from('perfis').update({ nome }).eq('id', editando.value.usuario_id)
      avisos.sucesso('Entregador atualizado.')
    } else {
      if (form.senha.length < 6) throw new Error('A senha inicial precisa ter pelo menos 6 caracteres.')
      await gerenciarEntregador({
        acao: 'criar',
        nome: form.nome,
        login: form.login,
        senha: form.senha,
        telefone: form.telefone,
        pix: form.pix,
        valor_por_pacote: valor,
      })
      avisos.sucesso(`Entregador cadastrado. Login: ${form.login.trim().toLowerCase()}`)
    }
    janela.value = false
    await carregar()
  } catch (e) {
    avisos.erro((e as Error).message)
  } finally {
    salvando.value = false
  }
}

// ---- Ações de acesso ----
const janelaSenha = ref(false)
const novaSenha = ref('')

async function redefinirSenha() {
  if (!editando.value) return
  if (novaSenha.value.length < 6) return avisos.erro('A senha precisa ter pelo menos 6 caracteres.')
  salvando.value = true
  try {
    await gerenciarEntregador({ acao: 'redefinir_senha', entregador_id: editando.value.id, senha: novaSenha.value })
    avisos.sucesso('Senha redefinida. Passe a nova senha para o entregador.')
    janelaSenha.value = false
    novaSenha.value = ''
  } catch (e) {
    avisos.erro((e as Error).message)
  } finally {
    salvando.value = false
  }
}

async function alternarAtivo() {
  const e = editando.value
  if (!e) return
  const desativar = e.ativo
  const ok = await avisos.confirmar({
    titulo: desativar ? 'Desativar entregador?' : 'Reativar entregador?',
    texto: desativar
      ? `${e.nome} não conseguirá mais entrar no app. O histórico continua guardado.`
      : `${e.nome} poderá entrar no app de novo.`,
    botao: desativar ? 'Desativar' : 'Reativar',
    perigo: desativar,
  })
  if (!ok) return
  try {
    await gerenciarEntregador({ acao: 'definir_ativo', entregador_id: e.id, ativo: !desativar })
    avisos.sucesso(desativar ? 'Entregador desativado.' : 'Entregador reativado.')
    janela.value = false
    await carregar()
  } catch (err) {
    avisos.erro((err as Error).message)
  }
}
</script>

<template>
  <div class="space-y-3">
    <button class="botao-primario w-full" @click="abrirNovo">Novo entregador</button>

    <label class="flex min-h-11 items-center gap-2 text-sm text-suave">
      <input v-model="mostrarInativos" type="checkbox" class="h-5 w-5 accent-laranja" />
      Mostrar inativos
    </label>

    <p v-if="carregando" class="py-6 text-center text-suave">Carregando…</p>
    <p v-else-if="!visiveis.length" class="rounded-md border border-dashed border-white/10 px-4 py-4 text-sm text-suave">Nenhum entregador ainda. Cadastre cada um com login e senha para ele acompanhar os próprios pacotes.</p>

    <button
      v-for="e in visiveis"
      :key="e.id"
      class="cartao flex min-h-16 w-full items-center justify-between gap-3 text-left active:bg-painel"
      :class="{ 'opacity-50': !e.ativo }"
      @click="abrirEdicao(e)"
    >
      <div>
        <p class="font-semibold">{{ e.nome }}</p>
        <p class="text-sm text-suave">
          login: {{ e.perfis?.login ?? '—' }}<span v-if="!e.ativo" class="etiqueta ml-1 bg-white/5">inativo</span>
        </p>
      </div>
      <p class="numero text-2xl text-verde">{{ formatarMoeda(e.valor_por_pacote) }}</p>
    </button>

    <JanelaModal v-model="janela" :titulo="editando ? 'Editar entregador' : 'Novo entregador'">
      <form class="space-y-3" @submit.prevent="salvar">
        <div>
          <label class="rotulo" for="ent-nome">Nome *</label>
          <input id="ent-nome" v-model="form.nome" class="campo" @input="aoDigitarNome" />
        </div>
        <div>
          <label class="rotulo" for="ent-login">Login *</label>
          <input
            id="ent-login"
            v-model="form.login"
            class="campo disabled:opacity-60"
            autocapitalize="none"
            autocorrect="off"
            spellcheck="false"
            :disabled="!!editando"
          />
          <p v-if="!editando" class="mt-1 text-xs text-suave">É o que o entregador digita para entrar. Sem espaços nem acentos.</p>
        </div>
        <div v-if="!editando">
          <label class="rotulo" for="ent-senha">Senha inicial *</label>
          <input id="ent-senha" v-model="form.senha" class="campo" type="text" autocomplete="off" />
          <p class="mt-1 text-xs text-suave">Mínimo 6 caracteres. O entregador pode trocar depois no Perfil.</p>
        </div>
        <div>
          <label class="rotulo" for="ent-valor">Valor que o entregador recebe por pacote (R$) *</label>
          <input id="ent-valor" v-model="form.valor" class="campo" inputmode="decimal" placeholder="2,00" />
        </div>
        <div>
          <label class="rotulo" for="ent-tel">Telefone</label>
          <input id="ent-tel" v-model="form.telefone" class="campo" type="tel" inputmode="tel" />
        </div>
        <div>
          <label class="rotulo" for="ent-pix">Chave PIX</label>
          <input id="ent-pix" v-model="form.pix" class="campo" autocapitalize="none" />
        </div>

        <div class="grid gap-2 pt-2">
          <button class="botao-primario" :disabled="salvando">{{ salvando ? 'Salvando…' : 'Salvar' }}</button>
          <template v-if="editando">
            <button type="button" class="botao-secundario" @click="janelaSenha = true">Redefinir senha</button>
            <button type="button" :class="editando.ativo ? 'botao-perigo' : 'botao-secundario'" @click="alternarAtivo">
              {{ editando.ativo ? 'Desativar acesso' : 'Reativar acesso' }}
            </button>
          </template>
        </div>
      </form>
    </JanelaModal>

    <JanelaModal v-model="janelaSenha" titulo="Redefinir senha">
      <form class="space-y-3" @submit.prevent="redefinirSenha">
        <p class="text-sm text-suave">Nova senha para {{ editando?.nome }}:</p>
        <input v-model="novaSenha" class="campo" type="text" autocomplete="off" />
        <button class="botao-primario w-full" :disabled="salvando">Redefinir</button>
      </form>
    </JanelaModal>
  </div>
</template>
