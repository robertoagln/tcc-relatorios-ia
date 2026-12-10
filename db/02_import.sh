#!/bin/bash
# Importa os CSVs da Olist. Uso: ./02_import.sh /caminho/dos/csv
set -e
D="${1:-/var/tmp/olist}"
P="psql -v ON_ERROR_STOP=1 -d olist"
$P -c "\copy customers FROM '$D/olist_customers_dataset.csv' CSV HEADER"
$P -c "\copy sellers FROM '$D/olist_sellers_dataset.csv' CSV HEADER"
$P -c "\copy category_translation FROM '$D/product_category_name_translation.csv' CSV HEADER"
$P -c "\copy products FROM '$D/olist_products_dataset.csv' CSV HEADER"
$P -c "\copy orders FROM '$D/olist_orders_dataset.csv' CSV HEADER"
$P -c "\copy order_items FROM '$D/olist_order_items_dataset.csv' CSV HEADER"
$P -c "\copy order_payments FROM '$D/olist_order_payments_dataset.csv' CSV HEADER"
$P -c "\copy order_reviews FROM '$D/olist_order_reviews_dataset.csv' CSV HEADER"
