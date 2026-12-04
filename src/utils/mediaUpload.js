import { supabase } from '../lib/supabase';

const BUCKET = 'team-media';

/**
 * Generates a lightweight 400px WebP thumbnail + extracts natural dimensions
 * completely client-side using HTML5 Canvas.
 */
export async function generateWebpThumbnail(file, maxDimension = 400, quality = 0.78) {
  if (!file.type.startsWith('image/')) {
    return { thumbBlob: null, width: null, height: null };
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;

      const scale = Math.min(1, maxDimension / Math.max(width, height));
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;

      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, targetW, targetH);

      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(objectUrl);
          resolve({ thumbBlob: blob, width, height });
        },
        'image/webp',
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ thumbBlob: null, width: null, height: null });
    };

    img.src = objectUrl;
  });
}

/**
 * Uploads both the original media file and its WebP thumbnail in parallel,
 * inserts into public.media_items, and optionally links to public.album_items.
 */
export async function uploadTeamMediaFile({ teamId, userId, file, albumId = null }) {
  const mediaId = crypto.randomUUID();
  const ext = file.name.split('.').pop()?.toLowerCase() || 'bin';
  const originalPath = `${teamId}/${mediaId}/original.${ext}`;
  const thumbPath = file.type.startsWith('image/')
    ? `${teamId}/${mediaId}/thumb.webp`
    : null;

  const { thumbBlob, width, height } = await generateWebpThumbnail(file);

  const uploadTasks = [
    supabase.storage.from(BUCKET).upload(originalPath, file, {
      contentType: file.type,
      upsert: false,
    }),
  ];

  if (thumbBlob && thumbPath) {
    uploadTasks.push(
      supabase.storage.from(BUCKET).upload(thumbPath, thumbBlob, {
        contentType: 'image/webp',
        upsert: false,
      })
    );
  }

  const results = await Promise.all(uploadTasks);
  const uploadError = results.find((r) => r.error)?.error;
  if (uploadError) throw uploadError;

  const { data: inserted, error: dbError } = await supabase
    .from('media_items')
    .insert({
      id: mediaId,
      team_id: teamId,
      uploaded_by: userId,
      file_name: file.name,
      mime_type: file.type,
      size_bytes: file.size,
      storage_path: originalPath,
      thumb_path: thumbBlob ? thumbPath : null,
      width,
      height,
    })
    .select()
    .single();

  if (dbError) throw dbError;

  if (albumId) {
    await supabase.from('album_items').insert({
      album_id: albumId,
      media_id: mediaId,
    });
  }

  return inserted;
}

/**
 * Batch-signs all thumbnail paths (falling back to storage_path for videos/older rows)
 * in a SINGLE Supabase Storage request instead of N separate requests.
 */
export async function attachBatchedSignedUrls(mediaRows, expiresInSeconds = 3600) {
  if (!mediaRows || mediaRows.length === 0) return [];

  const pathsToSign = mediaRows
    .map((item) => item.thumb_path || item.storage_path)
    .filter(Boolean);

  if (pathsToSign.length === 0) return mediaRows;

  const { data: signedList, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(pathsToSign, expiresInSeconds);

  if (error || !signedList) {
    console.error('Failed to batch-sign media URLs:', error);
    return mediaRows;
  }

  const urlByPath = new Map(
    signedList
      .filter((entry) => entry.signedUrl)
      .map((entry) => [entry.path, entry.signedUrl])
  );

  return mediaRows.map((item) => {
    const targetPath = item.thumb_path || item.storage_path;
    return {
      ...item,
      previewUrl: urlByPath.get(targetPath) || null,
    };
  });
}

/**
 * Fetches a single full-resolution signed URL on demand (for Lightbox zoom or Download).
 */
export async function getOriginalSignedUrl(storagePath, expiresInSeconds = 3600) {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error) throw error;
  return data.signedUrl;
}