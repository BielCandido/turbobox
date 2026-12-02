<script setup lang="ts">
// Lê códigos de barras de duas formas:
//  - Leitor Bluetooth/USB: ele "digita" o número no campo e aperta Enter sozinho.
//  - Câmera do celular: usa a biblioteca ZXing (exige HTTPS ou localhost).
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type { IScannerControls } from '@zxing/browser'
import Icone from '@/components/Icone.vue'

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
        class="campo min-h-14 font-mono text-lg tracking-wide"
        :disabled="desativado"
        placeholder="Bipe ou digite o código"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="done"
        aria-label="Código do pacote"
      />
      <button
        type="button"
        class="botao shrink-0 border px-3"
        :class="cameraAberta ? 'border-laranja bg-laranja/15 text-laranja' : 'border-white/10 bg-painel'"
        :disabled="desativado"
        :aria-label="cameraAberta ? 'Fechar câmera' : 'Ler com a câmera'"
        @click="cameraAberta ? fecharCamera() : abrirCamera()"
      >
        <Icone nome="camera" :tamanho="22" />
      </button>
    </form>

    <p v-if="erroCamera" class="rounded-md border-l-4 border-vermelho bg-vermelho/10 px-3 py-2 text-sm">{{ erroCamera }}</p>

    <div v-if="cameraAberta" class="relative overflow-hidden rounded-md bg-black">
      <video ref="video" class="aspect-[4/3] w-full object-cover" muted playsinline />
      <!-- Mira: área da etiqueta e linha de leitura -->
      <div class="pointer-events-none absolute inset-6 border-2 border-white/20" />
      <div class="pointer-events-none absolute inset-x-6 top-1/2 h-0.5 -translate-y-1/2 bg-laranja" />
      <p class="absolute inset-x-0 bottom-2 text-center text-sm text-white/80">Aponte para o código de barras</p>
    </div>
  </div>
</template>
