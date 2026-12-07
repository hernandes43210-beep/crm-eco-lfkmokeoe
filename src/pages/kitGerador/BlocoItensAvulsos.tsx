// Cartão "Itens avulsos" do Gerador de Kit — produtos soltos vendidos fora do kit padrão
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Plus, Trash2 } from 'lucide-react'
import { novoItemAvulso, type ItemAvulsoForm } from '@/lib/itensAvulsos'
import { InputNum } from './formControles'

export function BlocoItensAvulsos({
  linhas,
  onChangeLinhas,
}: {
  linhas: ItemAvulsoForm[]
  onChangeLinhas: (novas: ItemAvulsoForm[]) => void
}) {
  const atualizar = (idx: number, parcial: Partial<ItemAvulsoForm>) => {
    const novas = [...linhas]
    novas[idx] = { ...novas[idx], ...parcial }
    onChangeLinhas(novas)
  }

  const remover = (idx: number) => {
    onChangeLinhas(linhas.filter((_, i) => i !== idx))
  }

  if (linhas.length === 0) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onChangeLinhas([novoItemAvulso()])}
        className="border-[#0b1f4d] text-[#0b1f4d] text-xs"
      >
        <Plus className="h-3.5 w-3.5 mr-1" />
        Adicionar item avulso
      </Button>
    )
  }

  return (
    <div className="space-y-2">
      <div className="hidden sm:grid grid-cols-[1fr_80px_130px_36px] gap-2 px-1">
        <Label className="text-[11px] text-[#8a94a8]">Produto</Label>
        <Label className="text-[11px] text-[#8a94a8]">Qtd.</Label>
        <Label className="text-[11px] text-[#8a94a8]">Custo unit. (R$)</Label>
        <span />
      </div>

      {linhas.map((item, idx) => (
        <div key={item.id} className="grid grid-cols-1 sm:grid-cols-[1fr_80px_130px_36px] gap-2">
          <div className="sm:col-span-4 sm:hidden">
            <Label className="text-[11px]">Item avulso {idx + 1}</Label>
          </div>
          <Input
            aria-label={`Nome do item avulso ${idx + 1}`}
            placeholder="Ex.: Suporte adicional, Caixa de passagem..."
            value={item.nome}
            onChange={(e) => atualizar(idx, { nome: e.target.value })}
            className="h-8 text-xs bg-white"
          />
          <InputNum
            valor={Number(item.qtd) || 0}
            onChange={(v) => atualizar(idx, { qtd: v })}
            className="h-8 text-xs bg-white"
            min={0}
          />
          <InputNum
            valor={Number(item.custoUnitario) || 0}
            onChange={(v) => atualizar(idx, { custoUnitario: v })}
            className="h-8 text-xs bg-white"
            min={0}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Remover item avulso ${idx + 1}`}
            onClick={() => remover(idx)}
            className="h-8 w-8 p-0 text-[#c0392b] hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onChangeLinhas([...linhas, novoItemAvulso()])}
        className="border-[#0b1f4d] text-[#0b1f4d] text-xs"
      >
        <Plus className="h-3.5 w-3.5 mr-1" />
        Adicionar item avulso
      </Button>
    </div>
  )
}
