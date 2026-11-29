const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function formatarMoeda(valor: number | string | null | undefined) {
  return moeda.format(Number(valor ?? 0))
}

/** Aceita "2,50", "2.50" ou "R$ 2,50" e devolve 2.5 (ou NaN). */
export function lerValor(texto: string | number) {
  if (typeof texto === 'number') return texto
  const limpo = texto.replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')
  return limpo === '' ? NaN : Number(limpo)
}
