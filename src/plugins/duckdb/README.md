# duckdb — runs SQL against the session's database

`duckdb` runs one SQL statement and answers with the rows. The database belongs to the
session. It starts empty, the calls create its tables, and later calls read them.
An attached file is what survives, and you attach one in SQL with `attach` or write one
with `copy … to`.

The SQL runs as written, so there is no query builder and no table loader. A file becomes a
table with `create table sales as select * from read_csv_auto('data/sales.csv')`, the same
with `read_parquet` and `read_json_auto`, and the tables that exist are listed with
`select table_name, estimated_size from duckdb_tables()`, which also lists tables that came
from an `attach` or a `copy`. Statements separated by `;` run in order, and the answer
carries the first result set the batch produced.

The answer gives the row count the query produced and the number of rows it carries, so
`40 of 9812 rows` reads as a cut. The log draws the rows as a grid in the same text the
model receives: numbers line up on one edge of their column and words on the other, so a
column reads as a column, and a `NULL` stays a `NULL`. A failed statement draws the
database's own message under the call that ran it.

Use it for tabular work: counting, joining, aggregating, reshaping. Read a file with SQL
where it is, and put the aggregate in the SQL when you need a figure, because the row
figure in the answer is a cut. Raise `max_rows` when you need more rows. A statement that
writes changes the data, and `attach` and `copy … to`
write to disk.
