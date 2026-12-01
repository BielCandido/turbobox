<script setup lang="ts">
// Lê códigos de barras de duas formas:
//  - Leitor Bluetooth/USB: ele "digita" o número no campo e aperta Enter sozinho.
//  - Câmera do celular: usa a biblioteca ZXing (exige HTTPS ou localhost).
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type { IScannerControls } from '@zxing/browser'

const props = defineProps<{ desativado?: boolean }>()
const emit = defineEmits<{ lido: [codigo: string] }>()

const texto = ref('')
const campo = ref<HTMLInputElement | null>(null)

function enviar() {
  const codigo = texto.value.trim()
  texto.value = ''
  if (codigo) emit('lido', codigo)
}

function focar() {
  if (!props.desativado) campo.value?.focus()
}
onMounted(focar)
defineExpose({ focar })

// ---- Câmera ----
const cameraAberta = ref(false)
const erroCamera = ref('')
const video = ref<HTMLVideoElement | null>(null)
let controles: IScannerControls | null = null
let ultimo = { codigo: '', quando: 0 }

async function abrirCamera() {
  erroCamera.value = ''
  if (!navigator.mediaDevices?.getUserMedia) {
    erroCamera.value = 'A câmera só funciona no app publicado (endereço com https).'
    return
  }
  cameraAberta.value = true
  await nextTick()
  try {
    const { BrowserMultiFormatReader } = await import('@zxing/browser')
    const leitor = new BrowserMultiFormatReader(undefined, { delayBetweenScanAttempts: 80 })
    controles = await leitor.decodeFromConstraints(
      { video: { facingMode: 'environment', width: { ideal: 1280 } } },
      video.value!,
      (resultado) => {
        if (!resultado) return
        const codigo = resultado.getText().trim()
        const agora = Date.now()
        // A câmera lê o mesmo código várias vezes por segundo; ignora repetições próximas.
        if (codigo === ultimo.codigo && agora - ultimo.quando < 2500) return
        ultimo = { codigo, quando: agora }
        emit('lido', codigo)
      },
    )
  } catch (e) {
    const nome = (e as Error).name
    erroCamera.value =
      nome === 'NotAllowedError'
        ? 'Permita o uso da câmera nas configurações do navegador.'
        : 'Não foi possível abrir a câmera.'
    fecharCamera()
  }
}

function fecharCamera() {
  controles?.stop()
  controles = null
  cameraAberta.value = false
  focar()
}

onBeforeUnmount(() => controles?.stop())
</script>

<template>
  <div class="space-y-2">
    <form class="flex gap-2" @submit.prevent="enviar">
      <input
        ref="campo"
        v-model="texto"
        class="campo font-mono"
        :disabled="desativado"
        placeholder="Bipe ou digite o código"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="done"
        aria-label="Código do pacote"
      />
      <button type="submit" class="botao-secundario shrink-0" :disabled="desativado || !texto.trim()" aria-label="Adicionar">+</button>
      <button
        type="button"
        class="botao-secundario shrink-0"
        :disabled="desativado"
        aria-label="Ler com a câmera"
        @click="cameraAberta ? fecharCamera() : abrirCamera()"
      >
        <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10" />
        </svg>
      </button>
    </form>

    <p v-if="erroCamera" class="text-sm text-vermelho">{{ erroCamera }}</p>

    <div v-if="cameraAberta" class="relative overflow-hidden rounded-2xl bg-black">
      <video ref="video" class="aspect-[4/3] w-full object-cover" muted playsinline />
      <div class="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-laranja/80" />
      <button type="button" class="botao-secundario absolute right-2 top-2 px-3 py-2 text-sm" @click="fecharCamera">Fechar câmera</button>
    </div>
  </div>
</template>
