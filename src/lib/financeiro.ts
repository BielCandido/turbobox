import { formatarMoeda } from '@/lib/formato'
import { diaMes, hoje } from '@/lib/pacotes'
import { supabase } from '@/lib/supabase'

export type TipoRef = 'empresa' | 'entregador'

export interface LinhaResumo {
  tipo: TipoRef
  referencia_id: number
  nome: string
  entregues: number
  total: number
  baixado: number
  pendente: number
  fechada: boolean
}

export interface LinhaRelatorio {
  data: string
  saiu: number
  retornou: number
  entregues: number
  valor: number
}

export interface Baixa {
  id: number
  valor: number
  data: string
  observacao: string | null
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

// ---- Quinzenas ----

/** Início da quinzena (AAAA-MM-01 ou AAAA-MM-16) de uma data AAAA-MM-DD */
export function inicioQuinzena(data: string) {
  const [a, m, d] = data.split('-')
  return `${a}-${m}-${Number(d) <= 15 ? '01' : '16'}`
}

export function fimQuinzena(inicio: string) {
  const [a, m, d] = inicio.split('-').map(Number)
  if (d === 1) return `${inicio.slice(0, 8)}15`
  const ultimo = new Date(a!, m!, 0).getDate()
  return `${inicio.slice(0, 8)}${ultimo}`
}

export function quinzenaAnterior(inicio: string) {
  const [a, m, d] = inicio.split('-').map(Number)
  if (d === 16) return `${inicio.slice(0, 8)}01`
  return m === 1 ? `${a! - 1}-12-16` : `${a}-${String(m! - 1).padStart(2, '0')}-16`
}

export function nomeQuinzena(inicio: string) {
  const [a, m, d] = inicio.split('-').map(Number)
  return `${d === 1 ? '1ª' : '2ª'} quinzena de ${MESES[m! - 1]}/${a}`
}

export function periodoQuinzena(inicio: string) {
  return `${diaMes(inicio)} a ${diaMes(fimQuinzena(inicio))}`
}

export const quinzenaAtual = () => inicioQuinzena(hoje())

// ---- Banco ----

function erro(e: { message?: string } | null, padrao: string) {
  const m = e?.message ?? ''
  return new Error(/fetch|network|Failed/i.test(m) ? 'Sem conexão. Verifique a internet e tente de novo.' : m || padrao)
}

const num = <T extends object>(linha: T, campos: (keyof T)[]) => {
  for (const c of campos) (linha as Record<keyof T, unknown>)[c] = Number(linha[c])
  return linha
}

export async function resumoQuinzena(inicio: string) {
  const { data, error } = await supabase.rpc('resumo_quinzena', { p_periodo_inicio: inicio })
  if (error) throw erro(error, 'Não foi possível carregar o financeiro.')
  return ((data ?? []) as LinhaResumo[]).map((l) => num(l, ['entregues', 'total', 'baixado', 'pendente']))
}

export interface QuinzenaAberta {
  inicio: string
  receber: number
  pagar: number
}

export const QUINZENAS_CONFERIDAS = 6

/** Quinzenas já encerradas (as últimas 6) que ainda têm valor a receber ou a pagar */
export async function quinzenasEmAberto(): Promise<QuinzenaAberta[]> {
  const inicios: string[] = []
  for (let q = quinzenaAtual(); inicios.length < QUINZENAS_CONFERIDAS; ) inicios.push((q = quinzenaAnterior(q)))
  const resumos = await Promise.all(inicios.map(resumoQuinzena))
  const falta = (ls: LinhaResumo[], tipo: TipoRef) =>
    ls.reduce((t, l) => t + (l.tipo === tipo && l.pendente > 0.004 ? l.pendente : 0), 0)
  return inicios
    .map((inicio, i) => ({ inicio, receber: falta(resumos[i]!, 'empresa'), pagar: falta(resumos[i]!, 'entregador') }))
    .filter((q) => q.receber > 0 || q.pagar > 0)
}

export async function relatorioQuinzena(tipo: TipoRef, id: number, inicio: string) {
  const { data, error } = await supabase.rpc('relatorio_quinzena', { p_tipo: tipo, p_referencia_id: id, p_periodo_inicio: inicio })
  if (error) throw erro(error, 'Não foi possível carregar o relatório.')
  return ((data ?? []) as LinhaRelatorio[]).map((l) => num(l, ['saiu', 'retornou', 'entregues', 'valor']))
}

const tipoBaixa = (tipo: TipoRef) => (tipo === 'empresa' ? 'receber' : 'pagar')

export async function listarBaixas(tipo: TipoRef, id: number, inicio: string) {
  const { data, error } = await supabase
    .from('baixas')
    .select('id, valor, data, observacao')
    .eq('tipo', tipoBaixa(tipo))
    .eq('referencia_id', id)
    .eq('periodo_inicio', inicio)
    .is('excluido_em', null)
    .order('criado_em')
  if (error) throw erro(error, 'Não foi possível carregar os pagamentos.')
  return ((data ?? []) as Baixa[]).map((b) => num(b, ['valor']))
}

export async function registrarBaixa(tipo: TipoRef, id: number, inicio: string, valor: number, data: string) {
  const { error } = await supabase
    .from('baixas')
    .insert({ tipo: tipoBaixa(tipo), referencia_id: id, periodo_inicio: inicio, valor, data })
  if (error) throw erro(error, 'Não foi possível registrar.')
}

export async function desfazerBaixa(id: number) {
  const { error } = await supabase.from('baixas').update({ excluido_em: new Date().toISOString() }).eq('id', id)
  if (error) throw erro(error, 'Não foi possível desfazer.')
}

export async function fecharQuinzena(tipo: TipoRef, id: number, inicio: string, fechar: boolean) {
  const { error } = await supabase.rpc('fechar_quinzena', { p_tipo: tipo, p_referencia_id: id, p_periodo_inicio: inicio, p_fechar: fechar })
  if (error) throw erro(error, 'Não foi possível alterar a quinzena.')
}

export async function fecharDia(data: string, fechar: boolean) {
  const { error } = await supabase.rpc('fechar_dia', { p_data: data, p_fechar: fechar })
  if (error) throw erro(error, 'Não foi possível alterar o dia.')
}

export async function desfazerLote(id: number) {
  const { error } = await supabase.rpc('desfazer_lote', { p_lote_id: id })
  if (error) throw erro(error, 'Não foi possível desfazer.')
}

// ---- Situação e relatório ----

export function situacao(l: { total: number; baixado: number; pendente: number }, tipo: TipoRef) {
  // cor = só o texto; tag = fundo + texto, para usar com a classe "etiqueta"
  const feito = tipo === 'empresa' ? 'Recebido' : 'Pago'
  if (l.total === 0 && l.baixado === 0) return { texto: 'Sem entregas', cor: 'text-suave', tag: 'bg-white/5 text-suave' }
  if (l.pendente <= 0.004)
    return { texto: l.pendente < -0.004 ? `${feito} a mais` : feito, cor: 'text-verde', tag: 'bg-verde/15 text-verde' }
  if (l.baixado > 0) return { texto: 'Parcial', cor: 'text-laranja', tag: 'bg-laranja/15 text-laranja' }
  return { texto: 'Pendente', cor: 'text-vermelho', tag: 'bg-vermelho/15 text-vermelho' }
}

/** Texto do relatório para colar no WhatsApp */
export function textoRelatorio(o: {
  tipo: TipoRef
  nome: string
  inicio: string
  linhas: LinhaRelatorio[]
  baixado: number
}) {
  const total = o.linhas.reduce((t, l) => t + l.valor, 0)
  const entregues = o.linhas.reduce((t, l) => t + l.entregues, 0)
  const feito = o.tipo === 'empresa' ? 'Recebido' : 'Pago'
  const partes = [
    `*TurboBox · ${o.nome}*`,
    `${nomeQuinzena(o.inicio)} (${periodoQuinzena(o.inicio)})`,
    '',
    ...o.linhas.map((l) =>
      o.tipo === 'entregador'
        ? `${diaMes(l.data)}: saiu ${l.saiu}, voltou ${l.retornou}, entregues ${l.entregues} = ${formatarMoeda(l.valor)}`
        : `${diaMes(l.data)}: ${l.entregues} entregues = ${formatarMoeda(l.valor)}`,
    ),
    '',
    `*Total: ${entregues} pacotes = ${formatarMoeda(total)}*`,
  ]
  if (o.baixado > 0) partes.push(`${feito}: ${formatarMoeda(o.baixado)}`, `Pendente: ${formatarMoeda(total - o.baixado)}`)
  return partes.join('\n')
}

/** Link do WhatsApp; com telefone abre a conversa da pessoa, sem telefone deixa escolher */
export function linkWhatsApp(texto: string, telefone?: string | null) {
  let num = (telefone ?? '').replace(/\D/g, '')
  if (num.length === 10 || num.length === 11) num = '55' + num
  return `https://wa.me/${num}?text=${encodeURIComponent(texto)}`
}
