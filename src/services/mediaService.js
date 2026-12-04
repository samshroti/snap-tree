import { supabase } from '../lib/supabase';
import {
  attachBatchedSignedUrls,
  uploadTeamMediaFile,
  getOriginalSignedUrl,
} from '../utils/mediaUpload';

const PAGE_SIZE = 30;

export const mediaService = {
  async fetchTeamMediaPage({ teamId, cursor = null, limit = PAGE_SIZE }) {
    let query = supabase
      .from('media_items')
      .select('*')
      .eq('team_id', teamId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (cursor) {
      query = query.lt('created_at', cursor);
    }

    const { data, error } = await query;
    if (error) throw error;

    const itemsWithUrls = await attachBatchedSignedUrls(data || []);
    const nextCursor =
      data && data.length === limit ? data[data.length - 1].created_at : null;

    return { items: itemsWithUrls, nextCursor };
  },

  async fetchTeamTrash(teamId) {
    const { data, error } = await supabase
      .from('media_items')
      .select('*')
      .eq('team_id', teamId)
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false });

    if (error) throw error;
    return attachBatchedSignedUrls(data || []);
  },

  async uploadFiles({ teamId, userId, files, albumId = null }) {
    const uploaded = [];
    for (const file of files) {
      const row = await uploadTeamMediaFile({ teamId, userId, file, albumId });
      uploaded.push(row);
    }
    return attachBatchedSignedUrls(uploaded);
  },

  async moveToTrash(mediaIds) {
    const ids = Array.isArray(mediaIds) ? mediaIds : [mediaIds];
    const { error } = await supabase
      .from('media_items')
      .update({ deleted_at: new Date().toISOString() })
      .in('id', ids);

    if (error) throw error;
  },

  async restoreFromTrash(mediaIds) {
    const ids = Array.isArray(mediaIds) ? mediaIds : [mediaIds];
    const { error } = await supabase
      .from('media_items')
      .update({ deleted_at: null })
      .in('id', ids);

    if (error) throw error;
  },

  async permanentlyDelete(items) {
    const list = Array.isArray(items) ? items : [items];
    const paths = list.flatMap((item) =>
      [item.storage_path, item.thumb_path].filter(Boolean)
    );

    if (paths.length > 0) {
      await supabase.storage.from('team-media').remove(paths);
    }

    const { error } = await supabase
      .from('media_items')
      .delete()
      .in(
        'id',
        list.map((i) => i.id)
      );

    if (error) throw error;
  },

  getFullResUrl: getOriginalSignedUrl,
};
