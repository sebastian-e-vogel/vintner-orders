# Saved requests: keyset pagination (#94)

Database `vintner_perf` (scale seed, 20,000 order requests). API built and run on the host (Apple M1). Before numbers are the baseline run (`baseline.md`, Q7, Q8); the data is the same.

## What changed

`GET /order-requests?cursor=&limit=` returns one page ordered `created_at DESC, id DESC`. `limit` is 1 to 100 (default 50). `cursor` is the id of the last request of the previous page; `nextCursor` is null on the last page. New index `IDX_order_request_created_at_id` on `order_request (created_at, id)`, scanned backward for newest first (migration `OrderRequestKeysetIndex`). The page asks for `limit + 1` rows to know if there is a next page, and the lines are loaded only for the ids on the page.

## Response and timing (curl, third run)

| | Before | After (limit=100) | After (limit=50) |
| --- | --- | --- | --- |
| Size | 21,673,886 bytes | 109,941 bytes | 52,539 bytes |
| Time | 0.87 s | 0.014 s | 0.013 s |

## EXPLAIN ANALYZE

| Query | Before | After |
| --- | --- | --- |
| Q7 (requests with customer and rep) | Seq scan + sort of 20,000 rows spilling 6.7 MB to disk, 90 ms | `Index Scan Backward using IDX_order_request_created_at_id` + Limit, no Sort node, 101 rows. First page 8.5 ms (cold; 15.8 ms on a re-run right after the index was rebuilt), page at offset 10,000 with the cursor 3.5 to 5.5 ms. Cursor lookup is a primary key `InitPlan`. |
| Q8 (lines with wine) | `IN` of 20,000 parameters, 52 ms planning, sort spilling 10 MB, 180 ms | `IN` of 100 ids, bitmap scan on `(request_id, wine_id)` index, 355 rows, 22 ms, planning 0.8 ms |

## k6 (`pnpm bench`, `GET /order-requests`, 10 VUs, 30 s steady, default limit 50)

| | req/s | p50 ms | p95 ms | p99 ms |
| --- | --- | --- | --- | --- |
| Before | 1.4 | 6852.7 | 8332.3 | 10982.0 |
| After | 398.2 | 21.0 | 40.9 | 70.2 |

Error rate 0% (11,946 requests). Other endpoints in the same run are unchanged.
