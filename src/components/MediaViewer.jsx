import { useEffect, useState } from 'react';
import {
  X,
  SlidersHorizontal,
  Share2,
  FolderPlus,
  Trash2,
  History,
  Download,
  Check,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { getSignedMediaUrl } from '../utils/mediaUtils';

export default function MediaViewer({
  item,
  items = [],
  onSelectItem,
  onClose,
  canEdit,
  aiEnabled = false,
  albums = [],
  onRefresh,
  onOpenEditor,
  onOpenAiEditor,
  onOpenShare,
}) {
  const { user } = useAuth();
  const [signedUrl, setSignedUrl] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [showAlbumMenu, setShowAlbumMenu] = useState(false);
  const [logs, setLogs] = useState([]);
  const [itemAlbumIds, setItemAlbumIds] = useState(new Set());
  const [newAlbumName, setNewAlbumName] = useState('');
  const [busy, setBusy] = useState(false);

  const currentIndex = items.findIndex((i) => i.id === item?.id);
  const prevItem = currentIndex > 0 ? items[currentIndex - 1] : null;
  const nextItem =
    currentIndex >= 0 && currentIndex < items.length - 1 ? items[currentIndex + 1] : null;

  useEffect(() => {
    let active = true;
    setSignedUrl(null);
    if (item?.file_path) {
      getSignedMediaUrl(item.file_path).then((url) => {
        if (active) setSignedUrl(url);
      });
    }
    return () => {
      active = false;
    };
  }, [item?.id, item?.file_path]);

  async function loadItemDetails() {
    if (!item) return;
    const [{ data: logData }, { data: albumLinks }] = await Promise.all([
      supabase
        .from('activity_logs')
        .select('id, action, details, created_at, profiles(username)')
        .eq('media_id', item.id)
        .order('created_at', { ascending: false }),
      supabase.from('album_items').select('album_id').eq('media_id', item.id),
    ]);
    setLogs(logData || []);
    setItemAlbumIds(new Set((albumLinks || []).map((a) => a.album_id)));
  }

  useEffect(() => {
    loadItemDetails();
  }, [item?.id]);

  useEffect(() => {
    function handleKey(e) {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && prevItem && onSelectItem) onSelectItem(prevItem);
      if (e.key === 'ArrowRight' && nextItem && onSelectItem) onSelectItem(nextItem);
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [prevItem, nextItem, onClose, onSelectItem]);

  async function toggleAlbum(album) {
    if (!canEdit || busy) return;
    setBusy(true);
    const exists = itemAlbumIds.has(album.id);
    if (exists) {
      await supabase
        .from('album_items')
        .delete()
        .eq('album_id', album.id)
        .eq('media_id', item.id);
    } else {
      await supabase.from('album_items').insert({
        album_id: album.id,
        media_id: item.id,
        added_by: user.id,
      });
      await supabase.from('activity_logs').insert({
        team_id: item.team_id,
        media_id: item.id,
        actor_id: user.id,
        action: 'added_to_album',
        details: { album_name: album.name },
      });
    }
    await loadItemDetails();
    if (onRefresh) onRefresh();
    setBusy(false);
  }

  async function handleCreateCustomAlbum(e) {
    e.preventDefault();
    if (!newAlbumName.trim() || !canEdit) return;
    setBusy(true);
    const { data: created, error } = await supabase
      .from('albums')
      .insert({
        team_id: item.team_id,
        name: newAlbumName.trim(),
        type: 'custom',
        created_by: user.id,
      })
      .select()
      .single();

    if (!error && created) {
      await supabase.from('album_items').insert({
        album_id: created.id,
        media_id: item.id,
        added_by: user.id,
      });
      await supabase.from('activity_logs').insert({
        team_id: item.team_id,
        media_id: item.id,
        actor_id: user.id,
        action: 'added_to_album',
        details: { album_name: created.name },
      });
      setNewAlbumName('');
      await loadItemDetails();
      if (onRefresh) onRefresh();
    }
    setBusy(false);
  }

  async function handleMoveToTrash() {
    if (!canEdit) return;
    if (!window.confirm('Move this item to Trash? It will stay in Trash for 30 days.')) return;
    await supabase
      .from('media_items')
      .update({ deleted_at: new Date().toISOString(), deleted_by: user.id })
      .eq('id', item.id);

    await supabase.from('activity_logs').insert({
      team_id: item.team_id,
      media_id: item.id,
      actor_id: user.id,
      action: 'deleted',
      details: { file_name: item.file_name },
    });

    if (onRefresh) onRefresh();
    onClose();
  }

  async function handleShareAction() {
    if (onOpenShare) {
      onOpenShare(item);
      return;
    }
    const shareUrl = `${window.location.origin}/team/${item.team_id}?media=${item.id}`;
    await navigator.clipboard?.writeText(shareUrl);

    const sharedAlbum = albums.find((a) => a.system_key === 'shared');
    const notSharedAlbum = albums.find((a) => a.system_key === 'not_shared');

    if (sharedAlbum) {
      await supabase
        .from('album_items')
        .upsert({ album_id: sharedAlbum.id, media_id: item.id, added_by: user.id });
    }
    if (notSharedAlbum) {
      await supabase
        .from('album_items')
        .delete()
        .eq('album_id', notSharedAlbum.id)
        .eq('media_id', item.id);
    }

    await supabase.from('activity_logs').insert({
      team_id: item.team_id,
      media_id: item.id,
      actor_id: user.id,
      action: 'shared',
      details: { method: 'link_copied' },
    });

    await loadItemDetails();
    if (onRefresh) onRefresh();
    alert('Item link copied to clipboard and marked as Shared!');
  }

  if (!item) return null;

  const customAlbums = albums.filter((a) => a.type === 'custom');

  return (
    <div className="fixed inset-0 bg-black/95 z-50 flex flex-col text-white">
      {/* Top Toolbar (Exact order: Edit | AI Edit | Share | Add to album (+) | Delete) */}
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-950/90">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-300"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{item.file_name}</p>
            <p className="text-xs text-slate-400">
              Uploaded by @{item.profiles?.username || 'member'} •{' '}
              {new Date(item.taken_at).toLocaleDateString()}
            </p>
          </div>
        </div>

        {/* Ordered Action Buttons */}
        <div className="flex items-center gap-1 sm:gap-2">
          {canEdit && (
            <>
              <button
                onClick={() =>
                  onOpenEditor
                    ? onOpenEditor(item)
                    : alert('Non-destructive Editor unlocks in Phase 2!')
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs sm:text-sm font-medium"
              >
                <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
                <span className="hidden sm:inline">Edit</span>
              </button>

              {aiEnabled && onOpenAiEditor && (
                <button
                  onClick={() => onOpenAiEditor(item)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs sm:text-sm font-medium"
                >
                  <Sparkles className="w-4 h-4" />
                  <span className="hidden sm:inline">AI Edit</span>
                </button>
              )}

              <button
                onClick={handleShareAction}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs sm:text-sm font-medium"
              >
                <Share2 className="w-4 h-4 text-emerald-400" />
                <span className="hidden sm:inline">Share</span>
              </button>

              <div className="relative">
                <button
                  onClick={() => setShowAlbumMenu((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs sm:text-sm font-medium"
                >
                  <FolderPlus className="w-4 h-4 text-emerald-400" />
                  <span className="hidden sm:inline">Add to album (+)</span>
                </button>

                {showAlbumMenu && (
                  <div className="absolute right-0 mt-2 w-64 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl p-3 z-30 space-y-3">
                    <p className="text-xs font-semibold text-slate-300">Add to Custom Albums</p>
                    <div className="max-h-40 overflow-y-auto space-y-1">
                      {customAlbums.length === 0 ? (
                        <p className="text-xs text-slate-500">No custom albums yet.</p>
                      ) : (
                        customAlbums.map((alb) => (
                          <button
                            key={alb.id}
                            onClick={() => toggleAlbum(alb)}
                            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-xs text-left"
                          >
                            <span className="truncate">{alb.name}</span>
                            {itemAlbumIds.has(alb.id) && (
                              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                            )}
                          </button>
                        ))
                      )}
                    </div>
                    <form
                      onSubmit={handleCreateCustomAlbum}
                      className="flex gap-1.5 pt-2 border-t border-slate-800"
                    >
                      <input
                        type="text"
                        placeholder="New album..."
                        value={newAlbumName}
                        onChange={(e) => setNewAlbumName(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs outline-none"
                      />
                      <button className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold">
                        +
                      </button>
                    </form>
                  </div>
                )}
              </div>

              <button
                onClick={handleMoveToTrash}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 text-red-400 text-xs sm:text-sm font-medium"
              >
                <Trash2 className="w-4 h-4" />
                <span className="hidden sm:inline">Delete</span>
              </button>
            </>
          )}

          {signedUrl && (
            <a
              href={signedUrl}
              download={item.file_name}
              target="_blank"
              rel="noreferrer"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
              title="Download original"
            >
              <Download className="w-4 h-4" />
            </a>
          )}

          <button
            onClick={() => setShowHistory((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium ${
              showHistory ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 hover:bg-slate-700'
            }`}
          >
            <History className="w-4 h-4" />
            <span className="hidden sm:inline">History</span>
          </button>
        </div>
      </div>

      {/* Main Viewer Body + Optional History Drawer */}
      <div className="flex-1 flex overflow-hidden relative">
        <div className="flex-1 flex items-center justify-center p-4 relative select-none">
          {prevItem && (
            <button
              onClick={() => onSelectItem(prevItem)}
              className="absolute left-3 p-2.5 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-slate-700 z-10"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          {!signedUrl ? (
            <p className="text-slate-400 text-sm">Loading media...</p>
          ) : item.file_type === 'video' ? (
            <video
              src={signedUrl}
              controls
              autoPlay
              className="max-h-full max-w-full rounded-lg shadow-2xl"
            />
          ) : (
            <img
              src={signedUrl}
              alt={item.file_name}
              className="max-h-full max-w-full object-contain rounded-lg shadow-2xl"
            />
          )}

          {nextItem && (
            <button
              onClick={() => onSelectItem(nextItem)}
              className="absolute right-3 p-2.5 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-slate-700 z-10"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Item History Drawer */}
        {showHistory && (
          <aside className="w-80 border-l border-slate-800 bg-slate-900 p-4 overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm">Item History</h3>
              <button onClick={() => setShowHistory(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Immutable audit trail (cannot be edited or deleted).
            </p>
            <div className="space-y-3">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-slate-800/70 border border-slate-700/60 text-xs space-y-1"
                >
                  <div className="flex justify-between items-center">
                    <span className="font-semibold uppercase text-emerald-400">
                      {log.action.replaceAll('_', ' ')}
                    </span>
                    <span className="text-slate-400">
                      {new Date(log.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-slate-300">
                    By <span className="font-medium">@{log.profiles?.username || 'user'}</span> on{' '}
                    {new Date(log.created_at).toLocaleDateString()}
                  </p>
                  {log.details?.album_name && (
                    <p className="text-slate-400">Album: {log.details.album_name}</p>
                  )}
                  {log.details?.prompt && (
                    <p className="text-slate-400">Prompt: {log.details.prompt}</p>
                  )}
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}