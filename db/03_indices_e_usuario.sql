\connect olist
-- Indices nas chaves estrangeiras e datas mais usadas nas perguntas
CREATE INDEX idx_orders_customer ON orders (customer_id);
CREATE INDEX idx_orders_purchase ON orders (order_purchase_timestamp);
CREATE INDEX idx_order_items_product ON order_items (product_id);
CREATE INDEX idx_order_items_seller ON order_items (seller_id);
CREATE INDEX idx_order_reviews_order ON order_reviews (order_id);
CREATE INDEX idx_customers_unique ON customers (customer_unique_id);
ANALYZE;

-- Usuario usado pelo sistema: somente leitura (principio do menor privilegio)
DROP ROLE IF EXISTS relatorios_leitura;
CREATE ROLE relatorios_leitura LOGIN PASSWORD 'troque_esta_senha';
REVOKE ALL ON DATABASE olist FROM PUBLIC;
GRANT CONNECT ON DATABASE olist TO relatorios_leitura;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO relatorios_leitura;
GRANT SELECT ON customers, sellers, category_translation, products, orders, order_items, order_payments, order_reviews TO relatorios_leitura;
-- Limites aplicados a todas as sessoes desse usuario
ALTER ROLE relatorios_leitura SET statement_timeout = '5s';
ALTER ROLE relatorios_leitura SET default_transaction_read_only = on;
