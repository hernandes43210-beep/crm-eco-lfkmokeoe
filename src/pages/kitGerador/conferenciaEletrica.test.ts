import { describe, it, expect } from 'vitest'
import {
  conferirKit,
  infoInversor,
  maxModulosPorString,
  dividirStrings,
  stringBoxParaStrings,
  vocPainel,
} from './conferenciaEletrica'
import type { PainelItemForm, InversorItemForm } from './formTipos'

const ronma = (qtd: number): PainelItemForm => ({
  id: 'p',
  modo: 'catalogo',
  marca: 'RONMA SOLAR',
  modelo: 'MFRB-0.3-BF-132-620W',
  potenciaW: 620,
  areaM2: 2.79,
  qtd,
})
const huawei = (modelo: string, kw: number, qtd: number): InversorItemForm => ({
  id: 'i',
  modo: 'catalogo',
  marca: 'HUAWEI',
  modelo,
  potenciaKw: kw,
  tipo: 'Monofásico',
  qtd,
})

describe('tabelas', () => {
  it('reconhece MPPT dos Huawei e Sungrow', () => {
    expect(infoInversor('HUAWEI', 'SUN2000-7.5K-LC0')?.mppt).toBe(3)
    expect(infoInversor('HUAWEI', 'SUN2000-5KTL-L1')?.mppt).toBe(2)
    expect(infoInversor('Sungrow', 'SG3.0RS-L')?.mppt).toBe(1)
    expect(infoInversor('Sungrow', 'SG10RS-L2')?.mppt).toBe(3)
    expect(infoInversor('Growatt', 'MIN 5000TL-X2')).toBeNull()
  })
  it('Ronma 620 W aceita no máximo 11 módulos por string em 600 V', () => {
    expect(vocPainel('RONMA SOLAR', 'MFRB-0.3-BF-132-620W').voc).toBe(49.6)
    expect(maxModulosPorString(49.6, 600)).toBe(11)
  })
  it('divide strings por igual e escolhe a string box', () => {
    expect(dividirStrings(17, 2)).toEqual([9, 8])
    expect(stringBoxParaStrings(1)).toBe('1E/1S')
    expect(stringBoxParaStrings(2)).toBe('1-2E/2S')
    expect(stringBoxParaStrings(3)).toBe('3E/3S')
    expect(stringBoxParaStrings(4)).toBeNull()
  })
})

describe('conferirKit', () => {
  it('Agro Paraíso: 32 Ronma + 2× 7,5K-LC0 → 8+8 em cada, 2× 1-2E/2S', () => {
    const r = conferirKit({
      paineis: [ronma(32)],
      inversores: [huawei('SUN2000-7.5K-LC0', 7.5, 2)],
      ligacao: 'Monofásica',
      consumoKwhMes: 2200,
      geracaoMensal: 2142.72,
      relacao: 19.84 / 15,
    })
    expect(r.unidades.map((u) => u.strings)).toEqual([
      [8, 8],
      [8, 8],
    ])
    expect(r.stringBoxes).toEqual({ '1-2E/2S': 2 })
    expect(r.checks.some((c) => c.nivel === 'erro')).toBe(false)
  })

  it('aponta erro quando há strings demais para os MPPT', () => {
    const r = conferirKit({
      paineis: [ronma(32)],
      inversores: [huawei('SUN2000-6KTL-L1', 6, 1)],
      ligacao: 'Monofásica',
      consumoKwhMes: 0,
      geracaoMensal: 0,
      relacao: null,
    })
    expect(r.unidades[0].strings.length).toBe(3)
    expect(r.checks[0].nivel).toBe('erro')
  })

  it('microinversor Sungrow S2500: 8 micros × 4 entradas = 32 módulos, sem string box', () => {
    const micro: InversorItemForm = {
      ...huawei('S2500 (MINVSG-MO-220V-2.5KW)', 2.5, 8),
      marca: 'SUNGROW',
      tipo: 'Microinversor',
    }
    const r = conferirKit({
      paineis: [ronma(32)],
      inversores: [micro],
      ligacao: 'Monofásica',
      consumoKwhMes: 2200,
      geracaoMensal: 2142.72,
      relacao: 19.84 / 20,
    })
    expect(r.soMicro).toBe(true)
    expect(r.stringBoxes).toEqual({})
    expect(r.checks.some((c) => c.nivel === 'erro')).toBe(false)
    expect(r.checks[0].texto).toMatch(/8 × 4 entradas = 32 módulos/)
  })

  it('microinversor com módulos demais é erro e sugere a quantidade certa', () => {
    const micro: InversorItemForm = {
      ...huawei('S2500', 2.5, 6),
      marca: 'SUNGROW',
      tipo: 'Microinversor',
    }
    const r = conferirKit({
      paineis: [ronma(32)],
      inversores: [micro],
      ligacao: 'Monofásica',
      consumoKwhMes: 0,
      geracaoMensal: 0,
      relacao: null,
    })
    expect(r.checks[0].nivel).toBe('erro')
    expect(r.checks[0].texto).toMatch(/Use 8 micros/)
  })

  it('cliente monofásico com inversor trifásico é erro', () => {
    const inv = { ...huawei('SUN2000-10KTL-M1', 10, 1), tipo: 'Trifásico' as const }
    const r = conferirKit({
      paineis: [ronma(16)],
      inversores: [inv],
      ligacao: 'Monofásica',
      consumoKwhMes: 0,
      geracaoMensal: 0,
      relacao: null,
    })
    expect(r.checks.some((c) => c.nivel === 'erro' && /trifásico/.test(c.texto))).toBe(true)
  })
})
