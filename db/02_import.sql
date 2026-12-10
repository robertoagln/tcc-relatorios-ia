\connect olist
\set dir :dir
\copy customers FROM PROGRAM 'cat ' || :'dir' || '/olist_customers_dataset.csv' CSV HEADER
