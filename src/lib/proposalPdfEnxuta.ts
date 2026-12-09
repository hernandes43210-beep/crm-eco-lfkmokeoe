/**
 * Proposta ENXUTA — nova versão (não substitui a v2).
 * Duas folhas A4: capa+empresa / kit+economia+aceite.
 * Reaproveita proposalDadosV2 (mesma tabela itensKit, mesmos cálculos) e a
 * maquinaria de impressão de proposalPdf.ts (QR local, preload da capa).
 */
import { CONTATO_ECOSOLAR } from '@/constants/empresa'
import { qrAceiteSvg } from './proposalPdfQr'
import { proposalDataDePublica, type DadosV2 } from './proposalDadosV2'
import { PRAZO_INSTALACAO_DIAS } from './proposalCalculos'
import { FONTS_PROPOSTA_LINK, CORES_PROPOSTA } from './proposalPdfCss'
import type { ProposalPDFData } from './proposalPdf'

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function dataBR(d: Date): string {
  return d instanceof Date && !isNaN(d.getTime()) ? d.toLocaleDateString('pt-BR') : '—'
}

const CSS_ENXUTA = `
.prop-enxuta{background:#eef1f7;padding:16px 0;font-family:Inter,sans-serif;color:${CORES_PROPOSTA.texto}}
.pe-page{width:210mm;height:297mm;background:#fff;margin:0 auto 14px;box-shadow:0 4px 24px rgba(11,30,74,.12);border-radius:6px;position:relative;overflow:hidden;display:flex;flex-direction:column}
.pe-pad{padding:12mm 14mm;display:flex;flex-direction:column;gap:4mm}
.pe-cab{display:flex;justify-content:space-between;align-items:center;padding-top:8mm}
.pe-cab .marca{font-family:Montserrat,sans-serif;font-weight:900;font-size:11pt;color:${CORES_PROPOSTA.navy}}
.pe-cab .marca .solar{color:${CORES_PROPOSTA.amareloEscuro}}
.pe-cab .num{font-size:7.5pt;color:${CORES_PROPOSTA.textoSuave};letter-spacing:.5px}
.pe-rodape{margin-top:auto;display:flex;justify-content:space-between;align-items:center;padding:4mm 14mm;border-top:1px solid ${CORES_PROPOSTA.linha};font-size:7pt;color:${CORES_PROPOSTA.textoSuave}}
.pe-tag{display:inline-block;font-family:Montserrat,sans-serif;font-weight:800;font-size:7.5pt;letter-spacing:1.4px;text-transform:uppercase;color:${CORES_PROPOSTA.navy};background:${CORES_PROPOSTA.amarelo};border-radius:2px;padding:1mm 2.5mm}
.pe-titulo{font-family:Montserrat,sans-serif;font-weight:800;font-size:15pt;color:${CORES_PROPOSTA.navy};line-height:1.15;margin-top:1.5mm}
.pe-corpo{font-size:8.8pt;line-height:1.55;color:${CORES_PROPOSTA.texto}}
.pe-corpo b{color:${CORES_PROPOSTA.navy}}
.pe-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:3mm}
.pe-kpi{background:${CORES_PROPOSTA.fundoSuave};border:1px solid ${CORES_PROPOSTA.linha};border-radius:3mm;padding:3mm 2.5mm;text-align:center}
.pe-kpi .k{font-size:6.6pt;text-transform:uppercase;letter-spacing:.8px;color:${CORES_PROPOSTA.textoSuave};font-weight:700}
.pe-kpi .v{font-family:Montserrat,sans-serif;font-weight:800;font-size:11pt;color:${CORES_PROPOSTA.navy};margin-top:1mm}
.pe-kpi .v.am{background:linear-gradient(transparent 62%,${CORES_PROPOSTA.amarelo} 62%);display:inline-block}
.pe-tabela{width:100%;border-collapse:collapse;font-size:7.6pt}
.pe-tabela th{font-family:Montserrat,sans-serif;font-weight:700;text-transform:uppercase;font-size:6.4pt;letter-spacing:.8px;color:#fff;background:${CORES_PROPOSTA.navy};padding:1.8mm 2.5mm;text-align:left}
.pe-tabela td{padding:1.8mm 2.5mm;border-bottom:1px solid ${CORES_PROPOSTA.linha};vertical-align:top}
.pe-tabela td.qtd{font-weight:800;color:${CORES_PROPOSTA.navy};white-space:nowrap}
.pe-tabela td.para{color:${CORES_PROPOSTA.textoSuave}}
.pe-tabela td.incluso{font-weight:700;color:${CORES_PROPOSTA.verde}}
.pe-tabela tr:nth-child(even) td{background:#F8FAFD}
.pe-tabela-wrap{overflow:hidden;border:1px solid ${CORES_PROPOSTA.linha};border-radius:2.5mm}
.pe-2col{display:grid;grid-template-columns:1fr 1fr;gap:4mm}
.pe-caixa{background:${CORES_PROPOSTA.fundoSuave};border:1px solid ${CORES_PROPOSTA.linha};border-radius:3mm;padding:3.5mm 4.5mm}
.pe-caixa h4{font-family:Montserrat,sans-serif;font-weight:800;font-size:8.6pt;color:${CORES_PROPOSTA.navy};margin-bottom:1.5mm}
.pe-caixa ul{margin:0;padding-left:4mm;display:grid;gap:1.2mm}
.pe-caixa li{font-size:7.4pt;color:${CORES_PROPOSTA.textoSuave};line-height:1.45}
.pe-caixa.am{background:#FFF7DF;border-color:#F2DFA0}
.pe-caixa.am h4{color:#8a6d00}
.pe-caixa.am li{color:#6b5a1e}
.pe-hero{background:${CORES_PROPOSTA.navy};border-radius:3mm;padding:4.5mm 6mm;color:#fff}
.pe-hero .tag{font-size:6.8pt;text-transform:uppercase;letter-spacing:1.2px;color:#A9B8D8;font-weight:800}
.pe-hero .linha-valor{display:flex;align-items:baseline;gap:3mm;flex-wrap:wrap;margin-top:1.5mm}
.pe-hero .valor{font-family:Montserrat,sans-serif;font-weight:900;font-size:20pt;color:${CORES_PROPOSTA.amarelo}}
.pe-hero .riscado{font-size:9pt;color:#A9B8D8;text-decoration:line-through}
.pe-hero .badge-desc{background:${CORES_PROPOSTA.amarelo};color:${CORES_PROPOSTA.navy};font-weight:800;font-size:7.5pt;border-radius:999px;padding:.8mm 2.5mm}
.pe-hero .parcelas{font-size:7.8pt;color:#C9D4EA;margin-top:1mm}
.pe-perdas{background:${CORES_PROPOSTA.fundoSuave};border-left:1.5mm solid ${CORES_PROPOSTA.amarelo};border-radius:2.5mm;padding:2.5mm 3.5mm;font-size:7.4pt;color:${CORES_PROPOSTA.textoSuave};line-height:1.5}
.pe-perdas b{color:${CORES_PROPOSTA.navy}}
.pe-aceite{border:1.5px solid ${CORES_PROPOSTA.navy};border-radius:3mm;padding:4mm 5mm;background:linear-gradient(180deg,#F8FAFD,#fff)}
.pe-aceite .mono{display:block;font-size:8pt;font-weight:700;color:${CORES_PROPOSTA.navy};word-break:break-all;background:${CORES_PROPOSTA.fundoSuave};border-radius:2mm;padding:2mm 2.5mm;margin-top:2mm}
.pe-aceite .qrbox{display:flex;gap:4mm;align-items:center;margin-top:2.5mm}
.pe-aceite .qrbox svg{width:26mm;height:26mm;flex:none}
.pe-aceite .qrtexto{font-size:7.6pt;color:${CORES_PROPOSTA.textoSuave};line-height:1.5}
.pe-assina{display:flex;gap:8mm;margin-top:3mm}
.pe-assina .campo{flex:1;border-top:1px solid ${CORES_PROPOSTA.navy};padding-top:1.5mm;text-align:center}
.pe-assina .campo b{display:block;font-size:8.4pt;color:${CORES_PROPOSTA.navy}}
.pe-assina .campo span{font-size:6.8pt;color:${CORES_PROPOSTA.textoSuave}}
.pe-alerta-interno{background:#FFF1F1;border:1.5px dashed #E05252;border-radius:3mm;padding:3mm 4mm;font-size:7.8pt;color:#B23A3A;font-weight:600}
@media print{
  @page{size:A4 portrait;margin:0}
  body{background:#fff !important}
  .no-print,.pe-alerta-interno,.pe-somente-tela{display:none !important}
  .prop-enxuta{padding:0 !important;background:#fff !important}
  .pe-page{box-shadow:none !important;margin:0 !important;border-radius:0 !important;width:210mm !important;height:297mm !important;break-inside:avoid;page-break-inside:avoid;break-after:page}
  .pe-page:last-child{break-after:auto;page-break-after:auto}
}
`

function cabecalhoHtml(d: DadosV2, pagina: number): string {
  return `<div class="pe-cab">
    <div class="marca">ECO<span class="solar">SOLAR</span> ENERGY</div>
    <div class="num">Proposta nº ${esc(String(d.numero).slice(-6).toUpperCase())} · pág. ${pagina}/2</div>
  </div>`
}

function rodapeHtml(d: DadosV2, pagina: number): string {
  return `<div class="pe-rodape">
    <span>${esc(d.empresa.nome)} · ${esc(d.empresa.slogan)}</span>
    <span style="font-family:Montserrat,sans-serif;font-weight:800;color:${CORES_PROPOSTA.navy};">${pagina}</span>
  </div>`
}

/** FOLHA 1 — capa: cliente + apresentação da Ecosolar + resumo do sistema. */
function folha1Html(d: DadosV2): string {
  const primeiroNome = (d.clienteNome || 'Cliente').trim().split(/\s+/)[0]
  return `<div class="pe-page">
    <div class="pe-pad" style="background:linear-gradient(150deg,${CORES_PROPOSTA.navy} 0%,#123063 55%,${CORES_PROPOSTA.navy} 100%);color:#fff;flex:1;gap:5mm;">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8mm;">
        <div style="font-family:Montserrat,sans-serif;font-weight:900;font-size:20pt;line-height:1;">
          <span style="color:#fff;">ECO</span><span style="color:${CORES_PROPOSTA.amarelo};">SOLAR</span>
          <span style="color:#fff;font-weight:600;font-size:10pt;vertical-align:super;"> ENERGY</span>
        </div>
        <span style="font-family:Montserrat,sans-serif;font-weight:700;font-size:8pt;letter-spacing:1px;border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:1.5mm 3.5mm;color:${CORES_PROPOSTA.amarelo};white-space:nowrap;">PROPOSTA Nº ${esc(String(d.numero).slice(-6).toUpperCase())}</span>
      </div>

      <div style="margin-top:8mm;">
        <div style="font-family:Montserrat,sans-serif;font-weight:900;font-size:19pt;line-height:1.15;">
          Energia solar para<br /><span style="color:${CORES_PROPOSTA.amarelo};">${esc(primeiroNome)}</span> — direto ao ponto
        </div>
        <p style="margin-top:4mm;font-size:9pt;line-height:1.55;color:#C9D4EA;">
          Um sistema <b style="color:#fff;">chave na mão</b> dimensionado para o seu consumo
          (${esc(d.consumoKwh ? `${d.consumoKwh} kWh/mês` : '—')} em ${esc(d.cidadeUf || 'sua região')}):
          projeto com ART, homologação, instalação e monitoramento — tudo incluso no valor.
        </p>
      </div>

      <div class="pe-kpis" style="margin-top:4mm;">
        <div class="pe-kpi" style="background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.15);">
          <div class="k" style="color:#A9B8D8;">Potência</div><div class="v" style="color:#fff;">${esc(d.txt.potenciaTxt)}</div>
        </div>
        <div class="pe-kpi" style="background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.15);">
          <div class="k" style="color:#A9B8D8;">Geração/mês</div><div class="v" style="color:#fff;">~${esc(d.txt.geracaoTxt)}</div>
        </div>
        <div class="pe-kpi" style="background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.15);">
          <div class="k" style="color:#A9B8D8;">Economia/mês</div><div class="v" style="color:${CORES_PROPOSTA.amarelo};">${esc(d.txt.economiaMensalRS)}</div>
        </div>
        <div class="pe-kpi" style="background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.15);">
          <div class="k" style="color:#A9B8D8;">Retorno</div><div class="v" style="color:#fff;">${esc(d.txt.paybackCurto)}</div>
        </div>
      </div>

      <div style="margin-top:6mm;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.16);border-radius:3mm;padding:4mm 5mm;">
        <div style="font-size:7pt;text-transform:uppercase;letter-spacing:1.2px;color:${CORES_PROPOSTA.amarelo};font-weight:800;margin-bottom:2mm;">Quem é a Ecosolar Energy</div>
        <p style="font-size:8.2pt;line-height:1.55;color:#C9D4EA;">
          A <b style="color:#fff;">Ecosolar Energy</b> é a empresa de energia solar de Ji-Paraná/RO que
          cuida de todo o processo: dimensionamento, projeto elétrico com ART registrada no CREA,
          homologação na concessionária e instalação — com monitoramento no celular e suporte pós-venda.
          ${CONTATO_ECOSOLAR.telefoneFormatado ? `Atendimento pelo WhatsApp <b style="color:#fff;">${esc(CONTATO_ECOSOLAR.telefoneFormatado)}</b>.` : ''}
        </p>
      </div>

      <div style="margin-top:auto;border-top:1px solid rgba(255,255,255,.18);padding-top:4mm;display:flex;justify-content:space-between;flex-wrap:wrap;gap:2mm;font-size:8pt;color:#C9D4EA;">
        <span>Consultor: <strong style="color:#fff;">${esc(d.consultorNome || 'Equipe Ecosolar')}</strong></span>
        <span>Emissão: <strong style="color:#fff;">${esc(dataBR(d.dataEmissao))}</strong> • Válida até: <strong style="color:#fff;">${esc(dataBR(d.dataValidade))}</strong></span>
      </div>
    </div>
  </div>`
}

/** FOLHA 2 — kit completo + economia + aceite. */
function folha2Html(d: DadosV2, urlAceite: string): string {
  const tabelaItens = d.itensKit
    .map(
      (it) =>
        `<tr><td class="qtd">${esc(it.qtd)}</td><td><b>${esc(it.item)}</b></td><td class="para">${esc(it.paraQue)}</td><td class="incluso">${esc(it.incluso)}</td></tr>`,
    )
    .join('')

  const garantiasHtml = d.garantias.map((g) => `<li>${esc(g)}</li>`).join('')

  return `<div class="pe-page">
    ${cabecalhoHtml(d, 2)}
    <div class="pe-pad" style="flex:1;">
      <div>
        <span class="pe-tag">O kit completo — nada de surpresa</span>
        <div class="pe-titulo">Tudo o que está incluso no seu sistema</div>
      </div>

      <div class="pe-tabela-wrap">
        <table class="pe-tabela">
          <thead><tr><th style="width:12mm;">Qtd.</th><th style="width:56mm;">Item</th><th>Para que serve</th><th style="width:20mm;">Incluso</th></tr></thead>
          <tbody>${tabelaItens}</tbody>
        </table>
      </div>
      ${d.areaInstalacaoTxt ? `<div style="font-size:8pt;color:${CORES_PROPOSTA.textoSuave};margin-top:1.5mm;">Área necessária para instalação dos painéis: <b style="color:${CORES_PROPOSTA.navy};">${esc(d.areaInstalacaoTxt)}</b></div>` : ''}
      ${d.enderecoClienteTxt ? `<div style="font-size:8pt;color:${CORES_PROPOSTA.textoSuave};">Endereço da instalação: <b style="color:${CORES_PROPOSTA.navy};">${esc(d.enderecoClienteTxt)}</b></div>` : ''}

      <div class="pe-2col" style="margin-top:1mm;">
        <div class="pe-caixa">
          <h4>Garantias</h4>
          <ul>${garantiasHtml}</ul>
        </div>
        <div class="pe-caixa am">
          <h4>Economia estimada do seu bolso</h4>
          <ul>
            <li>Conta de hoje: <b>${esc(d.txt.contaHojeRS)}/mês</b> → com solar: <b>${esc(d.txt.contaNovaRS)}/mês</b> (só taxa mínima + Fio B da Lei 14.300).</li>
            <li>Economia de <b>${esc(d.txt.economiaMensalRS)}/mês</b> — cerca de <b>${esc(d.txt.economiaAnualRS)}/ano</b>.</li>
            <li>Retorno do investimento em <b>${esc(d.txt.paybackCurto)}</b>, e ~${esc(d.txt.economia25RS)} de economia em 25 anos.</li>
          </ul>
        </div>
      </div>

      <div class="pe-perdas" style="margin-top:1mm;"><b>Cálculo honesto:</b> ${esc(d.txt.comoCalculamos[0])} Fio B da Lei 14.300 descontado (${esc(d.txt.fioBRS)}/mês) e ele sobe todo ano. A conta não zera — a taxa mínima continua — mas cai muito.</div>

      <div class="pe-hero" style="margin-top:1mm;">
        <div class="tag">INVESTIMENTO • CHAVE NA MÃOS</div>
        <div class="linha-valor">
          ${d.txt.precoCheioRS && d.txt.descontoRS !== 'R$&nbsp;0,00' ? `<span class="riscado">${esc(d.txt.precoCheioRS)}</span>` : ''}
          <span class="valor">${esc(d.txt.precoFinalRS)}</span>
          ${d.txt.descontoBadge ? `<span class="badge-desc">${esc(d.txt.descontoBadge)}</span>` : ''}
        </div>
        ${d.txt.parcelasTxt ? `<div class="parcelas">${esc(d.txt.parcelasTxt)} • Prazo de instalação: até ${PRAZO_INSTALACAO_DIAS} dias após a aprovação da concessionária.</div>` : ''}
      </div>

      ${alertaInversorHtml(d)}

      <div class="pe-aceite" style="margin-top:2mm;">
        <strong style="font-size:9pt;color:${CORES_PROPOSTA.navy};">Aceite desta proposta — válido até ${esc(dataBR(d.dataValidade))} (${esc(d.validadeDias)} dias)</strong>
        <div class="mono">${esc(urlAceite || 'Link de aceite disponível com o seu consultor')}</div>
        <div class="qrbox">
          ${urlAceite ? qrAceiteSvg(urlAceite, 128) : ''}
          <div class="qrtexto">Aponte a câmera do celular para o QR Code ou acesse o link acima para aceitar a proposta digitalmente. O aceite é registrado com data/hora e entra imediatamente na fila de engenharia. Dúvidas? WhatsApp <b style="color:${CORES_PROPOSTA.navy};">${esc(CONTATO_ECOSOLAR.telefoneFormatado)}</b>.</div>
        </div>
      </div>

      <div class="pe-assina">
        <div class="campo"><b>${esc(d.clienteNome)}</b><span>Cliente contratante</span></div>
        <div class="campo"><b>${esc(d.consultorNome || 'Consultor Ecosolar')}</b><span>Ecosolar Energy</span></div>
      </div>
    </div>
    ${rodapeHtml(d, 2)}
  </div>`
}

function alertaInversorHtml(d: DadosV2): string {
  const a = d.alertaInversor
  if (!a?.estourado) return ''
  return `<div class="pe-somente-tela" style="margin-top:2mm;border:1.5px solid #b45309;background:#fef3c7;color:#7c2d12;border-radius:2mm;padding:2.5mm 3.5mm;font-size:8pt;line-height:1.5;">
    <strong>⚠ Atenção (uso interno — não impresso):</strong> a potência do kit (${esc(d.potenciaKwp)} kWp) corresponde a
    ${esc(Math.round(a.razaoPct))}% da potência dos inversores (limite recomendado: ${esc(Math.round(a.limitePct))}%).
    Revise o dimensionamento do inversor antes de enviar ao cliente.
  </div>`
}

/** HTML completo da proposta ENXUTA (2 folhas A4). */
export function generateProposalEnxutaHTML(
  data: ProposalPDFData,
  opts?: { urlBase?: string; linkPublico?: string },
): string {
  const linkPublico =
    opts?.linkPublico ||
    (data.token_publico ? `/proposta/${data.token_publico}` : `/proposta/${data.id || ''}`)
  const urlAceite = opts?.urlBase ? `${opts.urlBase}${linkPublico}` : linkPublico
  const d = proposalDataDePublica(data as never, {}, urlAceite)

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Proposta Comercial Nº ${esc(String(d.numero).slice(-6).toUpperCase())} — ${esc(d.clienteNome)} | Ecosolar Energy</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="${FONTS_PROPOSTA_LINK}" />
  <style>${CSS_ENXUTA}</style>
</head>
<body>
  <div class="prop-enxuta">
    ${folha1Html(d)}
    ${folha2Html(d, urlAceite)}
  </div>
</body>
</html>`
}
