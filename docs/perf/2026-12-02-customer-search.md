# Customer search and GET /customers/:id (#97)

Database `vintner_perf` (scale seed, 5,000 customers). API built and run on the host (Apple M1). The data is the same as in `baseline.md`, so the before numbers come from the baseline run (Q2 and the k6 row for `GET /customers`).

## What changed

`GET /customers?q=&limit=` returns at most `limit` customers (default 20, max 50) ordered by `name, id`. `q` (3+ characters after trimming) matches name or contact name, ignoring case and accents: `unaccent(col) ILIKE unaccent('%q%')`. `GET /customers/:id` returns one customer. The only migration enables the `unaccent` extension. There is no new index.

## Response and timing (curl, third run)

| Request | Size | Time |
| --- | --- | --- |
| Before: `GET /customers` (all) | 839 KB | 10 ms in Postgres, k6 p50 138 ms |
| After: `GET /customers?limit=20` (same as no `limit`) | 3.3 KB | 4.3 ms |
| After: `GET /customers?limit=50` (what the order form asks for now) | 8.2 KB | 3.6 ms |
| After: `GET /customers?q=rivage 323` (2 matches) | 338 B | 12 ms |
| After: `GET /customers?q=zzzq` (no match) | 2 B | 11 ms |

## k6, `GET /customers` (10 VUs, 30 s)

The harness requests `/customers` with no parameters, so after the change it measures the 20-customer response.

| | req/s | p50 ms | p95 ms | p99 ms |
| --- | --- | --- | --- | --- |
| Before (baseline) | 70.3 | 137.7 | 202.4 | 240.4 |
| After | 3516.8 | 2.5 | 4.4 | 6.7 |

The k6 setup used to read all customers from `/customers` to find the two fixed customers. It now reads `/customers?limit=50` for the ids to save with and checks the heavy and light customers with `GET /customers/:id`.

## EXPLAIN (ANALYZE, BUFFERS), third run

| Query | Plan | Execution |
| --- | --- | --- |
| Before, Q2: all customers, sorted | Seq Scan + quicksort of 5,000 rows | 10.5 ms |
| No `q`, `LIMIT 20` | Seq Scan (5,000 rows) + top-N heapsort | 1.05 ms |
| `q=rivage 323` (2 matches) | Seq Scan, filter removes 4,998 rows, Sort | 8.4 ms |
| `q=rivage` (504 matches), `LIMIT 20` | Seq Scan, top-N heapsort | 7.7 ms |
| `q=zzzq` (no match, worst case) | Seq Scan, filter removes 5,000 rows | 8.0 ms |

All plans read 77 buffers from cache (`shared hit`).

## Index decision

No index. The worst case, a `q` that matches nothing, scans all 5,000 rows in about 8 ms. That is the same order as the old full list, and about 0.0016 ms per row, almost all of it the `unaccent` calls. The 5,000 customers are small, and the combobox sends a request only after 3 characters. A trigram index on `immutable_unaccent(name)` would need `pg_trgm` and the function from the wine search; add it later if the customer table grows by a lot (roughly 10x, where the scan would pass 80 ms). That is a separate decision.
