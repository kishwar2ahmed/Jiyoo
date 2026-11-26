import test from 'node:test';
import assert from 'node:assert/strict';
import { serverFallbackDb, getDatabaseDiagnostics } from './serverFallbackDb';

test('serverFallbackDb uses SQLite WAL engine and seeds all 181 products', async () => {
  const diag = getDatabaseDiagnostics();
  assert.equal(diag.engine, 'sqlite-wal');
  assert.equal(diag.healthy, true);
  assert.equal(diag.journalMode, 'wal');

  const productsSnap = await serverFallbackDb.collection('products').get();
  assert.ok(productsSnap.size >= 181, `Expected at least 181 products, got ${productsSnap.size}`);
});

test('serverFallbackDb supports CRUD, queries, ordering, and atomic rollback on transaction failure', async () => {
  const col = serverFallbackDb.collection('_unit_test_records');
  const idA = `tx_a_${Date.now()}`;
  const idB = `tx_b_${Date.now()}`;

  try {
    await col.doc(idA).set({ name: 'Alpha', score: 10, tag: 'fresh' });
    await col.doc(idB).set({ name: 'Beta', score: 25, tag: 'fresh' });

    const snapA = await col.doc(idA).get();
    assert.equal(snapA.exists, true);
    assert.equal(snapA.data().name, 'Alpha');

    await col.doc(idA).update({ score: 15, 'meta.verified': true });
    const updatedA = await col.doc(idA).get();
    assert.equal(updatedA.data().score, 15);
    assert.equal(updatedA.data().meta?.verified, true);

    const queried = await col.where('tag', '==', 'fresh').orderBy('score', 'desc').limit(1).get();
    assert.equal(queried.size, 1);
    assert.equal(queried.docs[0].id, idB);

    // Atomic rollback test: creating an already-existing doc inside a transaction must roll back earlier writes
    await assert.rejects(
      serverFallbackDb.runTransaction(async (tx) => {
        tx.update(col.doc(idA), { score: 999 });
        tx.create(col.doc(idB), { name: 'DuplicateShouldFail' });
      })
    );

    const afterRollback = await col.doc(idA).get();
    assert.equal(afterRollback.data().score, 15, 'Transaction rollback must restore original score');
  } finally {
    await col.doc(idA).delete();
    await col.doc(idB).delete();
  }
});
