// 0096: campo itens_avulsos (JSON) na coleção kit_gerados — produtos vendidos
// avulsos, fora do kit (lista de { nome, qtd, custo_unitario }). O custo total
// desses itens soma ao custo do kit nos cálculos do montador e da proposta.
// Idempotente: só adiciona se o campo não existir.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('kit_gerados')
    if (!col.fields.getByName('itens_avulsos')) {
      col.fields.add(new JSONField({ name: 'itens_avulsos', maxSize: 2000000 }))
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('kit_gerados')
    if (col.fields.getByName('itens_avulsos')) {
      col.fields.removeByName('itens_avulsos')
      app.save(col)
    }
  },
)
