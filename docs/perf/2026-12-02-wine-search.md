# Wine search: filters and keyset pagination (#95)

Database `vintner_perf` (scale seed, 20,000 wines). API built and run on the host (Apple M1). Before and after are two `pnpm bench` runs on the same data; the before run used the previous `develop` build, the after run this branch.

## What changed

`GET /wines?q=&producer=&sku=&cursor=&limit=` returns `{ items, nextCursor }`, ordered `producer, name, vintage NULLS LAST, id`. `q` is a case- and accent-insensitive substring match on name and SKU (at least 3 characters). `producer` and `sku` are exact. `limit` is 1 to 100 (default 50). `cursor` is the id of the last wine of the previous page.

Migration `WineSearchIndexes`:

- `IDX_wine_producer_name_vintage_id` on `wine (producer, name, vintage, id)`: serves the order and the keyset.
- `IDX_wine_name_trgm` and `IDX_wine_sku_trgm`: GIN `gin_trgm_ops` on `immutable_unaccent(name)` and `immutable_unaccent(sku)`.
- `immutable_unaccent(text)`: an IMMUTABLE wrapper over `unaccent`, which Postgres only marks STABLE, so it can be indexed.

The keyset condition uses `(producer, name) >= (cursor producer, cursor name)` as the index start, plus an exact filter that handles a NULL vintage (NULL sorts after every vintage).

Visible change: the order was `name, vintage, size_ml, sku`; it is now by producer first.

## Response and timing (curl, third run)

| | Before (full list) | After, limit=100 | After, limit=50 (default) |
| --- | --- | --- | --- |
| Size | 3,720,001 bytes | 18,471 bytes | 9,291 bytes |
| Time | 0.11 s | 0.003 s | 0.003 s |

## EXPLAIN (ANALYZE, BUFFERS)

Before: seq scan plans on the same data (the q rows force a seq scan, as no index existed). After: the migration applied.

| Query | Before | After |
| --- | --- | --- |
| Browse, first page (LIMIT 51) | Seq scan + top-N sort of 20,000 rows, 311 buffers, 6.1 ms | `Index Scan using IDX_wine_producer_name_vintage_id`, no Sort, 54 buffers, 0.09 ms |
| Browse, page with a cursor (vintage not null) | Seq scan + sort of 9,999 rows, 308 buffers, 5.8 ms | Index Scan, `Index Cond` on `(producer, name)`, 55 buffers, 0.09 ms |
| `producer=` exact | Seq scan + sort, 1.3 ms | Index Scan on `producer`, no Sort, 0.06 ms |
| `sku=` exact | Index Scan on the unique SKU index, 0.05 ms | same, 0.05 ms |
| `q=rosso` (1,592 matches) | Seq scan, 47.7 ms | walks the order index and stops after 51 matches, 726 buffers, 4.0 ms |
| `q=Vieille Vigne Tempr` (no match) | Seq scan, 52.3 ms | BitmapOr of the name and SKU trigram indexes, 1.4 ms |
| `q=perf-0123` (SKU fragment, 10 matches) | Seq scan, 48.9 ms | Bitmap scan on `IDX_wine_sku_trgm`, 0.35 ms |
| `producer=` + `q=rosso` | Seq scan, 1.8 ms | BitmapAnd of the producer index and the trigram indexes, 0.32 ms |
| Old `GET /wines` (every row, sorted) | Seq scan + sort, 54.7 ms | not used by the API any more |

The before numbers for `q` come from the same query with index and bitmap scans disabled for the session (the trigram indexes did not exist yet, and `unaccent` was not installed on the perf database before the migration).

## k6 (`pnpm bench`, `GET /wines`, 10 VUs, 30 s steady, default limit 50)

| | req/s | p50 ms | p95 ms | p99 ms |
| --- | --- | --- | --- | --- |
| Before | 17.6 | 547.3 | 755.3 | 843.6 |
| After | 4059.6 | 2.1 | 4.1 | 6.1 |

Error rate 0% in both runs. The bench setup now reads wine ids page by page (`limit=100`), because `/wines` is paged. Other endpoints also differ between the two runs; that is not part of this change and was not investigated. The before run started with 20,000 saved order requests, the after run with 22,000 (no reseed in between).
