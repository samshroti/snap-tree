import { useRef, useState } from 'react';
import { Upload, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { generateThumbnail } from '../utils/mediaUtils';

export default function MediaUploader({ teamId, onUploadComplete }) {
  const { user } = useAuth();
  const fileInputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [uploads, setUploads] = useState([]); // { id, name, progress, status, error }

  async function processFiles(fileList) {
    const validFiles = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') || f.type.startsWith('video/')
    );
    if (!validFiles.length) return;

    const batch = validFiles.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      name: file.name,
      progress: 5,
      status: 'uploading',
      error: null,
    }));

    setUploads((prev) => [...batch, ...prev]);

    for (const item of batch) {
      try {
        const isVideo = item.file.type.startsWith('video/');
        const ext = item.file.name.split('.').pop() || (isVideo ? 'mp4' : 'jpg');
        const baseId = crypto.randomUUID();
        const filePath = `${teamId}/originals/${baseId}.${ext}`;
        const thumbPath = `${teamId}/thumbs/${baseId}.jpg`;

        // 1. Generate thumbnail (25%)
        const thumbBlob = await generateThumbnail(item.file);
        setUploads((prev) =>
          prev.map((u) => (u.id === item.id ? { ...u, progress: 30 } : u))
        );

        // 2. Upload thumbnail if generated (50%)
        let uploadedThumbPath = null;
        if (thumbBlob) {
          const { error: thumbErr } = await supabase.storage
            .from('team-media')
            .upload(thumbPath, thumbBlob, { contentType: 'image/jpeg' });
          if (!thumbErr) uploadedThumbPath = thumbPath;
        }
        setUploads((prev) =>
          prev.map((u) => (u.id === item.id ? { ...u, progress: 55 } : u))
        );

        // 3. Upload original file (85%)
        const { error: origErr } = await supabase.storage
          .from('team-media')
          .upload(filePath, item.file, { contentType: item.file.type });
        if (origErr) throw origErr;

        setUploads((prev) =>
          prev.map((u) => (u.id === item.id ? { ...u, progress: 85 } : u))
        );

        // 4. Insert DB row (triggers auto-albums + activity log)
        const takenAt = item.file.lastModified
          ? new Date(item.file.lastModified).toISOString()
          : new Date().toISOString();

        const { error: dbErr } = await supabase.from('media_items').insert({
          team_id: teamId,
          uploader_id: user.id,
          file_path: filePath,
          thumb_path: uploadedThumbPath,
          file_name: item.file.name,
          file_type: isVideo ? 'video' : 'image',
          mime_type: item.file.type,
          taken_at: takenAt,
        });
        if (dbErr) throw dbErr;

        setUploads((prev) =>
          prev.map((u) =>
            u.id === item.id ? { ...u, progress: 100, status: 'done' } : u
          )
        );
      } catch (err) {
        setUploads((prev) =>
          prev.map((u) =>
            u.id === item.id ? { ...u, status: 'error', error: err.message } : u
          )
        );
      }
    }

    if (onUploadComplete) onUploadComplete();
  }

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          processFiles(e.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition ${
          dragging
            ? 'border-emerald-400 bg-emerald-500/10'
            : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            processFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <Upload className="w-7 h-7 text-emerald-400 mx-auto mb-2" />
        <p className="text-sm font-medium text-slate-200">
          Drag & drop photos or videos here, or <span className="text-emerald-400 underline">browse files</span>
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Supports multiple photos & videos • Auto-generates thumbnails & logs activity
        </p>
      </div>

      {uploads.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2 max-h-48 overflow-y-auto">
          <div className="flex items-center justify-between text-xs text-slate-400 pb-1">
            <span>Upload Queue ({uploads.length})</span>
            <button
              onClick={() => setUploads([])}
              className="hover:text-white inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Clear
            </button>
          </div>
          {uploads.map((u) => (
            <div key={u.id} className="text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-slate-200">{u.name}</span>
                {u.status === 'done' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : u.status === 'error' ? (
                  <span className="text-red-400 inline-flex items-center gap-1 shrink-0">
                    <AlertCircle className="w-3.5 h-3.5" /> {u.error}
                  </span>
                ) : (
                  <span className="text-slate-400 shrink-0">{u.progress}%</span>
                )}
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    u.status === 'error' ? 'bg-red-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${u.progress}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}