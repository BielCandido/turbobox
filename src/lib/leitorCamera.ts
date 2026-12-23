// Leitura de códigos pela câmera (motor ZXing C++ em WebAssembly, servido pelo próprio app).
//
// Cuidados contra leitura falsa (código "lido" sem existir):
//  - só os formatos usados em etiquetas e embalagens. Ficam de fora os que não têm conferência
//    forte (ITF, Codabar) e o DataBar/RSS-14, que inventava códigos a partir de ruído;
//  - só a área da mira é analisada, não a imagem inteira;
//  - código de barras só vale depois de aparecer igual em mais de um quadro.
import { prepareZXingModule, readBarcodes, type ReaderOptions } from 'zxing-wasm/reader'
import urlMotor from 'zxing-wasm/reader/zxing_reader.wasm?url'

const OPCOES: ReaderOptions = {
  formats: ['Code128', 'Code39', 'EAN13', 'UPCA', 'QRCode'],
  tryHarder: true,
  tryRotate: true,
  tryInvert: false,
  tryDownscale: true,
  minLineCount: 3,
  maxNumberOfSymbols: 4,
}

/** Parte da imagem visível que é analisada. A mira na tela usa os mesmos números. */
export const MIRA = { largura: 0.9, altura: 0.64 }
const LARGURA_MAXIMA = 1280

export interface Leitura {
  codigo: string
  formato: string
}

export async function prepararMotor() {
  await prepareZXingModule({ overrides: { locateFile: () => urlMotor }, fireImmediately: true })
}

/**
 * O motor devolve o UPC-A com um zero na frente (como EAN-13). Os leitores Bluetooth/USB
 * mandam só os 12 números: tira o zero para o mesmo pacote ter sempre o mesmo código.
 */
function normalizar(texto: string, formato: string) {
  const codigo = texto.trim()
  return (formato === 'UPCA' || formato === 'EAN13') && /^0\d{12}$/.test(codigo) ? codigo.slice(1) : codigo
}

/** Lê o código mais perto do centro da imagem, ou null se não houver nenhum. */
export async function lerImagem(imagem: ImageData): Promise<Leitura | null> {
  const achados = (await readBarcodes(imagem, OPCOES)).filter((r) => r.isValid && r.text.trim())
  let melhor: Leitura | null = null
  let menor = Infinity
  for (const r of achados) {
    const p = r.position
    const x = (p.topLeft.x + p.topRight.x + p.bottomLeft.x + p.bottomRight.x) / 4
    const y = (p.topLeft.y + p.topRight.y + p.bottomLeft.y + p.bottomRight.y) / 4
    const distancia = Math.hypot(x - imagem.width / 2, y - imagem.height / 2)
    if (distancia < menor) {
      menor = distancia
      melhor = { codigo: normalizar(r.text, r.format), formato: r.format }
    }
  }
  return melhor
}

/** Recorta do vídeo só a área da mira (o vídeo aparece na tela cortado, como object-cover). */
export function recortarMira(video: HTMLVideoElement, tela: HTMLCanvasElement): ImageData | null {
  const { videoWidth: vw, videoHeight: vh, clientWidth: cw, clientHeight: ch } = video
  if (!vw || !vh || !cw || !ch) return null
  const escala = Math.max(cw / vw, ch / vh)
  const w = (cw * MIRA.largura) / escala
  const h = (ch * MIRA.altura) / escala
  const reducao = Math.min(1, LARGURA_MAXIMA / w)
  tela.width = Math.round(w * reducao)
  tela.height = Math.round(h * reducao)
  const ctx = tela.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(video, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, tela.width, tela.height)
  return ctx.getImageData(0, 0, tela.width, tela.height)
}

/**
 * Decide quando uma leitura vale. Devolve o código uma única vez enquanto ele continuar
 * na frente da câmera; só volta a valer depois de sair da mira.
 */
export function criarConfirmador() {
  const JANELA = 800 // tempo para as leituras iguais se confirmarem
  const FORA_DA_MIRA = 1500 // tempo sem ver o código para poder ler de novo
  const votos = new Map<string, number[]>()
  const vistos = new Map<string, number>()

  return (leitura: Leitura | null, agora: number): string | null => {
    if (!leitura) return null
    const { codigo, formato } = leitura
    const visto = vistos.get(codigo)
    if (visto !== undefined && agora - visto < FORA_DA_MIRA) {
      vistos.set(codigo, agora)
      return null
    }
    // QR Code tem correção de erro própria. Code 39 não tem dígito de conferência: exige mais.
    const minimo = formato === 'QRCode' ? 1 : formato === 'Code39' ? 3 : 2
    const recentes = [...(votos.get(codigo) ?? []).filter((t) => agora - t < JANELA), agora]
    if (recentes.length < minimo) {
      votos.set(codigo, recentes)
      return null
    }
    votos.clear()
    vistos.set(codigo, agora)
    return codigo
  }
}
