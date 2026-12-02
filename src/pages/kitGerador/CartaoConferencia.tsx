// Cartão de conferência elétrica (strings × MPPT, string box, ligação, overload e geração)
import { CheckCircle2, AlertTriangle, XCircle, ShieldCheck } from 'lucide-react'
import type { ResultadoConferencia } from './conferenciaEletrica'

const ICONE = {
  ok: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />,
  aviso: <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />,
  erro: <XCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />,
}

export function CartaoConferencia({ resultado }: { resultado: ResultadoConferencia }) {
  if (resultado.checks.length === 0) return null
  const temErro = resultado.checks.some((c) => c.nivel === 'erro')
  return (
    <div
      className={`rounded-[10px] border p-3 space-y-1.5 ${
        temErro ? 'border-red-200 bg-red-50/60' : 'border-[#dfe5f0] bg-[#f8fafc]'
      }`}
    >
      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0b1f4d]">
        <ShieldCheck className="h-4 w-4 text-[#0b1f4d]" aria-hidden="true" />
        Conferência elétrica
      </div>
      {resultado.checks.map((c, i) => (
        <div key={i} className="flex items-start gap-2 text-xs text-[#3c4a63]">
          {ICONE[c.nivel]}
          <span>{c.texto}</span>
        </div>
      ))}
    </div>
  )
}
