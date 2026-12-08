/**
 * Re-index stored PDFs in the RAG service (e.g. after changing EMBEDDING_MODEL or CHUNK_SIZE).
 *
 * Safe by construction: each PDF is re-sent under its existing document id, and the RAG service
 * only replaces the old index after the new one is fully embedded; a failed attempt is recorded on
 * the file (`ragStatus: failed`) and nothing is left half-indexed. Runs one document at a time.
 *
 *   node database/reindex-rag.js                # only documents the RAG service reports as stale
 *   node database/reindex-rag.js --all          # every PDF
 *   node database/reindex-rag.js --dry-run      # list what would be re-indexed
 *
 * Uses the same environment as the API (MONGODB_URI, RAG_SERVICE_URL, INTERNAL_API_TOKEN, storage).
 */
import mongoose from 'mongoose';
import File from './file.model.js';
import { env } from '../src/config/env.js';
import { indexFile, loadFileBuffer } from '../src/services/files.service.js';
import { listDocuments } from '../src/services/ragClient.js';

const all = process.argv.includes('--all');
const dryRun = process.argv.includes('--dry-run');

const main = async () => {
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 10000 });
  const files = await File.find({ kind: 'pdf', ragStatus: { $in: ['ready', 'failed'] } });
  const byOwner = new Map();
  for (const f of files) byOwner.set(String(f.owner), [...(byOwner.get(String(f.owner)) || []), f]);

  let todo = [];
  for (const [owner, owned] of byOwner) {
    if (all) { todo.push(...owned); continue; }
    const { documents } = await listDocuments(owner);
    const state = new Map(documents.map((d) => [d.document_id, d]));
    todo.push(...owned.filter((f) => {
      const d = state.get(String(f._id));
      return !d || d.needs_reindex || d.status !== 'ready' || f.ragStatus === 'failed';
    }));
  }
  console.log(`${todo.length} of ${files.length} PDF(s) to re-index${dryRun ? ' (dry run)' : ''}`);
  let ok = 0;
  let failed = 0;
  for (const f of todo) {
    if (dryRun) { console.log(`  would re-index ${f._id} (${f.originalName})`); continue; }
    try {
      const out = await indexFile(f, await loadFileBuffer(f), f.originalName);
      ok += 1;
      console.log(`  ok     ${f._id} chunks=${out.chunk_count}`);
    } catch (e) {
      failed += 1;
      console.log(`  FAILED ${f._id} ${e.code || ''} ${e.message}`);
    }
  }
  console.log(`done: ${ok} re-indexed, ${failed} failed`);
  await mongoose.disconnect();
  process.exit(failed ? 1 : 0);
};

main().catch(async (e) => {
  console.error(e.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
