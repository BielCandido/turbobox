export type Papel = 'admin' | 'entregador'

export interface Perfil {
  id: string
  papel: Papel
  nome: string
  login: string
  ativo: boolean
}

export interface Empresa {
  id: number
  nome: string
  valor_por_pacote: number
  telefone: string | null
  observacao: string | null
  ativo: boolean
  excluido_em: string | null
}

export interface Entregador {
  id: number
  usuario_id: string
  nome: string
  telefone: string | null
  pix: string | null
  valor_por_pacote: number
  ativo: boolean
  excluido_em: string | null
  perfis?: { login: string } | null
}

export interface ItemMenu {
  nome: string
  rotulo: string
  /** atributo "d" de um ícone SVG 24x24 */
  icone: string
}
