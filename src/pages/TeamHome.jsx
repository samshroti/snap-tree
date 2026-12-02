import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Settings,
  Trash2,
  Activity,
  Folder,
  FolderPlus,
  Users,
  Image as ImageIcon,
  Film,
  Share2,
  EyeOff,
  Layers,
  CheckCircle2,
  CheckSquare,
  Square,
  Download,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { getSignedMediaUrl } from '../utils/mediaUtils';
import MediaUploader from '../components/MediaUploader';
import MediaViewer from '../components/MediaViewer';
import MediaEditor from '../components/MediaEditor';
import ShareModal from '../components/ShareModal';
import AiEditorModal from '../components/AiEditorModal';

export default function TeamHome() {
  const { teamId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  const [team, setTeam] = useState(null);
  const [myRole, setMyRole] = useState(null);
  const [albums, setAlbums] = useState([]);
  const [selectedAlbumId, setSelectedAlbumId] = useState(null);
  const [mediaList, setMediaList] = useState([]);
  const [thumbUrls, setThumbUrls] = useState({});
  const [activeMedia, setActiveMedia] = useState(null);
  const [editingMedia, setEditingMedia] = useState(null);
  const [sharingMedia, setSharingMedia] = useState(null);
  const [aiEditingMedia, setAiEditingMedia] = useState(null);
  const [newAlbumName, setNewAlbumName] = useState('');
  const [showNewAlbum, setShowNewAlbum] = useState(false);
  const [loading, setLoading] = useState(true);

  // Multi-select state
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [bulkAlbumTarget, setBulkAlbumTarget] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  const canEdit = ['owner', 'admin', 'editor'].includes(myRole);
  const isAdminOrOwner = ['owner', 'admin'].includes(myRole);

  async function loadTeamAndAlbums() {
    const [{ data: teamData }, { data: roleData }, { data: albumData }] = await Promise.all([
      supabase.from('teams').select('*').eq('id', teamId).single(),
      supabase
        .from('team_members')
        .select('role')
        .eq('team_id', teamId)
        .eq('user_id', user.id)
        .single(),
      supabase
        .from('albums')
        .select('*')
        .eq('team_id', teamId)
        .order('created_at', { ascending: true }),
    ]);

    if (teamData) setTeam(teamData);
    if (roleData) setMyRole(roleData.role);
    if (albumData) {
      setAlbums(albumData);
      if (!selectedAlbumId) {
        const allAlb = albumData.find((a) => a.system_key === 'all') || albumData[0];
        if (allAlb) setSelectedAlbumId(allAlb.id);
      }
    }
  }

  async function loadMediaForAlbum(albumId) {
    if (!albumId) return;
    setLoading(true);
    setSelectedIds(new Set());

    const { data: links } = await supabase
      .from('album_items')
      .select(`
        media_items (
          *,
          profiles!media_items_uploader_id_fkey(username)
        )
      `)
      .eq('album_id', albumId);

    const validItems = (links || [])
      .map((row) => row.media_items)
      .filter((m) => m && !m.deleted_at)
      .sort((a, b) => b.sort_order - a.sort_order);

    setMediaList(validItems);

    const urlMap = {};
    for (const m of validItems) {
      urlMap[m.id] = await getSignedMediaUrl(m.thumb_path || m.file_path);
    }
    setThumbUrls(urlMap);

    const deepMediaId = searchParams.get('media');
    if (deepMediaId) {
      const found = validItems.find((i) => i.id === deepMediaId);
      if (found) setActiveMedia(found);
      searchParams.delete('media');
      setSearchParams(searchParams, { replace: true });
    }

    setLoading(false);
  }

  useEffect(() => {
    if (user && teamId) loadTeamAndAlbums();
  }, [user, teamId]);

  useEffect(() => {
    if (selectedAlbumId) loadMediaForAlbum(selectedAlbumId);
  }, [selectedAlbumId]);

  async function handleCreateAlbum(e) {
    e.preventDefault();
    if (!newAlbumName.trim() || !canEdit) return;
    const { data, error } = await supabase
      .from('albums')
      .insert({
        team_id: teamId,
        name: newAlbumName.trim(),
        type: 'custom',
        created_by: user.id,
      })
      .select()
      .single();

    if (!error && data) {
      setNewAlbumName('');
      setShowNewAlbum(false);
      await loadTeamAndAlbums();
      setSelectedAlbumId(data.id);
    }
  }

  function toggleSelectItem(id, e) {
    if (e) e.stopPropagation();
    setSelectMode(true);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelectedIds(new Set());
    setBulkAlbumTarget('');
  }

  async function handleBulkDownload() {
    if (selectedIds.size === 0) return;
    setBulkBusy(true);
    const chosen = mediaList.filter((m) => selectedIds.has(m.id));
    for (const item of chosen) {
      const url = await getSignedMediaUrl(item.file_path);
      if (url) {
        const a = document.createElement('a');
        a.href = url;
        a.download = item.file_name;
        a.target = '_blank';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    }
    setBulkBusy(false);
  }

  async function handleBulkAddToAlbum(albumId) {
    if (!albumId || selectedIds.size === 0 || !canEdit) return;
    setBulkBusy(true);
    const targetAlb = albums.find((a) => a.id === albumId);
    const ids = Array.from(selectedIds);

    await supabase.from('album_items').upsert(
      ids.map((media_id) => ({
        album_id: albumId,
        media_id,
        added_by: user.id,
      }))
    );

    await supabase.from('activity_logs').insert(
      ids.map((media_id) => ({
        team_id: teamId,
        media_id,
        actor_id: user.id,
        action: 'added_to_album',
        details: { album_name: targetAlb?.name || 'Album', bulk: true },
      }))
    );

    setBulkBusy(false);
    exitSelectMode();
    await loadMediaForAlbum(selectedAlbumId);
  }

  async function handleBulkDelete() {
    if (selectedIds.size === 0 || !canEdit) return;
    if (!window.confirm(`Move ${selectedIds.size} selected item(s) to Trash?`)) return;
    setBulkBusy(true);
    const ids = Array.from(selectedIds);

    await supabase
      .from('media_items')
      .update({ deleted_at: new Date().toISOString(), deleted_by: user.id })
      .in('id', ids);

    await supabase.from('activity_logs').insert(
      ids.map((media_id) => ({
        team_id: teamId,
        media_id,
        actor_id: user.id,
        action: 'deleted',
        details: { bulk: true },
      }))
    );

    setBulkBusy(false);
    exitSelectMode();
    await loadMediaForAlbum(selectedAlbumId);
  }

  const systemOrder = ['all', 'photos', 'videos', 'shared', 'not_shared'];
  const systemAlbums = systemOrder
    .map((key) => albums.find((a) => a.system_key === key))
    .filter(Boolean);
  const memberAlbums = albums.filter((a) => a.type === 'member');
  const customAlbums = albums.filter((a) => a.type === 'custom');
  const currentAlbum = albums.find((a) => a.id === selectedAlbumId);

  function getSystemIcon(key) {
    switch (key) {
      case 'all':
        return Layers;
      case 'photos':
        return ImageIcon;
      case 'videos':
        return Film;
      case 'shared':
        return Share2;
      case 'not_shared':
        return EyeOff;
      default:
        return Folder;
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      {/* Top Navbar */}
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/teams"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 shrink-0"
              title="Back to Team Picker"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-lg truncate">{team?.name || 'Team'}</h1>
                {team?.status === 'completed' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <CheckCircle2 className="w-3 h-3" /> Completed
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 capitalize">Role: {myRole}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAdminOrOwner && (
              <Link
                to={`/team/${teamId}/activity`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs sm:text-sm"
              >
                <Activity className="w-4 h-4 text-emerald-400" />
                <span className="hidden sm:inline">Activity Log</span>
              </Link>
            )}
            <Link
              to={`/team/${teamId}/trash`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs sm:text-sm"
            >
              <Trash2 className="w-4 h-4 text-slate-300" />
              <span className="hidden sm:inline">Trash</span>
            </Link>
            <Link
              to={`/team/${teamId}/settings`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs sm:text-sm"
            >
              <Settings className="w-4 h-4 text-slate-300" />
              <span className="hidden sm:inline">Settings</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Bulk Action Bar when Multi-Select is active */}
      {selectMode && (
        <div className="bg-emerald-950/90 border-b border-emerald-700/60 sticky top-[61px] z-20">
          <div className="max-w-7xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={exitSelectMode}
                className="p-1.5 rounded-lg hover:bg-emerald-900 text-emerald-200"
              >
                <X className="w-4 h-4" />
              </button>
              <span className="text-sm font-semibold text-emerald-200">
                {selectedIds.size} selected
              </span>
              <button
                onClick={() =>
                  setSelectedIds(
                    selectedIds.size === mediaList.length
                      ? new Set()
                      : new Set(mediaList.map((m) => m.id))
                  )
                }
                className="text-xs text-emerald-300 underline"
              >
                {selectedIds.size === mediaList.length ? 'Deselect all' : 'Select all'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                disabled={selectedIds.size === 0 || bulkBusy}
                onClick={handleBulkDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-xs font-medium"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" /> Download
              </button>

              {canEdit && customAlbums.length > 0 && (
                <select
                  disabled={selectedIds.size === 0 || bulkBusy}
                  value={bulkAlbumTarget}
                  onChange={(e) => {
                    setBulkAlbumTarget(e.target.value);
                    handleBulkAddToAlbum(e.target.value);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 disabled:opacity-40 text-xs"
                >
                  <option value="">+ Add to album...</option>
                  {customAlbums.map((alb) => (
                    <option key={alb.id} value={alb.id}>
                      {alb.name}
                    </option>
                  ))}
                </select>
              )}

              {canEdit && (
                <button
                  disabled={selectedIds.size === 0 || bulkBusy}
                  onClick={handleBulkDelete}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 disabled:opacity-40 text-xs font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Move to Trash
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Layout */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 flex flex-col lg:flex-row gap-6">
        {/* Albums Sidebar */}
        <aside className="lg:w-64 shrink-0 space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2 px-2">
              Library
            </p>
            <div className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0">
              {systemAlbums.map((alb) => {
                const Icon = getSystemIcon(alb.system_key);
                const active = alb.id === selectedAlbumId;
                return (
                  <button
                    key={alb.id}
                    onClick={() => setSelectedAlbumId(alb.id)}
                    className={`shrink-0 flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
                      active
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:bg-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{alb.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Albums */}
          <div>
            <div className="flex items-center justify-between px-2 mb-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Albums
              </p>
              {canEdit && (
                <button
                  onClick={() => setShowNewAlbum((v) => !v)}
                  className="text-emerald-400 hover:text-emerald-300 p-1"
                  title="Create custom album"
                >
                  <FolderPlus className="w-4 h-4" />
                </button>
              )}
            </div>

            {showNewAlbum && (
              <form onSubmit={handleCreateAlbum} className="mb-2 flex gap-1.5 px-1">
                <input
                  type="text"
                  autoFocus
                  placeholder="Album name..."
                  value={newAlbumName}
                  onChange={(e) => setNewAlbumName(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs outline-none"
                />
                <button className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold">
                  Add
                </button>
              </form>
            )}

            <div className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0">
              {customAlbums.length === 0 ? (
                <p className="text-xs text-slate-600 px-2">No custom albums</p>
              ) : (
                customAlbums.map((alb) => (
                  <button
                    key={alb.id}
                    onClick={() => setSelectedAlbumId(alb.id)}
                    className={`shrink-0 flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
                      alb.id === selectedAlbumId
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:bg-slate-900'
                    }`}
                  >
                    <Folder className="w-4 h-4 shrink-0" />
                    <span className="truncate">{alb.name}</span>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Per-Member Username Albums */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2 px-2">
              Members
            </p>
            <div className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0">
              {memberAlbums.map((alb) => (
                <button
                  key={alb.id}
                  onClick={() => setSelectedAlbumId(alb.id)}
                  className={`shrink-0 flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
                    alb.id === selectedAlbumId
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span className="truncate">@{alb.name}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Gallery Main Area */}
        <main className="flex-1 space-y-6 min-w-0">
          {canEdit && team?.status === 'active' && (
            <MediaUploader
              teamId={teamId}
              onUploadComplete={() => loadMediaForAlbum(selectedAlbumId)}
            />
          )}

          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold">
              {currentAlbum?.type === 'member' ? `@${currentAlbum.name}` : currentAlbum?.name || 'Gallery'}
            </h2>
            <div className="flex items-center gap-3">
              {mediaList.length > 0 && (
                <button
                  onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                    selectMode
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  {selectMode ? 'Cancel Select' : 'Select'}
                </button>
              )}
              <span className="text-xs text-slate-400">
                {mediaList.length} {mediaList.length === 1 ? 'item' : 'items'}
              </span>
            </div>
          </div>

          {loading ? (
            <p className="text-slate-400 text-sm">Loading media...</p>
          ) : mediaList.length === 0 ? (
            <div className="p-14 rounded-2xl border border-dashed border-slate-800 text-center text-slate-400 text-sm">
              No photos or videos in this album yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {mediaList.map((item) => {
                const isSelected = selectedIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    onClick={() =>
                      selectMode ? toggleSelectItem(item.id) : setActiveMedia(item)
                    }
                    className={`cursor-pointer group aspect-square rounded-xl bg-slate-900 border overflow-hidden relative transition ${
                      isSelected
                        ? 'border-emerald-400 ring-2 ring-emerald-400/60'
                        : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {thumbUrls[item.id] ? (
                      <img
                        src={thumbUrls[item.id]}
                        alt={item.file_name}
                        loading="lazy"
                        className={`w-full h-full object-cover transition duration-300 ${
                          isSelected ? 'scale-95 rounded-lg' : 'group-hover:scale-105'
                        }`}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
                        {item.file_name}
                      </div>
                    )}

                    {/* Multi-select checkbox */}
                    <button
                      type="button"
                      onClick={(e) => toggleSelectItem(item.id, e)}
                      className={`absolute top-2 left-2 p-1 rounded-md transition ${
                        isSelected || selectMode
                          ? 'opacity-100 bg-black/75 text-emerald-400'
                          : 'opacity-0 group-hover:opacity-100 bg-black/60 text-white'
                      }`}
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>

                    {item.file_type === 'video' && (
                      <span className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/70 text-white">
                        <Film className="w-3.5 h-3.5" />
                      </span>
                    )}

                    <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/80 via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition text-left">
                      <p className="text-[11px] font-medium truncate text-white">{item.file_name}</p>
                      <p className="text-[10px] text-slate-300">
                        @{item.profiles?.username || 'member'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {/* Fullscreen Media Viewer */}
      {activeMedia && !editingMedia && !aiEditingMedia && (
        <MediaViewer
          item={activeMedia}
          items={mediaList}
          onSelectItem={setActiveMedia}
          onClose={() => setActiveMedia(null)}
          canEdit={canEdit}
          aiEnabled={Boolean(team?.ai_enabled)}
          albums={albums}
          onRefresh={() => loadMediaForAlbum(selectedAlbumId)}
          onOpenEditor={(mediaToEdit) => setEditingMedia(mediaToEdit)}
          onOpenAiEditor={(mediaForAi) => setAiEditingMedia(mediaForAi)}
          onOpenShare={(mediaToShare) => setSharingMedia(mediaToShare)}
        />
      )}

      {/* Non-Destructive Step-Based Editor */}
      {editingMedia && (
        <MediaEditor
          item={editingMedia}
          onClose={() => setEditingMedia(null)}
          onSaved={async () => {
            setEditingMedia(null);
            setActiveMedia(null);
            await loadMediaForAlbum(selectedAlbumId);
          }}
        />
      )}

      {/* Dual-Mode Share Modal */}
      {sharingMedia && (
        <ShareModal
          item={sharingMedia}
          albums={albums}
          isAdminOrOwner={isAdminOrOwner}
          onClose={() => setSharingMedia(null)}
          onShared={() => loadMediaForAlbum(selectedAlbumId)}
        />
      )}

      {/* AI Studio Modal */}
      {aiEditingMedia && (
        <AiEditorModal
          item={aiEditingMedia}
          onClose={() => setAiEditingMedia(null)}
          onSaved={async () => {
            setAiEditingMedia(null);
            setActiveMedia(null);
            await loadMediaForAlbum(selectedAlbumId);
          }}
        />
      )}
    </div>
  );
}