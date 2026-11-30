// 0093: campos de frete e cartão de crédito da distribuidora na coleção kit_gerados.
// Todos opcionais: frete/taxa_cartao_pct/parcelas_cartao/valor_taxa_cartao (number) e
// usar_cartao (bool, padrão false). O custo continua guardando só o custo do kit
// (produtos + frete); a taxa do cartão fica em valor_taxa_cartao.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('kit_gerados')
    const campos = [
      ['frete', new NumberField({ name: 'frete' })],
      ['taxa_cartao_pct', new NumberField({ name: 'taxa_cartao_pct' })],
      ['parcelas_cartao', new NumberField({ name: 'parcelas_cartao' })],
      ['valor_taxa_cartao', new NumberField({ name: 'valor_taxa_cartao' })],
      ['usar_cartao', new BoolField({ name: 'usar_cartao' })],
    ]
    let mudou = false
    for (let i = 0; i < campos.length; i++) {
      if (!col.fields.getByName(campos[i][0])) {
        col.fields.add(campos[i][1])
        mudou = true
      }
    }
    if (mudou) app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('kit_gerados')
    let mudou = false
    for (const nome of [
      'frete',
      'taxa_cartao_pct',
      'parcelas_cartao',
      'valor_taxa_cartao',
      'usar_cartao',
    ]) {
      if (col.fields.getByName(nome)) {
        col.fields.removeByName(nome)
        mudou = true
      }
    }
    if (mudou) app.save(col)
  },
)
