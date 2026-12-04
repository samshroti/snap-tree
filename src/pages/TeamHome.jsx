import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { teamService } from '../services/teamService';
import { mediaService } from '../services/mediaService';
import { useRolePermissions } from '../hooks/useRolePermissions';
import {
  ArrowLeft,
  Upload,
  Loader2,
  Trash2,
  Download,
  CheckSquare,
  Square,
  Film,
  Image as ImageIcon,
  Lock,
  CheckCircle2,
  X,
  FolderOpen,
  SlidersHorizontal,
} from 'lucide-react';

export default function TeamHome() {
  const { teamId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Team & role state
  const [team, setTeam] = useState(null);
  const [role, setRole] = useState(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');

  // Paginated media gallery state
  const [mediaItems, setMediaItems] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // Upload state
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  // Selection & Lightbox preview state
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [activeMedia, setActiveMedia] = useState(null);
  const [fullResUrl, setFullResUrl] = useState(null);
  const [loadingFullRes, setLoadingFullRes] = useState(false);

  // Infinite scroll sentinel
  const sentinelRef = useRef(null);

  const perms = useRolePermissions(role, team?.status);

  // Load team details + first page of media
  useEffect(() => {
    let active = true;

    const init = async () => {
      if (!user || !teamId) return;
      setInitialLoading(true);
      setError('');

      try {
        const [{ team: teamData, role: userRole }, firstPage] = await Promise.all([
          teamService.getTeamWithCurrentRole(teamId, user.id),
          mediaService.fetchTeamMediaPage({ teamId }),
        ]);

        if (!active) return;

        if (!userRole) {
          navigate('/teams', { replace: true });
          return;
        }

        setTeam(teamData);
        setRole(userRole);
        setMediaItems(firstPage.items);
        setNextCursor(firstPage.nextCursor);
      } catch (err) {
        if (active) setError(err.message || 'Failed to load team workspace.');
      } finally {
        if (active) setInitialLoading(false);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, [teamId, user, navigate]);

  // Load next cursor page
  const loadMoreMedia = useCallback(async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await mediaService.fetchTeamMediaPage({
        teamId,
        cursor: nextCursor,
      });
      setMediaItems((prev) => [...prev, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(err.message || 'Failed to load more media.');
    } finally {
      setLoadingMore(false);
    }
  }, [teamId, nextCursor, loadingMore]);

  // IntersectionObserver for automatic infinite scroll
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !nextCursor) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMoreMedia();
        }
      },
      { rootMargin: '250px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [nextCursor, loadMoreMedia]);

  // Upload files (generates 400px WebP thumbnails client-side & batch-signs URLs)
  const handleFilesSelected = async (fileList) => {
    const files = Array.from(fileList || []).filter(
      (f) => f.type.startsWith('image/') || f.type.startsWith('video/')
    );
    if (files.length === 0 || !perms.canUpload) return;

    setUploading(true);
    setError('');
    setUploadProgress(`Optimizing & uploading ${files.length} file${files.length > 1 ? 's' : ''}...`);

    try {
      const newItems = await mediaService.uploadFiles({
        teamId,
        userId: user.id,
        files,
      });
      setMediaItems((prev) => [...newItems, ...prev]);
    } catch (err) {
      setError(err.message || 'Upload failed. Please check storage permissions.');
    } finally {
      setUploading(false);
      setUploadProgress('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Drag & Drop handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    if (perms.canUpload) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (perms.canUpload && e.dataTransfer.files?.length) {
      handleFilesSelected(e.dataTransfer.files);
    }
  };

  // Multi-select helpers
  const toggleSelect = (id, e) => {
    e?.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    if (selectedIds.size === mediaItems.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(mediaItems.map((m) => m.id)));
    }
  };

  // Soft-delete selected items to 30-day Trash
  const handleMoveToTrash = async (idsToTrash) => {
    const ids = Array.from(idsToTrash);
    if (ids.length === 0 || !perms.canDeleteMedia) return;

    try {
      await mediaService.moveToTrash(ids);
      setMediaItems((prev) => prev.filter((item) => !ids.includes(item.id)));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
      if (activeMedia && ids.includes(activeMedia.id)) {
        setActiveMedia(null);
        setFullResUrl(null);
      }
    } catch (err) {
      setError(err.message || 'Failed to move items to Trash.');
    }
  };

  // Open full-resolution preview on demand
  const handleOpenPreview = async (item) => {
    setActiveMedia(item);
    setFullResUrl(null);
    setLoadingFullRes(true);
    try {
      const signed = await mediaService.getFullResUrl(item.storage_path);
      setFullResUrl(signed);
    } catch (err) {
      setFullResUrl(item.previewUrl || null);
    } finally {
      setLoadingFullRes(false);
    }
  };

  // Download full-res file
  const handleDownload = async (item, e) => {
    e?.stopPropagation();
    try {
      const url = await mediaService.getFullResUrl(item.storage_path);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.file_name || 'snap-tree-media';
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setError(err.message || 'Failed to download file.');
    }
  };

  if (initialLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
        <span>Loading workspace...</span>
      </div>
    );
  }

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="min-h-screen bg-slate-950 text-slate-100 pb-20"
    >
      {/* Top Workspace Header */}
      <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/teams"
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition"
              title="Back to Teams"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold truncate">{team?.name || 'Team Workspace'}</h1>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide ${
                    perms.isCompleted
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  {perms.isCompleted ? 'Completed (Read-Only)' : role}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {mediaItems.length} item{mediaItems.length === 1 ? '' : 's'} loaded
              </p>
            </div>
          </div>

          {/* Primary Upload Action */}
          <div className="flex items-center gap-2.5">
            {perms.canUpload ? (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  onChange={(e) => handleFilesSelected(e.target.files)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm flex items-center gap-2 transition disabled:opacity-50 cursor-pointer"
                >
                  {uploading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>{uploading ? 'Uploading...' : 'Upload Media'}</span>
                </button>
              </>
            ) : (
              <div className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-400 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                <span>{perms.isCompleted ? 'Workspace locked' : 'View-only access'}</span>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError('')} className="text-red-300 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {uploadProgress && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2.5">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>{uploadProgress}</span>
          </div>
        )}

        {/* Drag-and-Drop Upload Zone (visible for Owners & Editors on Ongoing teams) */}
        {perms.canUpload && (
          <div
            onClick={() => !uploading && fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-6 text-center transition cursor-pointer ${
              isDragging
                ? 'border-emerald-400 bg-emerald-500/10'
                : 'border-slate-800 bg-slate-900/40 hover:border-slate-700 hover:bg-slate-900/70'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mx-auto mb-2.5">
              <Upload className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium text-slate-200">
              Drag & drop photos or videos here, or <span className="text-emerald-400 underline">browse files</span>
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Auto-generates fast 400px WebP thumbnails while preserving full-resolution originals
            </p>
          </div>
        )}

        {/* Bulk Selection Toolbar */}
        {mediaItems.length > 0 && (
          <div className="flex items-center justify-between gap-3 py-2 px-3 rounded-xl bg-slate-900/70 border border-slate-800/80">
            <button
              type="button"
              onClick={selectAllVisible}
              className="flex items-center gap-2 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
            >
              {selectedIds.size === mediaItems.length ? (
                <CheckSquare className="w-4 h-4 text-emerald-400" />
              ) : (
                <Square className="w-4 h-4 text-slate-500" />
              )}
              <span>
                {selectedIds.size > 0
                  ? `${selectedIds.size} selected`
                  : 'Select All'}
              </span>
            </button>

            {selectedIds.size > 0 && perms.canDeleteMedia && (
              <button
                type="button"
                onClick={() => handleMoveToTrash(selectedIds)}
                className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-400 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Move {selectedIds.size} to Trash</span>
              </button>
            )}
          </div>
        )}

        {/* Empty State */}
        {mediaItems.length === 0 && !uploading && (
          <div className="text-center py-20 px-4 rounded-2xl bg-slate-900/40 border border-slate-800/70">
            <FolderOpen className="w-10 h-10 text-slate-600 mx-auto mb-3" />
            <h2 className="text-base font-semibold text-slate-200">No media in this team yet</h2>
            <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
              {perms.canUpload
                ? 'Upload your first batch of photos or videos above to start building your shared team gallery.'
                : 'No photos or videos have been uploaded to this workspace yet.'}
            </p>
          </div>
        )}

        {/* Responsive Media Grid (Renders lightweight batched WebP thumbnails) */}
        {mediaItems.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
            {mediaItems.map((item) => {
              const isSelected = selectedIds.has(item.id);
              const isVideo = item.mime_type?.startsWith('video/');

              return (
                <div
                  key={item.id}
                  onClick={() => handleOpenPreview(item)}
                  className={`group relative aspect-square rounded-2xl overflow-hidden bg-slate-900 border transition cursor-pointer ${
                    isSelected
                      ? 'border-emerald-400 ring-2 ring-emerald-400/40'
                      : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {item.previewUrl ? (
                    isVideo ? (
                      <video
                        src={item.previewUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={item.previewUrl}
                        alt={item.file_name}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    )
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-600">
                      {isVideo ? <Film className="w-8 h-8" /> : <ImageIcon className="w-8 h-8" />}
                    </div>
                  )}

                  {/* Top-left selection checkbox */}
                  <button
                    type="button"
                    onClick={(e) => toggleSelect(item.id, e)}
                    className={`absolute top-2.5 left-2.5 p-1.5 rounded-lg backdrop-blur-md transition cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-950/60 text-white opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>

                  {/* Top-right video badge */}
                  {isVideo && (
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-slate-950/75 backdrop-blur-md text-[10px] font-semibold text-slate-200 flex items-center gap-1">
                      <Film className="w-3 h-3 text-emerald-400" />
                      VIDEO
                    </span>
                  )}

                  {/* Bottom hover bar */}
                  <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent opacity-0 group-hover:opacity-100 transition flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-200 truncate">{item.file_name}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => handleDownload(item, e)}
                        title="Download original"
                        className="p-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-slate-200 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      {perms.canDeleteMedia && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveToTrash([item.id]);
                          }}
                          title="Move to Trash"
                          className="p-1.5 rounded-lg bg-slate-900/90 hover:bg-red-500/20 text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Cursor Pagination Infinite Scroll Sentinel */}
        <div ref={sentinelRef} className="h-10 flex items-center justify-center">
          {loadingMore && (
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
              <span>Loading older media...</span>
            </div>
          )}
        </div>
      </main>

      {/* Full-Resolution Lightbox Modal */}
      {activeMedia && (
        <div
          onClick={() => {
            setActiveMedia(null);
            setFullResUrl(null);
          }}
          className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex flex-col"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="h-14 px-4 sm:px-6 border-b border-slate-800 flex items-center justify-between"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{activeMedia.file_name}</p>
              {activeMedia.width && activeMedia.height && (
                <p className="text-[11px] text-slate-400">
                  {activeMedia.width} × {activeMedia.height}px
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => handleDownload(activeMedia, e)}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Original</span>
              </button>
              {perms.canDeleteMedia && (
                <button
                  type="button"
                  onClick={() => handleMoveToTrash([activeMedia.id])}
                  className="px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-400 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Trash</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveMedia(null);
                  setFullResUrl(null);
                }}
                className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="flex-1 flex items-center justify-center p-4 overflow-hidden"
          >
            {loadingFullRes ? (
              <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
            ) : activeMedia.mime_type?.startsWith('video/') ? (
              <video
                src={fullResUrl || activeMedia.previewUrl}
                controls
                autoPlay
                className="max-h-full max-w-full rounded-xl"
              />
            ) : (
              <img
                src={fullResUrl || activeMedia.previewUrl}
                alt={activeMedia.file_name}
                className="max-h-full max-w-full object-contain rounded-xl"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}