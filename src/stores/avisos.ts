import { defineStore } from 'pinia'
import { ref } from 'vue'

// Mensagens e confirmações dentro do app (a especificação pede: sem alert/confirm do navegador).

export type TipoAviso = 'sucesso' | 'erro' | 'info'

interface Aviso {
  id: number
  tipo: TipoAviso
  texto: string
}

interface Confirmacao {
  titulo: string
  texto: string
  botao: string
  perigo: boolean
  responder: (ok: boolean) => void
}

export const useAvisosStore = defineStore('avisos', () => {
  const avisos = ref<Aviso[]>([])
  const confirmacao = ref<Confirmacao | null>(null)
  let proximoId = 1

  function avisar(texto: string, tipo: TipoAviso = 'info', duracaoMs = 3500) {
    const id = proximoId++
    avisos.value.push({ id, tipo, texto })
    setTimeout(() => fechar(id), duracaoMs)
  }

  function fechar(id: number) {
    avisos.value = avisos.value.filter((a) => a.id !== id)
  }

  const sucesso = (texto: string) => avisar(texto, 'sucesso')
  const erro = (texto: string) => avisar(texto, 'erro', 5000)

  function confirmar(opcoes: { titulo: string; texto: string; botao?: string; perigo?: boolean }) {
    return new Promise<boolean>((resolve) => {
      confirmacao.value = {
        titulo: opcoes.titulo,
        texto: opcoes.texto,
        botao: opcoes.botao ?? 'Confirmar',
        perigo: opcoes.perigo ?? false,
        responder: (ok) => {
          confirmacao.value = null
          resolve(ok)
        },
      }
    })
  }

  return { avisos, confirmacao, avisar, fechar, sucesso, erro, confirmar }
})
