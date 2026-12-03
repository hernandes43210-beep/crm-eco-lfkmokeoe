import type { ModeloProposta } from '@/services/configuracoes'

/**
 * Miniaturas esquemáticas (HTML/CSS puro, sem PDF nem imagens) da primeira
 * página de cada modelo de proposta comercial, exibidas no seletor de
 * /configuracoes para o vendedor ver como cada um sai antes de escolher.
 */

const NAVY = '#0B1E4A'
const AMARELO = '#FFC629'

function MiniaturaClassica() {
  return (
    <div
      aria-hidden="true"
      className="relative h-[132px] w-[93px] shrink-0 overflow-hidden rounded-[4px] border border-slate-300 shadow-sm"
      style={{ background: `linear-gradient(150deg,${NAVY} 0%,#123063 55%,${NAVY} 100%)` }}
    >
      {/* marca + selo */}
      <div className="flex items-center justify-between px-2 pt-2">
        <div className="flex items-baseline gap-[1px] leading-none">
          <span className="text-[6px] font-black text-white">ECO</span>
          <span className="text-[6px] font-black text-[#FFC629]">SOLAR</span>
        </div>
        <div
          className="rounded-full border px-1 py-[1px] text-[3.5px] font-bold tracking-[0.5px] text-[#FFC629]"
          style={{ borderColor: 'rgba(255,255,255,.35)' }}
        >
          PROPOSTA 2026
        </div>
      </div>

      {/* título simulado */}
      <div className="mt-3 space-y-[3px] px-2">
        <div className="h-[5px] w-[70%] rounded-full bg-white/95" />
        <div className="h-[5px] w-[48%] rounded-full bg-white/70" />
        <div className="h-[2.5px] w-[55%] rounded-full bg-[#C9D4EA]/70" />
      </div>

      {/* card do cliente */}
      <div className="mx-2 mt-3 rounded-[3px] border border-white/20 bg-white/10 p-[4px]">
        <div className="h-[2.5px] w-[38%] rounded-full bg-[#FFC629]" />
        <div className="mt-[3px] h-[3.5px] w-[70%] rounded-full bg-white/90" />
        <div className="mt-[2px] h-[2px] w-[50%] rounded-full bg-[#C9D4EA]/70" />
      </div>

      {/* KPIs */}
      <div className="absolute inset-x-2 bottom-2 grid grid-cols-2 gap-[3px]">
        <div className="rounded-[2px] border border-white/15 bg-white/10 px-[3px] py-[2px]">
          <div className="h-[2px] w-[60%] rounded-full bg-[#A9B8D8]/80" />
          <div className="mt-[2px] h-[3.5px] w-[75%] rounded-full bg-white/90" />
        </div>
        <div className="rounded-[2px] px-[3px] py-[2px]" style={{ background: NAVY }}>
          <div className="h-[2px] w-[60%] rounded-full bg-[#A9B8D8]/80" />
          <div className="mt-[2px] h-[3.5px] w-[75%] rounded-full bg-[#FFC629]" />
        </div>
        <div className="rounded-[2px] border border-white/15 bg-white/10 px-[3px] py-[2px]">
          <div className="h-[2px] w-[60%] rounded-full bg-[#A9B8D8]/80" />
          <div className="mt-[2px] h-[3.5px] w-[75%] rounded-full bg-white/90" />
        </div>
        <div className="rounded-[2px] border border-white/15 bg-white/10 px-[3px] py-[2px]">
          <div className="h-[2px] w-[60%] rounded-full bg-[#A9B8D8]/80" />
          <div className="mt-[2px] h-[3.5px] w-[75%] rounded-full bg-[#FFC629]" />
        </div>
      </div>
    </div>
  )
}

function MiniaturaEnxuta() {
  return (
    <div aria-hidden="true" className="relative h-[132px] w-[104px] shrink-0">
      {/* folha de trás (2 páginas) */}
      <div className="absolute right-0 top-[6px] h-[126px] w-[88px] rounded-[4px] border border-slate-300 bg-slate-100 shadow-sm" />
      {/* folha da frente */}
      <div className="absolute left-0 top-0 h-[132px] w-[92px] overflow-hidden rounded-[4px] border border-slate-300 bg-white shadow-sm">
        {/* cabeçalho navy */}
        <div
          className="flex h-[14px] items-center justify-between px-[5px]"
          style={{ background: NAVY }}
        >
          <div className="flex items-baseline gap-[1px] leading-none">
            <span className="text-[5px] font-black text-white">ECO</span>
            <span className="text-[5px] font-black text-[#FFC629]">SOLAR</span>
          </div>
          <div className="h-[2px] w-[22%] rounded-full bg-white/40" />
        </div>
        {/* bloco de texto */}
        <div className="space-y-[2.5px] px-[6px] pt-[6px]">
          <div className="h-[4px] w-[55%] rounded-full" style={{ background: NAVY }} />
          <div className="h-[2px] w-[85%] rounded-full bg-slate-300" />
          <div className="h-[2px] w-[65%] rounded-full bg-slate-300" />
        </div>
        {/* mini tabela do kit */}
        <div className="mx-[6px] mt-[6px] overflow-hidden rounded-[2px] border border-slate-200">
          <div
            className="flex h-[7px] items-center gap-[3px] px-[3px]"
            style={{ background: NAVY }}
          >
            <div className="h-[2px] w-[18%] rounded-full bg-white/70" />
            <div className="h-[2px] w-[30%] rounded-full bg-white/70" />
          </div>
          <div className="space-y-[2.5px] px-[3px] py-[3px]">
            <div className="h-[2px] w-[70%] rounded-full bg-slate-300" />
            <div className="h-[2px] w-[55%] rounded-full bg-slate-300" />
            <div className="h-[2px] w-[62%] rounded-full bg-slate-300" />
          </div>
        </div>
        {/* economia + aceite com QR */}
        <div className="absolute inset-x-[6px] bottom-[6px] flex items-end justify-between">
          <div className="space-y-[2.5px]">
            <div className="h-[2px] w-[36px] rounded-full bg-slate-300" />
            <div className="h-[4.5px] w-[42px] rounded-full bg-emerald-600/85" />
          </div>
          <div
            className="grid h-[16px] w-[16px] grid-cols-3 gap-[1px] rounded-[2px] bg-white p-[1.5px]"
            style={{ border: `1px solid ${NAVY}` }}
          >
            {Array.from({ length: 9 }).map((_, i) => (
              <div
                key={i}
                className="rounded-[0.5px]"
                style={{ background: i % 2 === 0 ? NAVY : 'transparent' }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function MiniaturaStory() {
  return (
    <div aria-hidden="true" className="flex shrink-0 items-end gap-[5px]" style={{ height: 132 }}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="relative flex flex-col overflow-hidden rounded-[7px] border shadow-sm"
          style={{
            width: 46,
            height: 88,
            borderColor: i === 1 ? 'rgba(255,198,41,.9)' : 'rgba(255,255,255,.2)',
            background: 'linear-gradient(180deg,#0D2340 0%,#0A192F 55%,#071324 100%)',
          }}
        >
          {/* barras de progresso do story */}
          <div className="flex gap-[2px] px-[4px] pt-[4px]">
            {[0, 1, 2].map((j) => (
              <div
                key={j}
                className="h-[2px] flex-1 rounded-full"
                style={{ background: j <= i ? AMARELO : 'rgba(255,255,255,.25)' }}
              />
            ))}
          </div>
          {/* conteúdo simulado */}
          <div className="flex-1 space-y-[3px] px-[5px] pt-[7px]">
            <div className="h-[2px] w-[55%] rounded-full bg-[#FFC629]/90" />
            <div className="h-[4px] w-[80%] rounded-full bg-white/85" />
            <div className="h-[2px] w-[65%] rounded-full bg-white/40" />
            <div className="mt-[5px] h-[16px] rounded-[3px] border border-[#FFC629]/50 bg-white/10" />
          </div>
          {/* CTA */}
          <div className="px-[5px] pb-[5px]">
            <div
              className="h-[8px] rounded-full"
              style={{ background: i === 1 ? AMARELO : 'rgba(255,198,41,.55)' }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

export function MiniaturaModeloProposta({ modelo }: { modelo: ModeloProposta }) {
  if (modelo === 'enxuta') return <MiniaturaEnxuta />
  if (modelo === 'story') return <MiniaturaStory />
  return <MiniaturaClassica />
}
