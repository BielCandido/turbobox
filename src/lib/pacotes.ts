import { supabase } from '@/lib/supabase'

export type TipoOperacao = 'entrada' | 'saida' | 'retorno' | 'devolucao'
export type SituacaoPacote = 'estoque' | 'com_entregador' | 'devolvido'

/** O que o banco sabe de um código (resposta de situacao_pacotes) */
export interface SituacaoCodigo {
  codigo: string
  situacao: SituacaoPacote
  empresa_id: number | null
  empresa: string | null
  entregador_id: number | null
  entregador: string | null
  data_saida: string | null
}

export const NOMES_OPERACAO: Record<TipoOperacao, { titulo: string; botao: string; feito: string }> = {
  entrada: { titulo: 'Entrada de pacotes', botao: 'Confirmar entrada', feito: 'Entrada registrada' },
  saida: { titulo: 'Saída para entregador', botao: 'Confirmar saída', feito: 'Saída registrada' },
  retorno: { titulo: 'Retorno de pacotes', botao: 'Confirmar retorno', feito: 'Retorno registrado' },
  devolucao: { titulo: 'Devolução à empresa', botao: 'Confirmar devolução', feito: 'Devolução registrada' },
}

/**
 * Código visual de cada operação, igual em todas as telas
 * (entrada = verde, saída = laranja, retorno = azul, devolução = vermelho).
 */
export const ESTILO_OPERACAO: Record<
  TipoOperacao,
  { rotulo: string; cor: string; marca: string; icone: 'entrada' | 'saida' | 'retorno' | 'devolucao' }
> = {
  entrada: { rotulo: 'Entrada', cor: 'text-verde', marca: 'marca-entrada', icone: 'entrada' },
  saida: { rotulo: 'Saída', cor: 'text-laranja', marca: 'marca-saida', icone: 'saida' },
  retorno: { rotulo: 'Retorno', cor: 'text-azul', marca: 'marca-retorno', icone: 'retorno' },
  devolucao: { rotulo: 'Devolução', cor: 'text-vermelho', marca: 'marca-devolucao', icone: 'devolucao' },
}

/** Data de hoje no horário de Brasília, no formato AAAA-MM-DD */
export function hoje() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
}

/** "2026-12-01" → "01/12" */
export function diaMes(data: string | null | undefined) {
  if (!data) return ''
  const [, m, d] = data.slice(0, 10).split('-')
  return `${d}/${m}`
}

/** "2026-12-01" → "seg., 01/12" */
export function diaSemana(data: string) {
  const [a, m, d] = data.slice(0, 10).split('-').map(Number)
  const semana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(new Date(a!, m! - 1, d!))
  return `${semana} ${diaMes(data)}`
}

/** Os erros das funções do banco já vêm em português; só tira o prefixo técnico. */
function mensagem(erro: { message?: string } | null, padrao: string) {
  const m = erro?.message?.trim()
  if (!m) return padrao
  if (/fetch|network|Failed/i.test(m)) return 'Sem conexão. Verifique a internet e tente de novo.'
  return m
}

export async function consultarSituacao(codigos: string[]) {
  const { data, error } = await supabase.rpc('situacao_pacotes', { p_codigos: codigos })
  if (error) throw new Error(mensagem(error, 'Não foi possível consultar os pacotes.'))
  return (data ?? []) as SituacaoCodigo[]
}

export interface DadosOperacao {
  tipo: TipoOperacao
  codigos: string[]
  data: string
  empresaId?: number | null
  entregadorId?: number | null
  observacao?: string
}

/** Grava a operação no banco. Todas as regras são conferidas lá, numa transação. */
export async function registrarOperacao(d: DadosOperacao) {
  const obs = d.observacao?.trim() || null
  const chamada = {
    entrada: () =>
      supabase.rpc('registrar_entrada', { p_empresa_id: d.empresaId, p_data: d.data, p_codigos: d.codigos, p_observacao: obs }),
    saida: () => supabase.rpc('registrar_saida', { p_entregador_id: d.entregadorId, p_data: d.data, p_codigos: d.codigos }),
    retorno: () =>
      supabase.rpc('registrar_retorno', { p_codigos: d.codigos, p_entregador_id: d.entregadorId ?? null, p_observacao: obs }),
    devolucao: () =>
      supabase.rpc('registrar_devolucao', { p_empresa_id: d.empresaId, p_data: d.data, p_codigos: d.codigos, p_observacao: obs }),
  }[d.tipo]

  const { data, error } = await chamada()
  if (error) throw new Error(mensagem(error, 'Não foi possível registrar.'))
  return data as number
}

/**
 * Confere um código bipado contra a situação dele no banco, antes de confirmar.
 * Devolve null se está tudo certo, ou o motivo do problema.
 */
export function problemaDoCodigo(
  tipo: TipoOperacao,
  s: SituacaoCodigo | undefined,
  ctx: { codigo: string; empresaId?: number | null; entregadorId?: number | null; souEntregador?: boolean },
): string | null {
  switch (tipo) {
    case 'entrada':
      // Na entrada qualquer código novo é aceito; barra o que com certeza não é de pacote
      // (QR de site na embalagem) e o que passa do limite do banco.
      if (/^https?:\/\//i.test(ctx.codigo)) return 'é um link, não um código de pacote'
      if (ctx.codigo.length > 100) return 'código longo demais, bipe outro código da etiqueta'
      if (s?.situacao === 'estoque') return 'já está no estoque'
      if (s?.situacao === 'com_entregador') return `já está com ${s.entregador ?? 'entregador'}`
      return null
    case 'saida':
      if (!s || s.situacao === 'devolvido') return 'não está no estoque (falta bipar a entrada)'
      if (s.situacao === 'com_entregador') return `já está com ${s.entregador ?? 'entregador'}`
      return null
    case 'retorno':
      if (!s || s.situacao !== 'com_entregador') return ctx.souEntregador ? 'não está com você' : 'não está com entregador'
      if (!ctx.souEntregador && ctx.entregadorId && s.entregador_id !== ctx.entregadorId)
        return `está com ${s.entregador ?? 'outro entregador'}`
      if (ctx.souEntregador && s.data_saida && s.data_saida.slice(0, 10) !== hoje())
        return `saiu em ${diaMes(s.data_saida)}, só retorna no mesmo dia`
      return null
    case 'devolucao':
      if (!s || s.situacao === 'devolvido') return 'não está no estoque'
      if (s.situacao === 'com_entregador') return `está com ${s.entregador ?? 'entregador'}`
      if (ctx.empresaId && s.empresa_id !== ctx.empresaId) return `é da empresa ${s.empresa ?? 'outra'}`
      return null
  }
}

/** Bipe curto e vibração, para confirmar a leitura sem olhar a tela. */
let audio: AudioContext | null = null

/** O iPhone só libera o som depois de um toque: chame ao tocar num botão. */
export function prepararSom() {
  try {
    audio ??= new AudioContext()
    if (audio.state !== 'running') audio.resume().catch(() => {})
  } catch {
    /* sem som, tudo bem */
  }
}

export function sinalLeitura(ok: boolean) {
  try {
    prepararSom()
    if (!audio) return vibrar(ok)
    const osc = audio.createOscillator()
    const vol = audio.createGain()
    osc.frequency.value = ok ? 1200 : 300
    vol.gain.value = 0.08
    osc.connect(vol).connect(audio.destination)
    osc.start()
    osc.stop(audio.currentTime + (ok ? 0.08 : 0.25))
  } catch {
    /* sem som, tudo bem */
  }
  vibrar(ok)
}

function vibrar(ok: boolean) {
  navigator.vibrate?.(ok ? 40 : [80, 60, 80])
}
