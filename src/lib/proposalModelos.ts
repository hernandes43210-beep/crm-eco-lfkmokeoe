/**
 * Utilitários compartilhados entre as versões (v2 e Enxuta) da proposta.
 * Não altera nada da v2 — apenas centraliza a escolha de modelo.
 */
import { generateProposalPrintHTML, openProposalPDFPrint } from './proposalPdf'
import { generateProposalEnxutaHTML } from './proposalPdfEnxuta'
import type { ProposalPDFData } from './proposalPdf'
import type { ModeloProposta } from '@/services/configuracoes'

export interface OpcaoModeloProposta {
  valor: ModeloProposta
  titulo: string
  descricao: string
}

/**
 * Modelos disponíveis na seleção de Configurações e no modal de geração.
 * 'enxuta' é a nova versão; 'classica' (v2) permanece intacta.
 */
export const OPCOES_MODELO_PROPOSTA: OpcaoModeloProposta[] = [
  {
    valor: 'classica',
    titulo: 'v2 — Completa (6 páginas)',
    descricao:
      'Versão detalhada: capa, apresentação, tabela completa do kit, economia com gráficos, investimento e aceite com QR Code.',
  },
  {
    valor: 'enxuta',
    titulo: 'Enxuta (nova)',
    descricao:
      'Mais curta, porém completa: apresentação da Ecosolar, tabela de todos os itens do kit, economia do cliente e aceite por link/QR.',
  },
  {
    valor: 'story',
    titulo: 'Story (Instagram)',
    descricao:
      'Sequência de telas interativas estilo stories, com carrossel de equipamentos e CTA de assinatura.',
  },
]

export function opcaoModeloProposta(valor: string): OpcaoModeloProposta {
  return OPCOES_MODELO_PROPOSTA.find((o) => o.valor === valor) || OPCOES_MODELO_PROPOSTA[0]
}

/** HTML da proposta conforme o modelo escolhido (v2 'classica' = caminho original). */
export function gerarHtmlPropostaSegundoModelo(
  data: ProposalPDFData,
  modelo: ModeloProposta,
  opts?: { urlBase?: string; linkPublico?: string },
): string {
  if (modelo === 'enxuta') {
    return generateProposalEnxutaHTML(data, opts)
  }
  return generateProposalPrintHTML(data, opts)
}

/** Abre a janela de impressão/PDF da proposta conforme o modelo escolhido. */
export function abrirPropostaPDFSegundoModelo(
  data: ProposalPDFData,
  modelo: ModeloProposta,
  opts?: { urlBase?: string; linkPublico?: string },
): Promise<void> {
  if (modelo === 'enxuta') {
    const html = generateProposalEnxutaHTML(data, opts)
    const jan = window.open('', '_blank')
    if (!jan) {
      alert(
        'Não foi possível abrir a janela de impressão. Libere os pop-ups do navegador e tente novamente.',
      )
      return Promise.resolve()
    }
    jan.document.open()
    jan.document.write(html)
    jan.document.close()
    const disparar = () => {
      try {
        jan.focus()
        jan.print()
      } catch {
        /* usuário pode imprimir manualmente */
      }
    }
    if (jan.document.readyState === 'complete') {
      setTimeout(disparar, 400)
    } else {
      jan.onload = () => setTimeout(disparar, 400)
    }
    return Promise.resolve()
  }
  return openProposalPDFPrint(data, opts)
}
