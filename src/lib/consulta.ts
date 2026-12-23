// Consultas de pacote para o administrador: onde está, por onde passou, o que está parado.
import { hoje, type SituacaoPacote, type TipoOperacao } from '@/lib/pacotes'
import { supabase } from '@/lib/supabase'

type Nome = { nome: string } | null

export interface PacoteAchado {
  id: number
  codigo: string
  situacao: SituacaoPacote
  data_entrada: string
  data_devolucao: string | null
  empresas: Nome
  entregadores: Nome
  saidas: { id: number; data: string; retornado_em: string | null; entregadores: Nome }[]
}

export interface PacoteEmEstoque {
  id: number
  codigo: string
  data_entrada: string
  empresas: Nome
}

function falha(e: { message?: string }, padrao: string) {
  return new Error(/fetch|network|Failed/i.test(e.message ?? '') ? 'Sem conexão. Verifique a internet e tente de novo.' : padrao)
}

export const LIMITE_BUSCA = 10

/** Procura pelo código inteiro ou por um pedaço dele. Os mais recentes vêm primeiro. */
export async function buscarPacotes(termo: string) {
  // % _ e \ são curingas da busca no banco (e * na API): aqui valem como texto comum.
  const literal = termo.replace(/[\\%_]/g, '\\$&').replace(/\*/g, '_')
  const { data, error } = await supabase
    .from('pacotes')
    .select('id, codigo, situacao, data_entrada, data_devolucao, empresas(nome), entregadores(nome), saidas(id, data, retornado_em, entregadores(nome))')
    .ilike('codigo', `%${literal}%`)
    .order('id', { ascending: false })
    .limit(LIMITE_BUSCA + 1)
  if (error) throw falha(error, 'Não foi possível procurar o pacote.')
  const achados = (data ?? []) as unknown as PacoteAchado[]
  for (const p of achados) p.saidas.sort((a, b) => a.id - b.id)
  return achados
}

/** Pacotes no estoque, dos mais antigos para os mais novos. */
export async function listarEstoque(empresaId: number | null, de: number, quantos: number) {
  let consulta = supabase
    .from('pacotes')
    .select('id, codigo, data_entrada, empresas(nome)', { count: 'exact' })
    .eq('situacao', 'estoque')
  if (empresaId) consulta = consulta.eq('empresa_id', empresaId)
  const { data, error, count } = await consulta.order('data_entrada').order('id').range(de, de + quantos - 1)
  if (error) throw falha(error, 'Não foi possível carregar os pacotes do estoque.')
  return { pacotes: (data ?? []) as unknown as PacoteEmEstoque[], total: count ?? 0 }
}

/** Códigos que fazem parte de um lançamento. */
export async function codigosDoLote(tipo: TipoOperacao, id: number) {
  const [tabela, coluna] = {
    entrada: ['pacotes', 'entrada_lote_id'],
    saida: ['saidas', 'lote_id'],
    retorno: ['saidas', 'retorno_lote_id'],
    devolucao: ['pacotes', 'devolucao_lote_id'],
  }[tipo] as [string, string]
  const { data, error } = await supabase.from(tabela).select('codigo').eq(coluna, id).order('codigo')
  if (error) throw falha(error, 'Não foi possível carregar os códigos.')
  return ((data ?? []) as { codigo: string }[]).map((l) => l.codigo)
}

/** Dias inteiros desde uma data AAAA-MM-DD até hoje */
export function diasDesde(data: string) {
  return Math.round((Date.parse(hoje()) - Date.parse(data.slice(0, 10))) / 864e5)
}
