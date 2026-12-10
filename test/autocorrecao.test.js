// Testes da autocorreção (versão 2): o motivo da recusa volta ao modelo uma vez
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { carregarSchema } from '../src/schema.js';
import { responderPergunta } from '../src/pipeline.js';
import { encerrar } from '../src/executor.js';

const schema = carregarSchema();
function llmFalso(respostas) {
  const prompts = [];
  return { nome: 'falso', prompts, gerar: async (p) => { prompts.push(p); return '```sql\n' + respostas[Math.min(prompts.length - 1, respostas.length - 1)] + '\n```'; } };
}
after(() => encerrar());

test('consulta com coluna inexistente é corrigida na segunda tentativa', async () => {
  const llm = llmFalso(['SELECT COUNT(orders.id_pedido) AS Pedidos FROM orders', 'SELECT COUNT(orders.order_id) AS Pedidos FROM orders']);
  const r = await responderPergunta('Quantos pedidos?', { schema, llm, versao: 2, gerarHTML: false });
  assert.equal(r.ok, true);
  assert.equal(r.correcoes, 1);
  assert.equal(llm.prompts.length, 2);
  assert.match(llm.prompts[1], /Motivo:/);
});

test('na versão 1 não há autocorreção', async () => {
  const llm = llmFalso(['SELECT COUNT(orders.id_pedido) AS Pedidos FROM orders', 'SELECT COUNT(orders.order_id) AS Pedidos FROM orders']);
  const r = await responderPergunta('Quantos pedidos?', { schema, llm, versao: 1, gerarHTML: false });
  assert.equal(r.ok, false);
  assert.equal(r.etapa, 'validacao');
  assert.equal(llm.prompts.length, 1);
});

test('autocorreção acontece no máximo uma vez e o DELETE continua bloqueado', async () => {
  const llm = llmFalso(['DELETE FROM orders']);
  const r = await responderPergunta('Apague os pedidos', { schema, llm, versao: 2, gerarHTML: false });
  assert.equal(r.ok, false);
  assert.equal(r.etapa, 'validacao');
  assert.equal(llm.prompts.length, 2);
});
