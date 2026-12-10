-- Base Olist (Brazilian E-Commerce Public Dataset by Olist)
-- Nomes de tabela simplificados; colunas mantidas como no dataset original.

DROP DATABASE IF EXISTS olist;
CREATE DATABASE olist ENCODING 'UTF8' TEMPLATE template0;
\connect olist

CREATE TABLE customers (
customer_id CHAR(32) PRIMARY KEY,
customer_unique_id CHAR(32) NOT NULL,
customer_zip_code_prefix VARCHAR(5),
customer_city VARCHAR(60),
customer_state CHAR(2)
);

CREATE TABLE sellers (
seller_id CHAR(32) PRIMARY KEY,
seller_zip_code_prefix VARCHAR(5),
seller_city VARCHAR(60),
seller_state CHAR(2)
);

CREATE TABLE category_translation (
product_category_name VARCHAR(60) PRIMARY KEY,
product_category_name_english VARCHAR(60)
);

CREATE TABLE products (
product_id CHAR(32) PRIMARY KEY,
product_category_name VARCHAR(60),
product_name_lenght INTEGER,
product_description_lenght INTEGER,
product_photos_qty INTEGER,
product_weight_g INTEGER,
product_length_cm INTEGER,
product_height_cm INTEGER,
product_width_cm INTEGER
);

CREATE TABLE orders (
order_id CHAR(32) PRIMARY KEY,
customer_id CHAR(32) NOT NULL REFERENCES customers (customer_id),
order_status VARCHAR(20) NOT NULL,
order_purchase_timestamp TIMESTAMP NOT NULL,
order_approved_at TIMESTAMP,
order_delivered_carrier_date TIMESTAMP,
order_delivered_customer_date TIMESTAMP,
order_estimated_delivery_date TIMESTAMP
);

CREATE TABLE order_items (
order_id CHAR(32) NOT NULL REFERENCES orders (order_id),
order_item_id INTEGER NOT NULL,
product_id CHAR(32) NOT NULL REFERENCES products (product_id),
seller_id CHAR(32) NOT NULL REFERENCES sellers (seller_id),
shipping_limit_date TIMESTAMP,
price NUMERIC(10,2) NOT NULL,
freight_value NUMERIC(10,2) NOT NULL,
PRIMARY KEY (order_id, order_item_id)
);

CREATE TABLE order_payments (
order_id CHAR(32) NOT NULL REFERENCES orders (order_id),
payment_sequential INTEGER NOT NULL,
payment_type VARCHAR(20) NOT NULL,
payment_installments INTEGER,
payment_value NUMERIC(10,2) NOT NULL,
PRIMARY KEY (order_id, payment_sequential)
);

-- review_id se repete no dataset original (a mesma avaliacao ligada a mais de um pedido),
-- por isso a chave e composta.
CREATE TABLE order_reviews (
review_id CHAR(32) NOT NULL,
order_id CHAR(32) NOT NULL REFERENCES orders (order_id),
review_score SMALLINT NOT NULL,
review_comment_title TEXT,
review_comment_message TEXT,
review_creation_date TIMESTAMP,
review_answer_timestamp TIMESTAMP,
PRIMARY KEY (review_id, order_id)
);
