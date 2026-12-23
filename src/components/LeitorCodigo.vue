<script setup lang="ts">
// Lê códigos de barras de duas formas:
//  - Leitor Bluetooth/USB: ele "digita" o número no campo e aperta Enter sozinho.
//  - Câmera do celular (exige HTTPS ou localhost). A leitura em si está em lib/leitorCamera.
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import Icone from '@/components/Icone.vue'
import { prepararSom } from '@/lib/pacotes'

/** O que aconteceu com o último código, mostrado em cima da imagem da câmera */
export interface UltimaLeitura {
  codigo: string
  estado: 'conferindo' | 'ok' | 'problema'
  texto: string
}

const props = defineProps<{ desativado?: boolean; ultima?: UltimaLeitura | null; total?: number }>()
const emit = defineEmits<{ lido: [codigo: string] }>()

const texto = ref('')
const campo = ref<HTMLInputElement | null>(null)

function enviar() {
  const codigo = texto.value.trim()
  texto.value = ''
  if (codigo) emit('lido', codigo)
}

// No celular, focar o campo abre o teclado e cobre a tela. Lá o foco só vai para o campo
// quando um leitor Bluetooth começa a digitar (veja aoTeclar).
const telaDeToque = window.matchMedia('(pointer: coarse)').matches
function focar() {
  if (!props.desativado && !telaDeToque) campo.value?.focus()
}

function aoTeclar(e: KeyboardEvent) {
  if (props.desativado || e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return
  const alvo = document.activeElement
  if (alvo instanceof HTMLInputElement || alvo instanceof HTMLTextAreaElement) return
  if (alvo instanceof HTMLSelectElement && !telaDeToque) return
  if (e.key === ' ') return
  campo.value?.focus()
}

onMounted(() => {
  focar()
  window.addEventListener('keydown', aoTeclar)
  document.addEventListener('visibilitychange', aoMudarVisibilidade)
})

// ---- Câmera ----
const cameraAberta = ref(false)
const cameraPronta = ref(false)
const erroCamera = ref('')
const temLanterna = ref(false)
const lanterna = ref(false)
const video = ref<HTMLVideoElement | null>(null)
const quadro = ref<HTMLElement | null>(null)
let fluxo: MediaStream | null = null
// Muda a cada abertura ou parada. Quem estava esperando percebe que ficou para trás.
let sessao = 0

async function abrirCamera() {
  erroCamera.value = ''
  if (!navigator.mediaDevices?.getUserMedia) {
    erroCamera.value = 'A câmera só funciona no app publicado (endereço com https).'
    return
  }
  prepararSom()
  campo.value?.blur()
  cameraAberta.value = true
  await nextTick()
  quadro.value?.scrollIntoView({ block: 'nearest' })
  await iniciar()
}

async function iniciar() {
  const minha = ++sessao
  try {
    const [leitor, novo] = await Promise.all([
      import('@/lib/leitorCamera').then(async (m) => {
        await m.prepararMotor()
        return m
      }),
      navigator.mediaDevices
        .getUserMedia({
          audio: false,
          video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
        })
        .then((f) => {
          // Fechou a câmera enquanto ela abria: desliga, senão ela fica acesa.
          if (minha !== sessao) f.getTracks().forEach((t) => t.stop())
          else fluxo = f
          return f
        }),
    ])
    if (minha !== sessao || !video.value) return
    video.value.srcObject = novo
    await video.value.play()
    if (minha !== sessao) return

    const trilha = novo.getVideoTracks()[0]
    const recursos = (trilha?.getCapabilities?.() ?? {}) as { torch?: boolean; focusMode?: string[] }
    temLanterna.value = !!recursos.torch
    if (recursos.focusMode?.includes('continuous')) {
      trilha!.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {})
    }
    cameraPronta.value = true

    const tela = document.createElement('canvas')
    const confirmar = leitor.criarConfirmador()
    while (minha === sessao && video.value) {
      const imagem = props.desativado ? null : leitor.recortarMira(video.value, tela)
      const leitura = imagem && (await leitor.lerImagem(imagem))
      if (minha !== sessao) return
      const codigo = confirmar(leitura, performance.now())
      if (codigo && !props.desativado) emit('lido', codigo)
      await new Promise((r) => setTimeout(r, 60))
    }
  } catch (e) {
    if (minha !== sessao) return
    const nome = (e as Error).name
    erroCamera.value =
      nome === 'NotAllowedError'
        ? 'Permita o uso da câmera nas configurações do navegador.'
        : nome === 'NotFoundError'
          ? 'Este aparelho não tem câmera. Use o leitor ou digite o código.'
          : 'Não foi possível abrir a câmera. Feche outros apps que usam a câmera e tente de novo.'
    fecharCamera()
  }
}

function parar() {
  sessao++
  fluxo?.getTracks().forEach((t) => t.stop())
  fluxo = null
  cameraPronta.value = false
  temLanterna.value = false
  lanterna.value = false
}

function fecharCamera() {
  if (!cameraAberta.value) return
  parar()
  cameraAberta.value = false
  focar()
}

async function alternarLanterna() {
  const ligar = !lanterna.value
  try {
    await fluxo?.getVideoTracks()[0]?.applyConstraints({ advanced: [{ torch: ligar } as MediaTrackConstraintSet] })
    lanterna.value = ligar
  } catch {
    temLanterna.value = false
  }
}

// Ao trocar de app ou bloquear a tela, desliga a câmera; na volta, liga de novo.
function aoMudarVisibilidade() {
  if (!cameraAberta.value) return
  if (document.hidden) parar()
  else iniciar()
}

defineExpose({ focar, fecharCamera })

onBeforeUnmount(() => {
  parar()
  window.removeEventListener('keydown', aoTeclar)
  document.removeEventListener('visibilitychange', aoMudarVisibilidade)
})

const COR_BORDA = { conferindo: 'border-white/60', ok: 'border-verde', problema: 'border-vermelho' }
const COR_TEXTO = { conferindo: 'text-suave', ok: 'text-verde', problema: 'text-vermelho' }
</script>

<template>
  <div class="space-y-2">
    <form @submit.prevent="enviar">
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
    </form>

    <button v-if="!cameraAberta" type="button" class="botao-secundario w-full" :disabled="desativado" @click="abrirCamera">
      <Icone nome="camera" :tamanho="22" /> Ler com a câmera
    </button>

    <p v-if="erroCamera" class="rounded-md border-l-4 border-vermelho bg-vermelho/10 px-3 py-2 text-sm">{{ erroCamera }}</p>

    <div v-if="cameraAberta" ref="quadro" class="overflow-hidden rounded-md border border-white/[0.06] bg-cartao">
      <div class="relative bg-black">
        <video ref="video" class="aspect-[4/3] w-full object-cover" muted playsinline />
        <!-- Mira: só o que está dentro dela é lido (mesmas medidas de MIRA em lib/leitorCamera) -->
        <div
          class="pointer-events-none absolute inset-x-[5%] inset-y-[18%] rounded border-2 transition-colors"
          :class="ultima ? COR_BORDA[ultima.estado] : 'border-white/60'"
        />
        <p v-if="!cameraPronta" class="absolute inset-0 flex items-center justify-center text-sm">Abrindo a câmera…</p>
      </div>
      <div class="flex items-center gap-3 py-2 pl-3 pr-2">
        <p v-if="total !== undefined" class="numero text-5xl" :aria-label="`${total} bipados`">{{ total }}</p>
        <div class="min-w-0 flex-1" aria-live="polite">
          <template v-if="ultima">
            <p class="truncate font-mono tracking-wide">{{ ultima.codigo }}</p>
            <p class="text-sm" :class="COR_TEXTO[ultima.estado]">{{ ultima.texto }}</p>
          </template>
          <p v-else class="text-sm text-suave">Ponha um código de cada vez dentro da mira.</p>
        </div>
        <button
          v-if="temLanterna"
          type="button"
          class="botao shrink-0 border px-3"
          :class="lanterna ? 'border-laranja bg-laranja/15 text-laranja' : 'border-white/10 bg-painel'"
          :aria-label="lanterna ? 'Apagar a lanterna' : 'Acender a lanterna'"
          :aria-pressed="lanterna"
          @click="alternarLanterna"
        >
          <Icone nome="lanterna" :tamanho="22" />
        </button>
        <button type="button" class="botao-secundario shrink-0 !px-3" aria-label="Fechar câmera" @click="fecharCamera">
          <Icone nome="fechar" :tamanho="22" />
        </button>
      </div>
    </div>
  </div>
</template>
