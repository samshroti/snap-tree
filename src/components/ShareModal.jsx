import { useEffect, useState } from 'react';
import { X, Link2, Share, Copy, Check, Trash2, Download } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { getSignedMediaUrl } from '../utils/mediaUtils';

export default function ShareModal({ item, albums = [], isAdminOrOwner, onClose, onShared }) {
  const { user } = useAuth();
  const [links, setLinks] = useState([]);
  const [copiedId, setCopiedId] = useState(null);
  const [busy, setBusy] = useState(false);

  async function loadLinks() {
    const { data } = await supabase
      .from('shared_links')
      .select('id, token, created_at, expires_at')
      .eq('media_id', item.id)
      .order('created_at', { ascending: false });
    setLinks(data || []);
  }

  useEffect(() => {
    if (item?.id) loadLinks();
  }, [item?.id]);

  async function markItemAsShared(method, extraDetails = {}) {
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
      details: { method, ...extraDetails },
    });

    if (onShared) await onShared();
  }

  async function handleGenerateLink() {
    setBusy(true);
    try {
      const { data, error } = await supabase
        .from('shared_links')
        .insert({
          team_id: item.team_id,
          media_id: item.id,
          created_by: user.id,
        })
        .select()
        .single();

      if (error) throw error;

      const shareUrl = `${window.location.origin}/team/${item.team_id}?media=${item.id}&share=${data.token}`;
      await navigator.clipboard?.writeText(shareUrl);
      setCopiedId(data.id);
      setTimeout(() => setCopiedId(null), 2500);

      await markItemAsShared('in_app_link', { token: data.token });
      await loadLinks();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyExisting(link) {
    const shareUrl = `${window.location.origin}/team/${item.team_id}?media=${item.id}&share=${link.token}`;
    await navigator.clipboard?.writeText(shareUrl);
    setCopiedId(link.id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function handleRevokeLink(linkId) {
    await supabase.from('shared_links').delete().eq('id', linkId);
    await loadLinks();
  }

  async function handleNativeFileShare() {
    setBusy(true);
    try {
      const signedUrl = await getSignedMediaUrl(item.file_path);
      if (!signedUrl) throw new Error('Could not fetch media file.');

      const res = await fetch(signedUrl);
      const blob = await res.blob();
      const file = new File([blob], item.file_name, {
        type: item.mime_type || blob.type || 'application/octet-stream',
      });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: item.file_name,
          text: 'Shared via Snap Tree',
          files: [file],
        });
        await markItemAsShared('native_file_share');
      } else {
        // Desktop browser fallback: download file directly so user can send it
        const a = document.createElement('a');
        a.href = signedUrl;
        a.download = item.file_name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        await markItemAsShared('file_download_share');
      }
    } catch (err) {
      if (err.name !== 'AbortError') alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50 text-white">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold">Share Media</h3>
            <p className="text-xs text-slate-400 truncate max-w-sm">{item.file_name}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode 1: In-App Share Link */}
        <div className="p-4 rounded-xl bg-slate-800/60 border border-slate-700/70 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-emerald-400" /> In-App Share Link
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                Copies a direct team link and moves this item to the Shared album.
              </p>
            </div>
            <button
              disabled={busy}
              onClick={handleGenerateLink}
              className="shrink-0 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold"
            >
              Create & Copy Link
            </button>
          </div>

          {links.length > 0 && (
            <div className="pt-2 border-t border-slate-700/70 space-y-2 max-h-36 overflow-y-auto">
              {links.map((lk) => (
                <div
                  key={lk.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-900 text-xs"
                >
                  <span className="font-mono text-slate-300 truncate">...share={lk.token}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleCopyExisting(lk)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-emerald-400"
                    >
                      {copiedId === lk.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedId === lk.id ? 'Copied' : 'Copy'}
                    </button>
                    {isAdminOrOwner && (
                      <button
                        onClick={() => handleRevokeLink(lk.id)}
                        title="Revoke link"
                        className="p-1 rounded hover:bg-red-500/20 text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Mode 2: Native Device / File Share */}
        <div className="p-4 rounded-xl bg-slate-800/60 border border-slate-700/70 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold flex items-center gap-1.5">
              <Share className="w-4 h-4 text-emerald-400" /> Share File Directly
            </p>
            <p className="text-xs text-slate-400 mt-0.5">
              Opens your device share sheet (or downloads the file on desktop) and logs sharing.
            </p>
          </div>
          <button
            disabled={busy}
            onClick={handleNativeFileShare}
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs font-semibold"
          >
            {navigator.canShare ? <Share className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
            Share File
          </button>
        </div>
      </div>
    </div>
  );
}