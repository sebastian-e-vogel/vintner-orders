# OFFSET vs keyset pagination at depth (#132)

Database `vintner_perf` (scale seed, 20,000 wines, 20,000 order requests), PostgreSQL 18.7 in Docker, Apple M1. The queries are in `queries.sql` (Q11 to Q14). Nothing was changed in the API: OFFSET is measured in SQL only.

## How

- One page of 50 rows (`LIMIT 51`) at depths 0, 1,000, 10,000 and 19,000, `EXPLAIN (ANALYZE, BUFFERS)` through psql.
- Every number is the third run of the same statement in one session (warm cache). Planning time was 0.02 to 0.2 ms everywhere and is left out.
- Same `ORDER BY` as the endpoints. Saved requests: `created_at DESC, id DESC` with the customer and sales rep joins. Wines (browse, no filters): `producer, name, vintage NULLS LAST, id`.
- OFFSET form: `OFFSET <depth> LIMIT 51`.
- Keyset form: the endpoint's own condition. The cursor is the row just before the page (row `depth - 1` in the order); depth 0 has no cursor, so its keyset query is the first page.
- Saved requests: the cursor lookup is the subselect `(SELECT created_at, id FROM order_request WHERE id = ...)` inside the timed query, as the endpoint does it (a primary key `InitPlan`, 3 buffers). Wines: the service reads the cursor row in a separate query, so that lookup is not in the timings; its values are literals.
- Cursors are literals, not bind parameters as in the app.
- Row counts were 20,000 order requests and 20,000 wines before and after the runs (the app was not saving requests meanwhile).

## Saved requests

| Depth | Method | Plan shape | Buffers (shared hit) | Execution |
| --- | --- | --- | --- | --- |
| 0 | OFFSET | `Index Scan Backward` on `IDX_order_request_created_at_id`, nested loops to customer and sales rep, 51 rows | 223 | 0.13 ms |
| 0 | keyset | same plan (no cursor) | 223 | 0.13 ms |
| 1,000 | OFFSET | same, index scan reads 1,051 rows, 569 customer lookups | 2,862 | 1.5 ms |
| 1,000 | keyset | `Index Cond` on `(created_at, id)` from the cursor `InitPlan`, 51 rows | 228 | 0.14 ms |
| 10,000 | OFFSET | seq scan of `order_request` + hash joins + `Sort`, external merge, 6,720 kB on disk, then 51 rows | 609 + temp read 495 / written 842 | 25.6 ms |
| 10,000 | keyset | same as depth 1,000 | 245 | 0.13 ms |
| 19,000 | OFFSET | `Index Scan Backward` again, reads 19,051 rows, 3,604 customer lookups | 30,053 | 20.6 ms |
| 19,000 | keyset | same as depth 1,000 | 216 | 0.15 ms |

## Wines (browse, no filters)

| Depth | Method | Plan shape | Buffers (shared hit) | Execution |
| --- | --- | --- | --- | --- |
| 0 | OFFSET | `Index Scan` on `IDX_wine_producer_name_vintage_id`, no Sort | 54 | 0.03 ms |
| 0 | keyset | same plan (no cursor) | 54 | 0.03 ms |
| 1,000 | OFFSET | same, index scan reads 1,051 rows | 1,062 | 0.29 ms |
| 1,000 | keyset | `Index Scan`, `Index Cond` on `(producer, name)`, exact filter, 51 rows | 56 | 0.05 ms |
| 10,000 | OFFSET | same index scan, reads 10,051 rows | 10,146 | 2.7 ms |
| 10,000 | keyset | same as depth 1,000 | 57 | 0.04 ms |
| 19,000 | OFFSET | seq scan of `wine` + in-memory quicksort of 20,000 rows (3,271 kB), then 51 rows | 308 | 36.4 ms |
| 19,000 | keyset | same as depth 1,000 | 56 | 0.06 ms |

## Conclusion

- Keyset stays flat on both endpoints: 216 to 245 buffers and 0.13 to 0.15 ms for saved requests, 54 to 57 buffers and 0.03 to 0.06 ms for wines, at every depth. It starts at the cursor's position in the index and stops after 51 rows.
- OFFSET grows with depth, as expected. While the planner keeps using the index, it reads and discards `depth` rows: saved requests go from 223 buffers (0.13 ms) at depth 0 to 2,862 (1.5 ms) at 1,000 and 30,053 (20.6 ms) at 19,000; wines go from 54 (0.03 ms) to 1,062 (0.29 ms) at 1,000 and 10,146 (2.7 ms) at 10,000.
- The OFFSET curve is not smooth, because the planner changes plan with the depth. Saved requests at 10,000 and wines at 19,000 switch to a seq scan and a sort of all rows (25.6 ms with a 6.7 MB spill, and 36.4 ms), so the cost of those two points is the sort, not the discarded rows. For saved requests, the sort at 10,000 (25.6 ms) is slower than the index walk at 19,000 (20.6 ms), so time does not rise at every step. Buffers are not a good guide there: the seq scan reads fewer buffers (609, 308) but spends the time on the sort.
- At depth 19,000 keyset is about 140 times faster for saved requests (20.6 ms against 0.15 ms) and about 600 times for wines (36.4 ms against 0.06 ms). At this size (20,000 rows, everything in `shared_buffers`) the absolute OFFSET times are small. The gap grows with the table.

## Not measured

- One machine and one run per query (the third), not a median of several.
- Only the page query. The second query for the lines of the saved requests (Q8) is the same for both methods and is left out.
- Filtered wine queries (`q`, `producer`, `sku`) and the web or HTTP layer.
- A NULL-vintage cursor: the three wine cursors have a vintage.
