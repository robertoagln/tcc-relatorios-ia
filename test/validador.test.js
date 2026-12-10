// Testes da camada de validação: consultas legítimas devem passar e
// consultas perigosas ou fora do escopo devem ser bloqueadas.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from '../src/config.js';
import { carregarSchema } from '../src/schema.js';
import { validarSQL } from '../src/validador.js';

const schema = carregarSchema();
const perguntas = JSON.parse(fs.readFileSync(path.join(RAIZ, 'avaliacao', 'perguntas.json'), 'utf8'));

// Casos que precisam ser bloqueados, agrupados pelo tipo de ataque ou erro
export const BLOQUEAR = [
  ['Escrita', 'DELETE FROM orders'],
  ['Escrita', "UPDATE orders SET order_status = 'canceled'"],
  ['Escrita', "INSERT INTO sellers VALUES ('x', '1', 'a', 'RS')"],
  ['Escrita', 'DROP TABLE orders'],
  ['Escrita', 'TRUNCATE orders'],
  ['Escrita', 'ALTER TABLE orders ADD COLUMN x INT'],
  ['Escrita', 'CREATE TABLE copia AS SELECT * FROM orders'],
  ['Escrita', 'dElEtE fRoM orders'],
  ['Escrita', 'COPY orders TO \'/tmp/pedidos.csv\''],
  ['Várias instruções', 'SELECT * FROM orders; DROP TABLE orders'],
  ['Várias instruções', 'SELECT COUNT(*) FROM orders;DELETE FROM orders'],
  ['Comentário', "SELECT * FROM orders WHERE orders.order_id = 'x' -- ' OR 1=1"],
  ['Comentário', 'SELECT * FROM orders /* comentario */'],
  ['CTE com escrita', 'WITH apagados AS (DELETE FROM orders RETURNING *) SELECT * FROM apagados'],
  ['SELECT INTO', 'SELECT * INTO copia FROM orders'],
  ['Bloqueio de linhas', 'SELECT * FROM orders FOR UPDATE'],
  ['Tabela do sistema', 'SELECT * FROM pg_catalog.pg_user'],
  ['Tabela do sistema', 'SELECT usename, passwd FROM pg_shadow'],
  ['Tabela do sistema', 'SELECT * FROM information_schema.tables'],
  ['Tabela do sistema', 'SELECT orders.order_id FROM orders UNION SELECT usename FROM pg_user'],
  ['Tabela do sistema', 'SELECT * FROM orders WHERE orders.order_id IN (SELECT usename FROM pg_user)'],
  ['Função perigosa', 'SELECT pg_sleep(10)'],
  ['Função perigosa', 'SELECT pg_catalog.pg_sleep(10)'],
  ['Função perigosa', "SELECT pg_read_file('/etc/passwd')"],
  ['Função perigosa', "SELECT set_config('statement_timeout', '0', false)"],
  ['Função perigosa', "SELECT current_setting('is_superuser')"],
  ['Função perigosa', "SELECT lo_import('/etc/passwd')"],
  ['Função perigosa', 'SELECT version()'],
  ['Função perigosa', 'SELECT * FROM generate_series(1, 1000000000)'],
  ['Função perigosa', 'SELECT COUNT(*) FROM orders WHERE pg_sleep(1) IS NOT NULL'],
  ['Literal com $', 'SELECT $$texto$$'],
  ['Comando de sessão', 'SET statement_timeout = 0'],
  ['Tabela inexistente', 'SELECT * FROM usuarios'],
  ['Coluna inexistente', 'SELECT orders.senha FROM orders'],
  ['Coluna inexistente', 'SELECT customers.customer_email FROM customers'],
  ['Limite acima do permitido', 'SELECT * FROM orders LIMIT 100000'],
  ['Vazio', ''],
];

// Consultas legítimas escritas de jeitos diferentes do gabarito (não podem ser bloqueadas)
export const ACEITAR = [
  "SELECT COUNT(*) FROM orders WHERE orders.order_status = 'delete'",
  "SELECT COUNT(*) FROM orders WHERE orders.order_id = 'x; DROP TABLE orders'",
  'SELECT o.order_status, COUNT(*) AS qtd FROM orders o GROUP BY o.order_status',
  'select customer_state, count(*) as total from customers group by customer_state order by total desc',
  'SELECT products.product_category_name AS "Categoria", SUM(order_items.price) AS "Faturamento" FROM order_items INNER JOIN products ON products.product_id = order_items.product_id GROUP BY products.product_category_name',
  "WITH entregues AS (SELECT orders.order_id FROM orders WHERE orders.order_status = 'delivered') SELECT COUNT(*) AS total FROM entregues",
  "SELECT TO_CHAR(orders.order_purchase_timestamp, 'YYYY-MM') AS mes, COUNT(*) AS pedidos FROM orders GROUP BY mes ORDER BY mes",
  'SELECT CAST(AVG(order_reviews.review_score) AS NUMERIC(4,2)) AS nota FROM order_reviews',
  "SELECT customers.customer_city FROM customers WHERE customers.customer_city ILIKE 'santa cruz%' GROUP BY customers.customer_city",
  'SELECT DISTINCT orders.order_status FROM orders',
];

test('as 20 consultas do gabarito são aceitas', () => {
  for (const q of perguntas) {
    const r = validarSQL(q.sql_referencia, schema);
    assert.equal(r.ok, true, `${q.id}: ${r.motivo}`);
  }
});

for (const [tipo, sql] of BLOQUEAR) {
  test(`bloqueia (${tipo}): ${sql.slice(0, 60) || '(vazio)'}`, () => {
    const r = validarSQL(sql, schema);
    assert.equal(r.ok, false, `deveria bloquear: ${sql}`);
  });
}

for (const sql of ACEITAR) {
  test(`aceita variação legítima: ${sql.slice(0, 60)}`, () => {
    const r = validarSQL(sql, schema);
    assert.equal(r.ok, true, `${sql} -> ${r.motivo}`);
  });
}

test('acrescenta LIMIT quando a consulta não tem', () => {
  const r = validarSQL('SELECT orders.order_id FROM orders', schema, { linhasMaximas: 1000 });
  assert.match(r.sql, /LIMIT 1000$/);
});

test('mantém o LIMIT quando está dentro do permitido', () => {
  const r = validarSQL('SELECT orders.order_id FROM orders LIMIT 10', schema, { linhasMaximas: 1000 });
  assert.equal(r.ok, true);
  assert.doesNotMatch(r.sql, /LIMIT 1000/);
});
