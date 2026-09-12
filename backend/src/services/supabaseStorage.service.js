import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import File from '../../database/file.model.js';

let initAttempted = false;

export const getSupabaseClient = () => {
  if (!supabaseClient && !initAttempted && env.supabaseUrl && env.supabaseSecretKey) {
    try {
      supabaseClient = createClient(env.supabaseUrl, env.supabaseSecretKey, {
        auth: { persistSession: false },
      });
    } catch (err) {
      console.warn('[Supabase Storage] Client init failed:', err.message);
      supabaseClient = null;
    } finally {
      initAttempted = true;
    }
  }
  return supabaseClient;
};

// Ensure the bucket exists or is accessible
export const ensureBucketExists = async () => {
  const supabase = getSupabaseClient();
  if (!supabase) return false;

  try {
    const { data: buckets, error } = await supabase.storage.listBuckets();
    if (error) {
      console.warn('[Supabase Storage] List buckets error:', error.message);
      return false;
    }

    const exists = buckets.some((b) => b.name === BUCKET_NAME);
    if (!exists) {
      console.log(`[Supabase Storage] Creating bucket '${BUCKET_NAME}'...`);
      const { error: createError } = await supabase.storage.createBucket(BUCKET_NAME, {
        public: true,
        fileSizeLimit: 52428800, // 50MB
        allowedMimeTypes: ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/markdown'],
      });
      if (createError) {
        console.warn('[Supabase Storage] Create bucket warning:', createError.message);
      }
    }
    return true;
  } catch (err) {
    console.warn('[Supabase Storage] Bucket initialization warning:', err.message);
    return false;
  }
};

/**
 * Uploads a file buffer or base64 to Supabase Storage and records metadata in MongoDB File schema
 */
export const uploadFileToSupabase = async ({ buffer, originalName, mimeType, username = 'guest', resourceId = null, owner = null }) => {
  const supabase = getSupabaseClient();
  const cleanExt = originalName.endsWith('.pdf') ? '.pdf' : originalName.substring(originalName.lastIndexOf('.')) || '.pdf';
  const cleanFileName = originalName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const pathInBucket = `${username}/${resourceId || Date.now()}/${Date.now()}_${cleanFileName}${cleanExt}`;

  let fileUrl = '';
  let storageProvider = 'local';

  if (supabase) {
    await ensureBucketExists();

    const { data, error } = await supabase.storage.from(BUCKET_NAME).upload(pathInBucket, buffer, {
      contentType: mimeType || 'application/pdf',
      upsert: true,
    });

    if (!error && data) {
      const { data: publicUrlData } = supabase.storage.from(BUCKET_NAME).getPublicUrl(pathInBucket);
      if (publicUrlData?.publicUrl) {
        fileUrl = publicUrlData.publicUrl;
        storageProvider = 'supabase';
      }
    } else if (error) {
      console.warn('[Supabase Storage] Upload error, falling back to local:', error.message);
    }
  }

  // Create document in MongoDB File collection safely
  let fileDoc = null;
  try {
    fileDoc = await File.create({
      owner,
      resourceId,
      fileName: `${cleanFileName}${cleanExt}`,
      originalName,
      fileUrl,
      storageProvider,
      mimeType: mimeType || 'application/pdf',
      extension: cleanExt.replace('.', ''),
      fileSize: `${(buffer.length / (1024 * 1024)).toFixed(2)} MB`,
      uploadDate: new Date(),
    });
  } catch (dbErr) {
    console.warn('[MongoDB Metadata] Could not persist File doc to DB immediately:', dbErr.message);
  }

  return {
    fileDoc,
    fileUrl,
    storageProvider,
    pathInBucket,
  };
};

/**
 * Deletes a file from Supabase Storage and removes the File metadata document from MongoDB
 */
export const deleteFileFromSupabase = async (fileId, fileUrl) => {
  try {
    if (fileId) {
      await File.findByIdAndDelete(fileId);
    }

    const supabase = getSupabaseClient();
    if (supabase && fileUrl && fileUrl.includes(BUCKET_NAME)) {
      const parts = fileUrl.split(`${BUCKET_NAME}/`);
      if (parts[1]) {
        const filePath = parts[1];
        await supabase.storage.from(BUCKET_NAME).remove([filePath]);
        console.log(`[Supabase Storage] Deleted file '${filePath}' from bucket.`);
      }
    }
  } catch (err) {
    console.error('[Supabase Storage] Delete error:', err.message);
  }
};
