import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { createDatabase, migrate, type Database } from "../server/db.js";
import { idempotent, release, reserve } from "../server/protocol.js";
import type { Auth } from "../server/types.js";

const matrix =
  process.env.TAPCART_CONTENTION === "full"
    ? [
        [1, 100],
        [10, 100],
        [50, 100],
        [100, 40],
        [200, 40],
      ]
    : [[4, 2]];
it.each(matrix)(
  "reservation service: %i concurrent sessions for %i rounds",
  async (count, rounds) => {
    const url = new URL(process.env.TEST_DATABASE_URL || "");
    if (!url.pathname.includes("test")) throw new Error("A dedicated test database is required");
    const root = createDatabase(url.href),
      schema = "contention_" + randomUUID().replaceAll("-", "");
    const actors: { db: Database; auth: Auth }[] = [];
    url.searchParams.set("options", "-c search_path=" + schema);
    const db = createDatabase(url.href);
    const store = randomUUID(),
      owner = randomUUID(),
      product = randomUUID(),
      unitId = randomUUID();
    try {
      await root.query("CREATE SCHEMA " + schema);
      await migrate(db);
      await db.query(
        "INSERT INTO app_user(id,name,email,password_hash,role) VALUES($1,'Owner','owner@fixture.invalid','unused','STORE')",
        [owner],
      );
      await db.query("INSERT INTO store(id,owner_id,name,status) VALUES($1,$2,'Lab','APPROVED')", [
        store,
        owner,
      ]);
      await db.query(
        "INSERT INTO product(id,store_id,sku,name,price_cents) VALUES($1,$2,'ONE','Hot unit',100)",
        [product, store],
      );
      await db.query(
        "INSERT INTO inventory_unit(id,product_id,store_id,staff_code) VALUES($1,$2,$3,'HOT')",
        [unitId, product, store],
      );
      for (let i = 0; i < count; i++) {
        const id = randomUUID(),
          sessionId = randomUUID(),
          email = id + "@fixture.invalid";
        const actor = {
          db: createDatabase(url.href),
          auth: {
            sessionId,
            user: { id, email, name: "Shopper", role: "CUSTOMER" as const, storeId: null },
            csrfToken: "fixture",
          },
        };
        actors.push(actor);
        await actor.db.query(
          "INSERT INTO app_user(id,name,email,password_hash,role) VALUES($1,'Shopper',$2,'unused','CUSTOMER')",
          [id, email],
        );
        await actor.db.query(
          "INSERT INTO session(id,user_id,token_hash,csrf_token,expires_at) VALUES($1,$2,$3,'fixture',now()+interval '1 hour')",
          [sessionId, id, sessionId],
        );
      }
      for (let i = 0; i < rounds; i++) {
        const input = { unitId, version: i * 2 };
        const keys = actors.map(() => randomUUID());
        const attempt = ({ db, auth }: (typeof actors)[number], index: number) =>
          idempotent(db, "reserve:" + auth.sessionId, keys[index], input, (c) =>
            reserve(c, auth, input),
          );
        const results = await Promise.all(actors.map(attempt));
        const winner = results.findIndex((r) => r.status === 201);
        expect(winner).toBeGreaterThanOrEqual(0);
        expect(
          results.filter(
            (r) => r.status === 409 && (r.body as { code: string }).code === "STATE_CONFLICT",
          ),
        ).toHaveLength(count - 1);
        const actor = actors[winner];
        const { reservationId, version } = results[winner].body as {
          reservationId: string;
          version: number;
        };
        expect(version).toBe(input.version + 1);
        expect(await attempt(actor, winner)).toEqual({
          status: 200,
          replay: true,
          body: results[winner].body,
        });
        const current = await db.query(
          "SELECT status,owner_session_id,reservation_id,version::int FROM inventory_unit WHERE id=$1",
          [unitId],
        );
        expect(current.rows[0]).toEqual({
          status: "RESERVED",
          owner_session_id: actor.auth.sessionId,
          reservation_id: reservationId,
          version,
        });
        await db.transaction((c) => release(c, actor.auth, reservationId, version));
      }
      const events = await db.query(
        "SELECT count(*)::int AS n FROM outbox WHERE aggregate_id=$1 AND event_type='InventoryReserved'",
        [unitId],
      );
      expect(events.rows[0].n).toBe(rounds);
    } finally {
      await Promise.all(actors.map((a) => a.db.pool.end()));
      await db.pool.end();
      try {
        await root.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
      } finally {
        await root.pool.end();
      }
    }
  },
  180000,
);
