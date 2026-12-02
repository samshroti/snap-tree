import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, RotateCcw, Trash2, Film } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { getSignedMediaUrl } from '../utils/mediaUtils';

export default function TrashPage() {
  const { teamId } = useParams();
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [thumbs, setThumbs] = useState({});
  const [myRole, setMyRole] = useState(null);
  const [loading, setLoading] = useState(true);

  const isAdminOrOwner = myRole === 'owner' || myRole === 'admin';

  async function loadTrash() {
    setLoading(true);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    const [{ data: roleRow }, { data: trashed }] = await Promise.all([
      supabase
        .from('team_members')
        .select('role')
        .eq('team_id', teamId)
        .eq('user_id', user.id)
        .single(),
      supabase
        .from('media_items')
        .select('*, profiles!media_items_uploader_id_fkey(username)')
        .eq('team_id', teamId)
        .not('deleted_at', 'is', null)
        .gte('deleted_at', thirtyDaysAgo)
        .order('deleted_at', { ascending: false }),
    ]);

    setMyRole(roleRow?.role || null);
    setItems(trashed || []);

    const urlMap = {};
    for (const m of trashed || []) {
      const path = m.thumb_path || m.file_path;
      urlMap[m.id] = await getSignedMediaUrl(path);
    }
    setThumbs(urlMap);
    setLoading(false);
  }

  useEffect(() => {
    if (user && teamId) loadTrash();
  }, [user, teamId]);

  async function handleRestore(item) {
    if (!isAdminOrOwner) return;
    await supabase
      .from('media_items')
      .update({ deleted_at: null, deleted_by: null })
      .eq('id', item.id);

    await supabase.from('activity_logs').insert({
      team_id: teamId,
      media_id: item.id,
      actor_id: user.id,
      action: 'restored',
      details: { file_name: item.file_name },
    });

    await loadTrash();
  }

  async function handlePermanentDelete(item) {
    if (!isAdminOrOwner) return;
    if (!window.confirm(`Permanently delete "${item.file_name}"? This cannot be undone.`)) return;

    const paths = [item.file_path, item.thumb_path].filter(Boolean);
    if (paths.length) {
      await supabase.storage.from('team-media').remove(paths);
    }
    await supabase.from('media_items').delete().eq('id', item.id);
    await loadTrash();
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              to={`/team/${teamId}`}
              className="p-2 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold">Trash</h1>
              <p className="text-xs text-slate-400">
                Deleted items are kept for 30 days. Only Admins and the Owner can restore or permanently delete.
              </p>
            </div>
          </div>
        </div>

        {loading ? (
          <p className="text-slate-400">Loading trash...</p>
        ) : items.length === 0 ? (
          <div className="p-12 rounded-2xl border border-dashed border-slate-800 text-center text-slate-400">
            Trash is empty.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {items.map((item) => {
              const daysLeft = Math.max(
                1,
                30 - Math.floor((Date.now() - new Date(item.deleted_at).getTime()) / (1000 * 60 * 60 * 24))
              );
              return (
                <div
                  key={item.id}
                  className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden flex flex-col"
                >
                  <div className="aspect-square bg-slate-800 relative">
                    {thumbs[item.id] && (
                      <img
                        src={thumbs[item.id]}
                        alt={item.file_name}
                        className="w-full h-full object-cover opacity-80"
                      />
                    )}
                    {item.file_type === 'video' && (
                      <Film className="w-4 h-4 text-white absolute top-2 right-2" />
                    )}
                    <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[11px] text-amber-300">
                      {daysLeft}d left
                    </span>
                  </div>

                  <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                    <p className="text-xs font-medium truncate">{item.file_name}</p>
                    {isAdminOrOwner ? (
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleRestore(item)}
                          className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 text-xs font-medium"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Restore
                        </button>
                        <button
                          onClick={() => handlePermanentDelete(item)}
                          className="p-1.5 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30"
                          title="Delete Forever"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500">Admin required to restore</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}