<script setup lang="ts">
// Ícones de traço do app (24x24, currentColor). Use estes no lugar de emoji.
// Para um ícone novo, acrescente o caminho SVG em ICONES.
const ICONES = {
  cadeado: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5zM12 15v2',
  caixa: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5',
  camera: 'M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10',
  entrada: 'M12 4v12M6 10l6 6 6-6M4 20h16',
  saida: 'M12 20V8M6 14l6-6 6 6M4 4h16',
  retorno: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  devolucao: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  voltar: 'M15 18l-6-6 6-6',
  avancar: 'M9 18l6-6-6-6',
  fechar: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12l5 5 9-10',
  alerta: 'M12 9v4M12 17h.01M10.3 3.9L2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  whatsapp: 'M3 21l1.6-4.8A8.5 8.5 0 1 1 8 19.5zM9 9.5c.5 2 2.5 4 4.5 4.5l1.2-1.2 2 1-.4 1.6c-3.5.3-7.6-3.8-7.3-7.3l1.6-.4 1 2z',
  copiar: 'M9 9h11v11H9zM5 15H4V4h11v1',
  sair: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  busca: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5',
  lanterna: 'M7 3h10v4l-2 3v11H9V10L7 7zM7 7h10M12 13v2',
  planilha: 'M4 4h16v16H4zM4 10h16M4 15h16M10 4v16',
} as const

defineProps<{ nome: keyof typeof ICONES; tamanho?: number }>()
</script>

<template>
  <svg
    :width="tamanho ?? 20"
    :height="tamanho ?? 20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="shrink-0"
  >
    <path :d="ICONES[nome]" />
  </svg>
</template>
