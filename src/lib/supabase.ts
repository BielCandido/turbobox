import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** false quando o arquivo .env.local ainda não foi preenchido */
export const supabaseConfigurado = Boolean(url && chave)

export const supabase = createClient(url ?? 'http://localhost', chave ?? 'chave-ausente', {
  auth: { persistSession: true, autoRefreshToken: true },
})

/**
 * O Supabase Auth trabalha com e-mail. Para o entregador digitar só um login
 * simples ("joao"), o app completa com um domínio fixo. Nenhum e-mail é enviado.
 * Precisa ser o mesmo valor de DOMINIO_LOGIN na Edge Function.
 */
export const DOMINIO_LOGIN = 'turbobox.app'

export function loginParaEmail(login: string) {
  const l = login.trim().toLowerCase()
  return l.includes('@') ? l : `${l}@${DOMINIO_LOGIN}`
}

/** Chama a Edge Function de entregadores e devolve a mensagem de erro em português. */
export async function gerenciarEntregador<T = unknown>(corpo: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('gerenciar-entregador', { body: corpo })
  if (error) {
    let mensagem = 'Não foi possível concluir. Verifique a conexão.'
    try {
      const ctx = (error as { context?: Response }).context
      const json = ctx ? await ctx.json() : null
      if (json?.erro) mensagem = json.erro
    } catch {
      /* mantém a mensagem padrão */
    }
    throw new Error(mensagem)
  }
  return data as T
}
