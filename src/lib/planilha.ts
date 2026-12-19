// Exportação de planilhas (CSV) que abrem direto no Excel e no Google Planilhas em português:
// separador ";", vírgula nos decimais, datas dd/mm/aaaa e acentos preservados.
import { supabase } from '@/lib/supabase'
import { hoje } from '@/lib/pacotes'

type Valor = string | number | boolean | null | undefined
export interface Coluna<T> {
  titulo: string
  valor: (linha: T) => Valor
}

const TZ = 'America/Sao_Paulo'

/** AAAA-MM-DD → dd/mm/aaaa */
export function dataBR(d: string | null | undefined) {
  if (!d) return ''
  const [a, m, dia] = d.slice(0, 10).split('-')
  return `${dia}/${m}/${a}`
}

/** Data e hora (timestamptz) → dd/mm/aaaa hh:mm no horário de Brasília */
export function dataHoraBR(iso: string | null | undefined) {
  if (!iso) return ''
  return new Date(iso).toLocaleString('pt-BR', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' }).replace(',', '')
}

/** 1234.5 → "1234,50" (sem "R$", para a planilha somar) */
export function dinheiro(v: number | string | null | undefined) {
  if (v === null || v === undefined || v === '') return ''
  return Number(v).toFixed(2).replace('.', ',')
}

function celula(v: Valor) {
  if (v === null || v === undefined) return ''
  if (typeof v === 'boolean') return v ? 'sim' : 'não'
  let s = String(v)
  // Evita que o Excel interprete o texto como fórmula
  if (/^[=+\-@]/.test(s) && !/^-?\d+(,\d+)?$/.test(s)) s = `'${s}`
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function gerarCsv<T>(linhas: T[], colunas: Coluna<T>[]) {
  const cab = colunas.map((c) => celula(c.titulo)).join(';')
  const corpo = linhas.map((l) => colunas.map((c) => celula(c.valor(l))).join(';'))
  return [cab, ...corpo].join('\r\n')
}

/** Faz o navegador baixar o arquivo (no celular, vai para Downloads). */
export function baixarCsv(nome: string, conteudo: string) {
  // O "﻿" no início avisa o Excel de que o arquivo tem acentos (UTF-8)
  const blob = new Blob(['﻿' + conteudo], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${nome}-${hoje()}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Busca todas as linhas de uma consulta, de 1000 em 1000 (limite do Supabase por pedido). */
async function buscarTudo<T>(tabela: string, colunas: string, ordem: string): Promise<T[]> {
  const todas: T[] = []
  const passo = 1000
  for (let de = 0; ; de += passo) {
    const { data, error } = await supabase
      .from(tabela)
      .select(colunas)
      .order(ordem, { ascending: true })
      .range(de, de + passo - 1)
    if (error) throw new Error(/fetch|network|Failed/i.test(error.message) ? 'Sem conexão. Verifique a internet e tente de novo.' : 'Não foi possível exportar os dados.')
    todas.push(...((data ?? []) as T[]))
    if (!data || data.length < passo) return todas
  }
}

const SITUACAO: Record<string, string> = { estoque: 'no estoque', com_entregador: 'entregue (com entregador)', devolvido: 'devolvido à empresa' }
const OPERACAO: Record<string, string> = { entrada: 'Entrada', saida: 'Saída', retorno: 'Retorno', devolucao: 'Devolução' }
type Nome = { nome: string } | null

/** As planilhas disponíveis no app. Cada uma é um arquivo. */
export const EXPORTACOES = {
  pacotes: {
    titulo: 'Pacotes',
    detalhe: 'Cada pacote, de qual empresa e onde está agora',
    async gerar() {
      type L = {
        codigo: string; situacao: string; valor_empresa: number; data_entrada: string; data_devolucao: string | null
        empresas: Nome; entregadores: Nome
      }
      const ls = await buscarTudo<L>('pacotes', 'codigo, situacao, valor_empresa, data_entrada, data_devolucao, empresas(nome), entregadores(nome)', 'id')
      return gerarCsv(ls, [
        { titulo: 'Código', valor: (l) => l.codigo },
        { titulo: 'Empresa', valor: (l) => l.empresas?.nome },
        { titulo: 'Situação', valor: (l) => SITUACAO[l.situacao] ?? l.situacao },
        { titulo: 'Entregador', valor: (l) => l.entregadores?.nome },
        { titulo: 'Data de entrada', valor: (l) => dataBR(l.data_entrada) },
        { titulo: 'Data de devolução', valor: (l) => dataBR(l.data_devolucao) },
        { titulo: 'Valor da empresa (R$)', valor: (l) => dinheiro(l.valor_empresa) },
      ])
    },
  },
  saidas: {
    titulo: 'Saídas para entregadores',
    detalhe: 'Cada pacote que saiu, com quem, e se voltou',
    async gerar() {
      type L = { codigo: string; data: string; valor_entregador: number; retornado_em: string | null; entregadores: Nome }
      const ls = await buscarTudo<L>('saidas', 'codigo, data, valor_entregador, retornado_em, entregadores(nome)', 'id')
      return gerarCsv(ls, [
        { titulo: 'Data', valor: (l) => dataBR(l.data) },
        { titulo: 'Entregador', valor: (l) => l.entregadores?.nome },
        { titulo: 'Código', valor: (l) => l.codigo },
        { titulo: 'Retornou', valor: (l) => !!l.retornado_em },
        { titulo: 'Retornou em', valor: (l) => dataHoraBR(l.retornado_em) },
        { titulo: 'Valor do entregador (R$)', valor: (l) => (l.retornado_em ? '' : dinheiro(l.valor_entregador)) },
      ])
    },
  },
  lancamentos: {
    titulo: 'Lançamentos',
    detalhe: 'Cada bipagem confirmada (entrada, saída, retorno, devolução)',
    async gerar() {
      type L = {
        tipo: string; data: string; quantidade: number; observacao: string | null; criado_em: string; excluido_em: string | null
        empresas: Nome; entregadores: Nome
      }
      const ls = await buscarTudo<L>('lotes', 'tipo, data, quantidade, observacao, criado_em, excluido_em, empresas(nome), entregadores(nome)', 'id')
      return gerarCsv(ls, [
        { titulo: 'Data', valor: (l) => dataBR(l.data) },
        { titulo: 'Registrado em', valor: (l) => dataHoraBR(l.criado_em) },
        { titulo: 'Operação', valor: (l) => OPERACAO[l.tipo] ?? l.tipo },
        { titulo: 'Empresa ou entregador', valor: (l) => l.empresas?.nome ?? l.entregadores?.nome },
        { titulo: 'Quantidade', valor: (l) => l.quantidade },
        { titulo: 'Observação', valor: (l) => l.observacao },
        { titulo: 'Desfeito em', valor: (l) => dataHoraBR(l.excluido_em) },
      ])
    },
  },
  baixas: {
    titulo: 'Recebimentos e pagamentos',
    detalhe: 'Valores recebidos das empresas e pagos aos entregadores',
    async gerar() {
      type L = { tipo: string; referencia_id: number; periodo_inicio: string; valor: number; data: string; observacao: string | null; excluido_em: string | null }
      type C = { id: number; nome: string }
      const [ls, emp, ent] = await Promise.all([
        buscarTudo<L>('baixas', 'tipo, referencia_id, periodo_inicio, valor, data, observacao, excluido_em', 'id'),
        buscarTudo<C>('empresas', 'id, nome', 'id'),
        buscarTudo<C>('entregadores', 'id, nome', 'id'),
      ])
      const nomeEmp = new Map(emp.map((e) => [e.id, e.nome]))
      const nomeEnt = new Map(ent.map((e) => [e.id, e.nome]))
      return gerarCsv(ls, [
        { titulo: 'Data', valor: (l) => dataBR(l.data) },
        { titulo: 'Tipo', valor: (l) => (l.tipo === 'receber' ? 'Recebido da empresa' : 'Pago ao entregador') },
        { titulo: 'Nome', valor: (l) => (l.tipo === 'receber' ? nomeEmp : nomeEnt).get(l.referencia_id) },
        { titulo: 'Quinzena (início)', valor: (l) => dataBR(l.periodo_inicio) },
        { titulo: 'Valor (R$)', valor: (l) => dinheiro(l.valor) },
        { titulo: 'Observação', valor: (l) => l.observacao },
        { titulo: 'Desfeito em', valor: (l) => dataHoraBR(l.excluido_em) },
      ])
    },
  },
  cadastros: {
    titulo: 'Empresas e entregadores',
    detalhe: 'Cadastros com valor por pacote, telefone e PIX',
    async gerar() {
      type E = { nome: string; valor_por_pacote: number; telefone: string | null; ativo: boolean; excluido_em: string | null; pix?: string | null; observacao?: string | null }
      const [emp, ent] = await Promise.all([
        buscarTudo<E>('empresas', 'nome, valor_por_pacote, telefone, observacao, ativo, excluido_em', 'id'),
        buscarTudo<E>('entregadores', 'nome, valor_por_pacote, telefone, pix, ativo, excluido_em', 'id'),
      ])
      const linhas = [...emp.map((e) => ({ ...e, tipo: 'Empresa' })), ...ent.map((e) => ({ ...e, tipo: 'Entregador' }))]
      return gerarCsv(linhas, [
        { titulo: 'Tipo', valor: (l) => l.tipo },
        { titulo: 'Nome', valor: (l) => l.nome },
        { titulo: 'Valor por pacote (R$)', valor: (l) => dinheiro(l.valor_por_pacote) },
        { titulo: 'Telefone', valor: (l) => l.telefone },
        { titulo: 'PIX', valor: (l) => l.pix },
        { titulo: 'Observação', valor: (l) => l.observacao },
        { titulo: 'Ativo', valor: (l) => l.ativo && !l.excluido_em },
      ])
    },
  },
} as const

export type Exportacao = keyof typeof EXPORTACOES
