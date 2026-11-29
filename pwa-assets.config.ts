import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Gera os ícones do app a partir de public/logo.svg: npm run icones
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: '#0A0C14' } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: '#0A0C14' } },
  },
  images: ['public/logo.svg'],
})
