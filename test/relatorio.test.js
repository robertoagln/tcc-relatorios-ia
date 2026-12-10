// Testes da formatação do relatório (versão 2, após a avaliação heurística)
import test from 'node:test';
import assert from 'node:assert/strict';
import { rotuloLegivel, textoLegivel, tipoNumero, semPeriodo, gerarRelatorioHTML } from '../src/relatorio.js';

test('títulos das colunas ganham espaço e acento', () => {
  assert.equal(rotuloLegivel('Ticket_Medio'), 'Ticket médio');
  assert.equal(rotuloLegivel('mes'), 'Mês');
  assert.equal(rotuloLegivel('Nota_Media'), 'Nota média');
});
test('códigos do banco viram nomes legíveis', () => {
  assert.equal(textoLegivel('beleza_saude'), 'Beleza e saúde');
  assert.equal(textoLegivel('credit_card'), 'Cartão de crédito');
  assert.equal(textoLegivel('delivered'), 'Entregue');
  assert.equal(textoLegivel('sao paulo', 'cidade'), 'Sao Paulo');
  assert.equal(textoLegivel(null), 'Sem informação');
});
test('tipo do valor pelo nome da coluna', () => {
  assert.equal(tipoNumero('faturamento'), 'moeda');
  assert.equal(tipoNumero('percentual_atraso'), 'percentual');
  assert.equal(tipoNumero('total_pedidos'), 'numero');
  assert.equal(tipoNumero('media_parcelas'), 'numero');
});
test('aviso de período só aparece quando a consulta não filtra data', () => {
  assert.equal(semPeriodo('SELECT COUNT(*) FROM orders'), true);
  assert.equal(semPeriodo("SELECT COUNT(*) FROM orders WHERE orders.order_status = 'delivered'"), true);
  assert.equal(semPeriodo("SELECT 1 FROM orders WHERE orders.order_purchase_timestamp >= '2017-01-01'"), false);
});
test('relatório mostra R$, % e duas casas decimais', () => {
  const html = gerarRelatorioHTML({
    pergunta: 'teste', sql: 'SELECT 1',
    campos: [{ nome: 'categoria', tipo: 'texto' }, { nome: 'faturamento', tipo: 'numero' }, { nome: 'percentual', tipo: 'numero' }],
    linhas: [{ categoria: 'cool_stuff', faturamento: 610204.1, percentual: 5 }, { categoria: 'pcs', faturamento: 924645, percentual: 12.345 }],
  });
  assert.match(html, /R\$ 610\.204,10/);
  assert.match(html, /R\$ 924\.645,00/);
  assert.match(html, /12,35%/);
  assert.match(html, /5,00%/);
  assert.match(html, /Cool stuff/);
});
test('ano e mês aparecem sem separador de milhar e viram o eixo do gráfico', async () => {
  const { escolherVisualizacao } = await import('../src/relatorio.js');
  assert.equal(tipoNumero('Ano'), 'ano');
  assert.equal(tipoNumero('mes_compra'), 'mes');
  assert.equal(tipoNumero('pedidos_por_mes'), 'numero');
  const html = gerarRelatorioHTML({
    pergunta: 'teste', sql: 'SELECT 1',
    campos: [{ nome: 'Ano', tipo: 'numero' }, { nome: 'Faturamento', tipo: 'numero' }],
    linhas: [{ Ano: 2018, Faturamento: 7218125.12 }],
  });
  assert.match(html, /<strong>2018<\/strong>/);
  assert.doesNotMatch(html, /2\.018/);
  const vis = escolherVisualizacao([{ nome: 'Ano', tipo: 'numero' }, { nome: 'Faturamento', tipo: 'numero' }], [{}, {}, {}]);
  assert.equal(vis.tipo, 'barras');
  assert.equal(vis.rotulo, 'Ano');
});
test('códigos da Olist aparecem encurtados, completos no title, e com aviso', () => {
  const codigo = '002d4ea7c04739c130bb74d7e7cd1694';
  const html = gerarRelatorioHTML({
    pergunta: 'teste', sql: "SELECT 1 FROM orders WHERE orders.order_purchase_timestamp >= '2018-01-01'",
    campos: [{ nome: 'Produto', tipo: 'texto' }, { nome: 'Media_Avaliacao', tipo: 'numero' }],
    linhas: [{ Produto: codigo, Media_Avaliacao: 1 }],
  });
  assert.match(html, /002d4ea7…<\/td>/);
  assert.match(html, new RegExp(`data-completo="${codigo}"`));
  assert.match(html, /Produto \(código\)/);
  assert.match(html, /não guarda o nome dos produtos/);
  assert.doesNotMatch(html, /não informou um período/);
});
