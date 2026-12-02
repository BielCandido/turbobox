<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { formatarMoeda } from '@/lib/formato'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/stores/auth'
import { useAvisosStore } from '@/stores/avisos'
import type { Entregador } from '@/types'

const auth = useAuthStore()
const avisos = useAvisosStore()

const cadastro = ref<Entregador | null>(null)
const telefone = ref('')
const pix = ref('')
const salvandoDados = ref(false)

const novaSenha = ref('')
const confirmarSenha = ref('')
const salvandoSenha = ref(false)

onMounted(async () => {
  const { data, error } = await supabase
    .from('entregadores')
    .select('*')
    .eq('usuario_id', auth.perfil!.id)
    .maybeSingle()
  if (error) return avisos.erro('Não foi possível carregar seus dados.')
  cadastro.value = data as Entregador | null
  telefone.value = data?.telefone ?? ''
  pix.value = data?.pix ?? ''
})

async function salvarDados() {
  salvandoDados.value = true
  const { error } = await supabase.rpc('atualizar_meus_dados', { p_telefone: telefone.value, p_pix: pix.value })
  salvandoDados.value = false
  if (error) return avisos.erro('Não foi possível salvar. Tente de novo.')
  avisos.sucesso('Dados atualizados.')
}

async function trocarSenha() {
  if (novaSenha.value.length < 6) return avisos.erro('A senha precisa ter pelo menos 6 caracteres.')
  if (novaSenha.value !== confirmarSenha.value) return avisos.erro('As senhas não conferem.')
  salvandoSenha.value = true
  const { error } = await supabase.auth.updateUser({ password: novaSenha.value })
  salvandoSenha.value = false
  if (error) return avisos.erro('Não foi possível trocar a senha.')
  novaSenha.value = ''
  confirmarSenha.value = ''
  avisos.sucesso('Senha alterada.')
}
</script>

<template>
  <div class="space-y-4">
    <dl class="grid grid-cols-2 divide-x divide-white/[0.06] rounded-md border border-white/[0.06] bg-cartao py-4">
      <div class="px-4">
        <dt class="rotulo">Login</dt>
        <dd class="font-mono text-lg">{{ auth.perfil?.login }}</dd>
      </div>
      <div v-if="cadastro" class="px-4">
        <dt class="rotulo">Por pacote</dt>
        <dd class="numero text-3xl text-verde">{{ formatarMoeda(cadastro.valor_por_pacote) }}</dd>
      </div>
    </dl>

    <form class="cartao space-y-3" @submit.prevent="salvarDados">
      <h2 class="font-display text-xl font-bold uppercase tracking-wide">Meus dados</h2>
      <div>
        <label class="rotulo" for="tel">Telefone</label>
        <input id="tel" v-model="telefone" class="campo" type="tel" inputmode="tel" placeholder="(00) 00000-0000" />
      </div>
      <div>
        <label class="rotulo" for="pix">Chave PIX</label>
        <input id="pix" v-model="pix" class="campo" autocapitalize="none" />
      </div>
      <button class="botao-primario w-full" :disabled="salvandoDados">Salvar meus dados</button>
    </form>

    <form class="cartao space-y-3" @submit.prevent="trocarSenha">
      <h2 class="font-display text-xl font-bold uppercase tracking-wide">Trocar senha</h2>
      <div>
        <label class="rotulo" for="s1">Nova senha</label>
        <input id="s1" v-model="novaSenha" class="campo" type="password" autocomplete="new-password" />
      </div>
      <div>
        <label class="rotulo" for="s2">Repita a nova senha</label>
        <input id="s2" v-model="confirmarSenha" class="campo" type="password" autocomplete="new-password" />
      </div>
      <button class="botao-secundario w-full" :disabled="salvandoSenha">Trocar senha</button>
    </form>
  </div>
</template>
