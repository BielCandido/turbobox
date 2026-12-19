<script setup lang="ts">
// Lista de planilhas para baixar. Serve como cópia de segurança manual
// e para abrir os dados no Excel ou Google Planilhas.
import { ref } from 'vue'
import Icone from '@/components/Icone.vue'
import { EXPORTACOES, baixarCsv, type Exportacao } from '@/lib/planilha'
import { useAvisosStore } from '@/stores/avisos'

const avisos = useAvisosStore()
const gerando = ref<Exportacao | null>(null)
const itens = Object.entries(EXPORTACOES) as [Exportacao, (typeof EXPORTACOES)[Exportacao]][]

async function baixar(chave: Exportacao) {
  if (gerando.value) return
  gerando.value = chave
  try {
    baixarCsv(`turbobox-${chave}`, await EXPORTACOES[chave].gerar())
  } catch (e) {
    avisos.erro((e as Error).message)
  } finally {
    gerando.value = null
  }
}
</script>

<template>
  <section>
    <h2 class="rotulo mb-2">Planilhas</h2>
    <ul class="divide-y divide-white/[0.06] overflow-hidden rounded-md border border-white/[0.06] bg-cartao">
      <li v-for="[chave, e] in itens" :key="chave">
        <button
          class="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left active:bg-painel disabled:opacity-60"
          :disabled="!!gerando"
          @click="baixar(chave)"
        >
          <Icone nome="planilha" :tamanho="22" class="text-verde" />
          <div class="min-w-0 flex-1">
            <p class="font-semibold">{{ e.titulo }}</p>
            <p class="text-sm text-suave">{{ e.detalhe }}</p>
          </div>
          <span class="shrink-0 text-sm font-medium" :class="gerando === chave ? 'text-suave' : 'text-laranja'">
            {{ gerando === chave ? 'Gerando…' : 'Baixar' }}
          </span>
        </button>
      </li>
    </ul>
    <p class="mt-2 text-sm text-suave">Abrem no Excel e no Google Planilhas. Baixe de vez em quando como cópia de segurança.</p>
  </section>
</template>
