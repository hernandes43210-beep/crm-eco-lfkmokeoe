/**
 * Utilitários para formatação e exibição de localização no CRM ECO
 */
import { extractCoordinatesFromMapsUrl } from '@/utils/locationUtils'

export interface DadosLocalizacaoBase {
  endereco_instalacao?: string | null
  endereco?: string | null
  cliente_bairro?: string | null
  bairro?: string | null
  cliente_cidade?: string | null
  cidade?: string | null
  cliente_estado?: string | null
  estado?: string | null
  cliente_cep?: string | null
  cep?: string | null
  latitude?: number | string | null
  longitude?: number | string | null
  localizacao_maps_url?: string | null
  localizacao_link?: string | null
  [key: string]: unknown
}

/**
 * Limpa e sanitiza strings de endereço para evitar literais indesejados como
 * "undefined", "null", "NaN", strings vazias ou espaços múltiplos.
 */
function sanitizarTexto(val: unknown): string {
  if (val === null || val === undefined) return ''
  const str = String(val).trim()
  if (
    !str ||
    str.toLowerCase() === 'undefined' ||
    str.toLowerCase() === 'null' ||
    str.toLowerCase() === 'nan'
  ) {
    return ''
  }
  return str.replace(/\s+/g, ' ')
}

/**
 * Formata um CEP no padrão brasileiro "00000-000", se contiver 8 dígitos numéricos,
 * ou retorna o texto sanitizado limpo.
 */
function formatarCepBr(cepRaw: string): string {
  const limpo = cepRaw.replace(/\D/g, '')
  if (limpo.length === 8) {
    return `${limpo.slice(0, 5)}-${limpo.slice(5)}`
  }
  return cepRaw
}

/**
 * Monta o endereço legível e completo a partir dos dados do lead ou dossiê/homologação.
 * Exemplo: "Rua X, 123 — Bairro Y, Goiânia/GO, CEP 74000-000" ou "Av. Brasil, 1500, Bairro Centro, Campo Grande/MS, CEP 79000-000"
 * Omite campos ausentes sem deixar vírgulas duplicadas, "undefined" ou "null".
 */
export function formatarEnderecoCompleto(dados?: DadosLocalizacaoBase | null): string {
  if (!dados || typeof dados !== 'object') return 'Localização não informada'

  const logradouro = sanitizarTexto(dados.endereco_instalacao || dados.endereco)
  let bairro = sanitizarTexto(dados.cliente_bairro || dados.bairro)
  const cidade = sanitizarTexto(dados.cliente_cidade || dados.cidade)
  const uf = sanitizarTexto(dados.cliente_estado || dados.estado)
  const cep = sanitizarTexto(dados.cliente_cep || dados.cep)

  // Se o bairro já começa com a palavra "bairro" (case insensitive), não duplica
  if (bairro && !/^bairro\b/i.test(bairro)) {
    bairro = `Bairro ${bairro}`
  }

  const partes: string[] = []

  // 1. Logradouro (ex: "Rua X, 123" ou "Av. Afonso Pena, 500")
  if (logradouro) {
    // Remove vírgulas ou hífens no fim do logradouro se houver resquício
    const logradouroLimpo = logradouro.replace(/[,\s-]+$/, '')
    if (logradouroLimpo) {
      partes.push(logradouroLimpo)
    }
  }

  // 2. Bairro
  if (bairro) {
    partes.push(bairro)
  }

  // 3. Cidade / UF
  if (cidade || uf) {
    let cidadeUf = ''
    if (cidade && uf) {
      cidadeUf = `${cidade}/${uf.toUpperCase()}`
    } else {
      cidadeUf = cidade || uf.toUpperCase()
    }
    partes.push(cidadeUf)
  }

  // 4. CEP
  if (cep) {
    const cepFormatado = formatarCepBr(cep)
    // Se o CEP já contém o prefixo "CEP", não duplica
    if (/^cep[:\s]/i.test(cepFormatado)) {
      partes.push(cepFormatado)
    } else {
      partes.push(`CEP ${cepFormatado}`)
    }
  }

  if (partes.length === 0) {
    return 'Localização não informada'
  }

  return partes.join(', ')
}

/**
 * Retorna cidade e estado formatados, ex: "Goiânia/GO" ou "Campo Grande/MS"
 */
export function formatarCidadeUf(dados?: DadosLocalizacaoBase | null): string {
  if (!dados || typeof dados !== 'object') return ''
  const cidade = sanitizarTexto(dados.cliente_cidade || dados.cidade)
  const uf = sanitizarTexto(dados.cliente_estado || dados.estado)

  if (cidade && uf) {
    return `${cidade}/${uf.toUpperCase()}`
  }
  return cidade || uf.toUpperCase()
}

/**
 * Coordenadas 0,0 (latitude === 0 && longitude === 0) são tratadas como
 * "não informadas" em todo o CRM: costumam vir de cadastros incompletos e
 * geravam links de Google Maps apontando para o meio do oceano Atlântico.
 */
export function saoCoordenadasZeradas(
  lat?: number | string | null,
  lng?: number | string | null,
): boolean {
  if (lat === undefined || lat === null || lng === undefined || lng === null) return false
  const latN = typeof lat === 'number' ? lat : parseFloat(String(lat))
  const lngN = typeof lng === 'number' ? lng : parseFloat(String(lng))
  if (isNaN(latN) || isNaN(lngN)) return false
  return latN === 0 && lngN === 0
}

/**
 * Detecta um link de Maps gerado com coordenadas 0,0 (link quebrado, meio do oceano).
 */
export function linkMapsZerado(url?: string | null): boolean {
  if (!url) return false
  return (
    /maps[\s\S]*[?&]q=0(?:[.,]0+)?\s*,\s*0(?:[.,]0+)?/i.test(url) ||
    /maps[\s\S]*@0(?:[.,]0+)?\s*,\s*0(?:[.,]0+)?/i.test(url)
  )
}

/**
 * Resolve a localização de um lead/dossiê/homologação de forma canônica:
 * - Coordenadas 0,0 são ignoradas (tratadas como não informadas);
 * - Links de Maps gerados com 0,0 são descartados em favor do link real;
 * - Quando só existe link de Maps válido, as coordenadas são extraídas dele
 *   (padrões @lat,lng e q=lat,lng) para preencher latitude/longitude.
 */
export function resolverLocalizacao(dados?: DadosLocalizacaoBase | null): {
  link: string | null
  latitude: number | null
  longitude: number | null
} {
  if (!dados || typeof dados !== 'object') {
    return { link: null, latitude: null, longitude: null }
  }

  // Coordenadas salvas no lead (0,0 e inválidas são descartadas)
  const coordsDoLead = (() => {
    const lat =
      typeof dados.latitude === 'number' ? dados.latitude : parseFloat(String(dados.latitude ?? ''))
    const lng =
      typeof dados.longitude === 'number'
        ? dados.longitude
        : parseFloat(String(dados.longitude ?? ''))
    if (isNaN(lat) || isNaN(lng)) return null
    if (saoCoordenadasZeradas(lat, lng)) return null
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
    return { latitude: lat, longitude: lng }
  })()

  // Links candidatos: válidos (http) e que não sejam o link quebrado de 0,0
  const candidatos = [
    sanitizarTexto(dados.localizacao_maps_url),
    sanitizarTexto(dados.localizacao_link),
  ].filter((u) => u && /^https?:\/\//i.test(u) && !linkMapsZerado(u))

  // Quando só há link, extrai as coordenadas dele (se possível)
  const coordsDoLink = (() => {
    for (const u of candidatos) {
      const c = extractCoordinatesFromMapsUrl(u)
      if (c && !saoCoordenadasZeradas(c.latitude, c.longitude)) return c
    }
    return null
  })()

  const coords = coordsDoLead || coordsDoLink

  let link: string | null = candidatos[0] || null
  if (!link && coords) {
    link = `https://www.google.com/maps?q=${coords.latitude},${coords.longitude}`
  }
  if (!link) {
    // Fallback: se tiver endereço completo com cidade, gerar busca no Maps
    const end = formatarEnderecoCompleto(dados)
    if (end && end !== 'Localização não informada') {
      link = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(end)}`
    }
  }

  return { link, latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null }
}

/**
 * Retorna URL do Google Maps a partir das coordenadas ou link salvo.
 * Nunca devolve link apontando para coordenadas 0,0: quando as coordenadas
 * estão zeradas mas existe um link real de Maps, ele é usado no lugar.
 */
export function obterLinkMaps(dados?: DadosLocalizacaoBase | null): string | null {
  return resolverLocalizacao(dados).link
}
