import { closeSync, mkdirSync, openSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ApprovalTicket } from '../../../packages/approval-binding/src/index.ts';
import type { Health } from '../../../integration/contracts.ts';

interface StoredApproval {
  canonical_plan: string;
  expires_at: number;
  signature: string;
  consumed_at: number | null;
}

// SQLite evaluates the expiry when the conditional claim runs, including time spent waiting on a lock.
const CURRENT_MILLISECONDS = "CAST(unixepoch('subsec') * 1000 AS INTEGER)";

export function openRecoveryStore(databasePath: string) {
  if (!databasePath || databasePath === ':memory:') throw new Error('APPROVAL_STORE_PATH_REQUIRED');
  const filename = resolve(databasePath);
  mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
  closeSync(openSync(filename, 'a', 0o600));
  const database = new DatabaseSync(filename, { timeout: 3000 });
  database.exec(`
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS recovery_approval (
      id TEXT PRIMARY KEY,
      canonical_plan TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      signature TEXT NOT NULL,
      consumed_at INTEGER
    ) STRICT;
  `);
  const save = database.prepare(`
    INSERT INTO recovery_approval (id, canonical_plan, expires_at, signature) VALUES (?, ?, ?, ?)
  `);
  const read = database.prepare(`
    SELECT canonical_plan, expires_at, signature, consumed_at FROM recovery_approval WHERE id = ?
  `);
  const claim = database.prepare(`
    UPDATE recovery_approval SET consumed_at = ${CURRENT_MILLISECONDS}
    WHERE id = ? AND canonical_plan = ? AND expires_at = ? AND signature = ?
      AND consumed_at IS NULL AND expires_at > ${CURRENT_MILLISECONDS}
  `);

  return {
    save(ticket: ApprovalTicket, canonical: string) {
      save.run(ticket.id, canonical, ticket.expiresAt, ticket.signature);
    },
    read(id: string) {
      return read.get(id) as StoredApproval | undefined;
    },
    claim(id: string, approval: StoredApproval) {
      return claim.run(id, approval.canonical_plan, approval.expires_at, approval.signature).changes === 1;
    },
    simulation() {
      database.exec(`
        CREATE TABLE IF NOT EXISTS simulated_incident (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          state TEXT NOT NULL CHECK (state IN ('degraded', 'healthy'))
        ) STRICT;
        INSERT OR IGNORE INTO simulated_incident (id, state) VALUES (1, 'degraded');
      `);
      const readState = database.prepare('SELECT state FROM simulated_incident WHERE id = 1');
      const restore = database.prepare(`
        UPDATE simulated_incident SET state = 'healthy'
        WHERE id = 1 AND state = 'degraded' AND ${CURRENT_MILLISECONDS} < ?
      `);
      return {
        async read(): Promise<Health> {
          const state = readState.get()?.state;
          if (state !== 'degraded' && state !== 'healthy') throw new Error('RECOVERY_STATE_UNAVAILABLE');
          return state;
        },
        async restore(expiresAt: number) {
          if (restore.run(expiresAt).changes === 1) return {};
          if (expiresAt <= Date.now()) throw new Error('APPROVAL_EXPIRED');
          throw new Error('RECOVERY_STATE_CHANGED');
        },
      };
    },
    close() {
      database.close();
    },
  };
}
