import { onBeforeUnmount, onMounted } from 'vue'
import { supabase } from '@/lib/supabase'

/**
 * Chama `carregar` ao abrir a tela e de novo sempre que alguém registrar
 * uma operação (em qualquer aparelho). Junta várias mudanças seguidas numa
 * só recarga. O banco só avisa sobre o que a pessoa tem permissão de ver.
 */
export function useTempoReal(carregar: () => unknown, tabelas: string[] = ['lotes']) {
  let espera: ReturnType<typeof setTimeout> | undefined
  const canal = supabase.channel(`tela-${Math.random().toString(36).slice(2)}`)

  for (const tabela of tabelas) {
    canal.on('postgres_changes', { event: '*', schema: 'public', table: tabela }, () => {
      clearTimeout(espera)
      espera = setTimeout(carregar, 400)
    })
  }

  onMounted(() => {
    carregar()
    canal.subscribe()
  })
  onBeforeUnmount(() => {
    clearTimeout(espera)
    supabase.removeChannel(canal)
  })
}
