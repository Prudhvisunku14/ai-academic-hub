/**
 * Private object storage. Files are NEVER publicly readable; the API streams them to the
 * owner after an authorization check.
 *   supabase - production (private bucket, service key stays on the server)
 *   local    - development only (disk)
 *   memory   - tests only
 * Every operation either succeeds or throws; there is no silent fallback between drivers.
 */
import fs from 'fs/promises';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';

const fail = (message, cause) => {
  const err = new Error(message);
  err.statusCode = 502;
  err.code = 'storage_failed';
  if (cause) err.cause = cause;
  return err;
};

let supabase = null;
let bucketReady = false;
const memory = new Map();

const client = () => {
  if (!env.supabaseUrl || !env.supabaseSecretKey) throw fail('Supabase storage is not configured');
  if (!supabase) supabase = createClient(env.supabaseUrl, env.supabaseSecretKey, { auth: { persistSession: false } });
  return supabase;
};

const ensureBucket = async () => {
  if (bucketReady) return;
  const sb = client();
  const { data, error } = await sb.storage.listBuckets();
  if (error) throw fail(`Supabase storage unreachable: ${error.message}`, error);
  const existing = data.find((b) => b.name === env.supabaseBucket);
  if (existing && existing.public) {
    // Never store private files in a public bucket (e.g. one left by an older deployment), and
    // never silently change someone else's bucket settings: refuse and report it in /api/ready.
    throw fail(`Storage bucket "${env.supabaseBucket}" is PUBLIC; refusing to store private files in it. `
      + 'Make it private in Supabase or set SUPABASE_BUCKET to a new bucket name.');
  }
  if (!existing) {
    const { error: cErr } = await sb.storage.createBucket(env.supabaseBucket, {
      public: false,
      fileSizeLimit: env.maxUploadMb * 1024 * 1024,
    });
    if (cErr) throw fail(`Could not create storage bucket: ${cErr.message}`, cErr);
  }
  bucketReady = true;
};

const assertDriver = () => {
  const d = env.storageDriver;
  if (!['supabase', 'local', 'memory'].includes(d)) throw fail(`Unknown STORAGE_DRIVER "${d}"`);
  if (env.isProd && d !== 'supabase') throw fail('Only the supabase storage driver is allowed in production');
  if (d === 'memory' && env.nodeEnv !== 'test') throw fail('memory storage driver is for tests only');
  return d;
};

const localPath = (key) => {
  const root = path.resolve(env.localStorageDir);
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) throw fail('Invalid storage path');
  return full;
};

export const putObject = async (key, buffer, contentType) => {
  const d = assertDriver();
  try {
    if (d === 'memory') return void memory.set(key, buffer);
    if (d === 'local') {
      const p = localPath(key);
      await fs.mkdir(path.dirname(p), { recursive: true });
      return void (await fs.writeFile(p, buffer));
    }
    await ensureBucket();
    const { error } = await client().storage.from(env.supabaseBucket).upload(key, buffer, { contentType, upsert: false });
    if (error) throw fail(`Storage upload failed: ${error.message}`, error);
  } catch (err) {
    throw err.code === 'storage_failed' ? err : fail(`Storage upload failed: ${err.message}`, err);
  }
};

export const getObject = async (key) => {
  const d = assertDriver();
  try {
    if (d === 'memory') {
      if (!memory.has(key)) throw new Error('not found');
      return memory.get(key);
    }
    if (d === 'local') return await fs.readFile(localPath(key));
    await ensureBucket();
    const { data, error } = await client().storage.from(env.supabaseBucket).download(key);
    if (error) throw fail(`Storage download failed: ${error.message}`, error);
    return Buffer.from(await data.arrayBuffer());
  } catch (err) {
    throw err.code === 'storage_failed' ? err : fail(`Storage download failed: ${err.message}`, err);
  }
};

export const removeObject = async (key) => {
  const d = assertDriver();
  try {
    if (d === 'memory') return void memory.delete(key);
    if (d === 'local') return void (await fs.rm(localPath(key), { force: true }));
    const { error } = await client().storage.from(env.supabaseBucket).remove([key]);
    if (error) throw fail(`Storage delete failed: ${error.message}`, error);
  } catch (err) {
    throw err.code === 'storage_failed' ? err : fail(`Storage delete failed: ${err.message}`, err);
  }
};

export const storageHealth = async () => {
  try {
    const d = assertDriver();
    if (d === 'supabase') await ensureBucket();
    return { ok: true, driver: d };
  } catch (err) {
    return { ok: false, driver: env.storageDriver, error: err.message };
  }
};

export const _resetStorageForTests = () => memory.clear();
