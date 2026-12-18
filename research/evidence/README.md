# TapCart checkout verification · 18 December 2026

This run tested the current reservation service and an independent, bounded model. It does not reproduce the original manuscript's throughput, network-delay or field measurements. The manuscript lists Jeevan U Gowda first. The codebase does not establish submission status.

## PostgreSQL

The application test uses a fresh schema, separate PostgreSQL connections, accounts and sessions. Each round issues competing idempotent commands through the real reservation transaction. It checks the only 201, every 409, replay of the winning key, the persisted reservation, session and version, the release and the aggregate outbox count. It excludes HTTP, tag hardware and external providers. All 380 rounds passed, including 40 with 200 clients.

The SQL comparison uses separate, resettable benchmark rows. In 380 rounds each, conditional UPDATE and SELECT FOR UPDATE always returned one winner. The unguarded read/write control returned multiple winners in all 280 contended rounds. A barrier forces the unsafe read interleaving. These numbers establish detection under that schedule, not a natural race frequency or comparative latency.

Use an isolated PostgreSQL test database with at least 202 available connections. The matrix below runs the two distinct workloads. The ordinary test suite runs a smaller service contention check.

```sh
npm run research:contention
node_modules/.bin/vitest run research/faults/protocol.test.ts --reporter=verbose
for n in 1 10 50 100 200; do
  r=100
  if [ "$n" -ge 100 ]; then r=40; fi
  BENCH_CLIENTS=$n BENCH_ROUNDS=$r npm run --silent research:benchmark > "bench-$n.json"
done
```

The shell must export TEST_DATABASE_URL. The SQL logs are compressed in bench.json.gz in ascending client-count order. The service and fault logs contain the individual test results. F12 injects a lost second binding during two-item settlement. The first sale rolls back, another session keeps the second unit, and duplicate payment delivery produces one refund requirement. This supplements the existing eleven repository tests. The manuscript describes eleven historical scenarios and references missing generated tables, so this run must be cited separately.

## Bounded model

TLC 2.19 with Java 21.0.13.1 explored 119,986 generated and 35,279 distinct states, queue zero, maximum depth 15. One unit, two sessions, three orders, two reservation IDs, two epochs and fourteen transitions bound the claim. Without the active checkout guard, session A takes version 1, binds A1 at version 2 and rebinds A2 at version 3. The correct configuration passed all nine properties. Removing version or final binding alone produced no counterexample for these particular properties. This is not a proof of the SQL implementation.

See [the model and reproduction commands](../formal/README.md). Local paths have been removed from the fresh checker logs.
