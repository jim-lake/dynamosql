# MVCC row locks for SELECT FOR UPDATE

A locking read commits a normal row version with an optional system attribute, `READ_LEASE`. The version has the row's usual primary key, an allocated transaction ID, and the complete committed SQL row image. A second transaction clears the lease by committing the final row image without the attribute. Both transactions use the existing staging, head publication, visibility, and vacuum rules. [MVCC storage specification](MVCC_STORAGE_SPEC.md)

For example, suppose account 42 has a balance of 100. Its owner locks it, changes its balance to 90, and commits. These are the versions in the accounts table:

| id  | TX_ID | balance | READ_LEASE        | Visible from this commit                                                       |
| --- | ----- | ------- | ----------------- | ------------------------------------------------------------------------------ |
| 42  | 40    | 100     | absent            | Original balance                                                               |
| 42  | 51    | 100     | owner's lease key | A nonlocking SELECT sees 100. A competing FOR UPDATE checks the owner's lease. |
| 42  | 53    | 90      | absent            | Owner's update and release become visible together.                            |

The normal point query for account 42 returns the applicable version, including its lease attribute when present. A snapshot at 40 keeps seeing 100. An owner that commits without changing the balance writes 100 at 53. On rollback, the owner invalidates its lease immediately and cleanup can write the unleased version later.

## Ownership and the no-lock path

Use the owning SQL transaction's unique, protected snapshot lease key as the value of `READ_LEASE`. Its entry in the existing `P__mvcc_reader_lease` table already supports renewal, conditional deletion, and fencing. Give each locking transaction its own key, retain it through transaction completion, and apply the spec's rule that a deleted lease key can never be recreated. One lease can own many rows.

Add optional `row_lock_count` to `P__mvcc_state`, which every publisher already reads. It counts primary keys whose **current committed version** carries `READ_LEASE`. Include tombstones and leases awaiting cleanup. Historical versions never contribute. An absent count means zero. Update the count in the same head publication as the affected rows, using their net transitions at the validated head. Adding an attribute increments it, clearing one decrements it, and transferring one between owners leaves it unchanged.

- **A nonlocking SELECT** reads SQL values at its snapshot and ignores `READ_LEASE`. Its point query keeps the existing `TX_ID<=M` bound and descending `Limit=1` fast path.
- **SELECT ... FOR UPDATE** inspects `READ_LEASE` on the current committed row or tombstone. A foreign lease key triggers a strongly consistent read of the referenced reader lease. The statement's wait option determines what happens if that lease is live.
- **An ordinary writer observing zero** goes directly through existing commit validation and head publication. It leaves the count untouched. Even a blind write needs no additional row read. A concurrent acquisition changes the head, so the existing publication condition forces a retry.
- **A writer observing a positive count** inspects the current version of each base key it will write. Reuse the authoritative version already resolved for the validated head. Fetch a version for a blind write only if validation has not already resolved it. Inspect tombstone metadata before treating the key as absent. Cover inserts, deletes, and both keys of a PK change. Resolve an owner's lease only when the row actually carries one. A live foreign lease makes the writer wait, with a lock timeout, and restart validation at a fresh head. A writer replacing a stale lease accounts for the cleared attribute in its own publication.

Writers can stage privately before these checks. An autocommit write waits before reporting success. In an explicit transaction the wait can occur at COMMIT. With zero locks, the added work is an in-memory count check per publication. Workloads that take locks pay for the extra versions, their storage and eventual vacuum, and any head retries they cause.

## Acquire before returning the row

1. At current head H, resolve the full committed row for the requested primary key. Inspect `READ_LEASE` before projecting SQL columns or interpreting a tombstone as a missing key. With no attribute, proceed to acquisition. For this transaction's own key, validate its lease and reuse the lock. For a foreign key, strongly read `P__mvcc_reader_lease` by domain and lease key. A missing entry means the owner is fenced. For an apparently expired entry, conditionally delete it using the observed expiry and reread if renewal wins. Once fenced, its row lease can be replaced.
2. For a **live foreign lease**, apply the locking clause:

   | Clause                   | Action                                                                                                                                                                                                                                                                                     |
   | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
   | `FOR UPDATE`             | Block until release or lock-wait timeout. After release, restart at step 1 with a fresh head. Reread the row, check its current owner, and reevaluate the predicate and the transaction's own overlay. Another transaction may have updated, deleted, or acquired the row during the wait. |
   | `FOR UPDATE NOWAIT`      | Immediately fail the statement with `ER_LOCK_NOWAIT` (3572).                                                                                                                                                                                                                               |
   | `FOR UPDATE SKIP LOCKED` | Skip this key immediately and continue. For a single-key lookup, return zero rows. A skipped key acquires no lease and records no missing-key dependency.                                                                                                                                  |

   For a key available for acquisition, validate the schema and any earlier dependencies on that key. Preserve the existing conflict rules for incompatible earlier reads or writes. The locking read itself uses the committed image from the successful acquisition attempt. For an available missing key, acquire on a normal tombstone with `DELETED=true`.

3. Allocate an ordinary transaction ID for acquisition. Stage the committed row image or tombstone with the owner's `READ_LEASE`. Preserve all user columns and index mappings. Keep private inserts, updates, and deletes in the owner's overlay. A locking read must never publish those changes. Record the acquisition in the normal transaction manifest, including the physical generation, key, owner, and row image needed for recovery.
4. Publish the acquisition conditioned on the validated head, floor, schema, transaction eligibility, and the owner's existing, unexpired lease. Apply the count delta in that publication. If the head moves, revalidate. If the source image or intended acquisition changed, abandon the immutable attempt and prepare a fresh one. Resolve an ambiguous publication through its transaction ID and committed ancestry before trying another acquisition.
5. Confirm publication and validate the owner's lease before yielding the row or reporting the key absent. An explicit transaction retains ownership across statements. In autocommit the owner finishes when the statement completes.

The initial scope is exact keys, including composite primary keys with every component supplied. A range or full scan can need to protect an insert between existing keys. Reject those locking plans until range protection is specified.

## Commit the final unleased versions

Serialize the owner's statements and finalization. After its last acquisition, prepare the final transaction from the original SQL snapshot, recorded read dependencies, and successful statement effects. Allocate its ordinary publication ID after the acquisition IDs. This matters in the example: a data attempt allocated at 50 cannot supersede the committed version at 51. If writes were already staged under an earlier ID, fence that unpublished attempt and restage its recorded effects under the fresh ID, including index keys that embed TX_ID. Preserve the owner's snapshot and lease. Resolve any ambiguous publication before replacing an attempt. Client-visible SQL statements are never replayed.

For each leased key, write one final row image or tombstone without `READ_LEASE`, coalescing a release with any user change to that key. A release-only version copies the current committed SQL values. Generate secondary-index changes only for real data changes. Use the existing manifest and spill protocol for transactions with many keys, and publish all final versions with one head update.

Distinguish lease-only acquire/release entries in the manifest from SQL data writes. When validating the owner's original snapshot, compare SQL rows, values, absence, and actual data writes as usual. Its own acquisition at 51 leaves the balance at 100 and is compatible with the owner's later update. Physical version ordering still applies to every replacement. An acquisition or cleanup must also revalidate the specific current version and owner it intends to replace, even when its SQL values are identical.

Record a successful locking read's data dependency at the head used for acquisition. Subsequent updates based on that locked value use the acquired version as their base. Earlier statements retain their original dependencies.

The final publication atomically advances the head, applies the count delta, and consumes the owner's snapshot lease using a conditional delete requiring its continued validity. All acquisition and final publication attempts depend on that same lease. Resolve a commit timeout from the final transaction's committed ancestry. Lease disappearance alone does not establish which operation won.

## Rollback, cleanup, and vacuum

Rollback durably deletes the owner's snapshot lease. Once deletion succeeds, all of its row leases are invalid and a delayed owner commit cannot publish. If commit and rollback race, their conditions on the same lease serialize them. After a crash, use the storage spec's conditional expiration procedure to fence the lease before treating the rows as available. The count continues to include each current row carrying the attribute until a committed replacement removes it.

Cleanup uses the affected keys in the committed acquisition manifests. At a fresh head, resolve the normal current row. If it still carries the fenced owner's lease, stage a new version with the same committed image or tombstone and omit `READ_LEASE`. If a successor already acquired or changed the row, skip it. Publish with the observed head condition and the exact count delta. On contention reread the row. Recovery can repeat this process after a timeout. Historical leased versions remain immutable and age out under ordinary snapshot retention.

While the count is positive, DDL that retires or rebuilds a generation must account for leases on that generation. Resolve current versions, including tombstones, wait for live foreign owners, and clear stale leases before retirement. Revalidate the head before publishing the schema. With a zero count, DDL skips this work. Enable locking reads only when all writers in the domain enforce the protocol.

## Verification

| Case                                                                   | Expected result                                                                                                                               |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| No locking reads                                                       | Point reads, scans, blind writes, multi-batch commits, and DDL issue the same DynamoDB requests as before.                                    |
| A holds account 42 at 100. B's first read is FOR UPDATE. A commits 90. | B waits, rereads 90 from the new head, acquires its own lease, then returns 90.                                                               |
| A holds account 42. B uses NOWAIT or SKIP LOCKED.                      | NOWAIT returns error 3572. SKIP LOCKED returns zero rows for key 42. Neither waits or publishes an acquisition.                               |
| Writer validates zero, then acquisition commits                        | The writer's head condition fails. Its retry sees the leased version. If the writer publishes first, acquisition revalidates the changed row. |
| Missing key locked before a blind insert starts                        | Plain SELECT returns no row. The insert sees the lease on the normal tombstone and waits.                                                     |
| Owner has a private update before acquiring                            | Other readers see the original balance until final commit. The owner sees its overlay. Rollback preserves the original balance.               |
| Rollback followed by immediate takeover                                | The successor can acquire before cleanup. Delayed cleanup preserves the successor's lease and the count.                                      |
| Snapshot held across acquisition, release, and vacuum                  | Each snapshot resolves the correct SQL image. Historical leases do not inflate the current count.                                             |
