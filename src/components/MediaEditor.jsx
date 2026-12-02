import { useEffect, useRef, useState } from 'react';
import {
  X,
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  Undo2,
  RotateCcw,
  Save,
  CopyPlus,
  Layers,
  Sparkles,
  Sun,
  Crop,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { getSignedMediaUrl } from '../utils/mediaUtils';

const PRESETS = [
  { name: 'None', brightness: 100, contrast: 100, saturate: 100, sepia: 0, grayscale: 0 },
  { name: 'Vivid', brightness: 105, contrast: 118, saturate: 135, sepia: 0, grayscale: 0 },
  { name: 'Warm', brightness: 103, contrast: 105, saturate: 112, sepia: 24, grayscale: 0 },
  { name: 'Cool', brightness: 102, contrast: 108, saturate: 92, sepia: 0, grayscale: 0 },
  { name: 'B&W', brightness: 104, contrast: 122, saturate: 0, sepia: 0, grayscale: 100 },
  { name: 'Fade', brightness: 108, contrast: 86, saturate: 85, sepia: 12, grayscale: 0 },
];

const CROP_RATIOS = [
  { label: 'Original', value: 'original' },
  { label: '1:1 Square', value: '1:1' },
  { label: '4:3', value: '4:3' },
  { label: '16:9', value: '16:9' },
];

const DEFAULT_STATE = {
  brightness: 100,
  contrast: 100,
  saturate: 100,
  sepia: 0,
  grayscale: 0,
  rotate: 0,
  flipH: false,
  flipV: false,
  crop: 'original',
};

function computeStateAtStep(steps, limitIndex = steps.length - 1) {
  const state = { ...DEFAULT_STATE };
  for (let i = 0; i <= limitIndex && i < steps.length; i++) {
    const s = steps[i];
    if (s.operation === 'rotate') {
      state.rotate = (state.rotate + (s.params.deg || 90)) % 360;
    } else if (s.operation === 'flip') {
      if (s.params.axis === 'h') state.flipH = !state.flipH;
      if (s.params.axis === 'v') state.flipV = !state.flipV;
    } else if (s.operation === 'crop') {
      state.crop = s.params.ratio || 'original';
    } else if (s.operation === 'adjust' || s.operation === 'filter') {
      Object.assign(state, s.params);
    }
  }
  return state;
}

export default function MediaEditor({ item, onClose, onSaved }) {
  const { user } = useAuth();
  const imgRef = useRef(null);

  const [signedUrl, setSignedUrl] = useState(null);
  const [steps, setSteps] = useState([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [tab, setTab] = useState('adjust'); // 'adjust' | 'filters' | 'crop'
  const [busy, setBusy] = useState(false);

  // Live slider draft values before committing a step
  const currentState = computeStateAtStep(steps, activeIndex);
  const [draftAdjust, setDraftAdjust] = useState({
    brightness: 100,
    contrast: 100,
    saturate: 100,
  });

  useEffect(() => {
    setDraftAdjust({
      brightness: currentState.brightness,
      contrast: currentState.contrast,
      saturate: currentState.saturate,
    });
  }, [activeIndex, steps.length]);

  useEffect(() => {
    let active = true;
    getSignedMediaUrl(item.file_path).then((url) => {
      if (active) setSignedUrl(url);
    });

    supabase
      .from('media_edit_steps')
      .select('*')
      .eq('media_id', item.id)
      .order('step_index', { ascending: true })
      .then(({ data }) => {
        if (!active) return;
        const loaded = data || [];
        setSteps(loaded);
        setActiveIndex(loaded.length - 1);
      });

    return () => {
      active = false;
    };
  }, [item.id, item.file_path]);

  function pushStep(operation, label, params) {
    const base = steps.slice(0, activeIndex + 1);
    const nextStep = {
      step_index: base.length,
      operation,
      params: { ...params, _label: label },
      created_by: user.id,
      created_at: new Date().toISOString(),
    };
    const updated = [...base, nextStep];
    setSteps(updated);
    setActiveIndex(updated.length - 1);
  }

  function handleCommitAdjustments() {
    if (
      draftAdjust.brightness === currentState.brightness &&
      draftAdjust.contrast === currentState.contrast &&
      draftAdjust.saturate === currentState.saturate
    ) {
      return;
    }
    pushStep(
      'adjust',
      `Light/Color (${draftAdjust.brightness}% / ${draftAdjust.contrast}% / ${draftAdjust.saturate}%)`,
      { ...draftAdjust }
    );
  }

  function handleUndo() {
    if (activeIndex >= 0) {
      setActiveIndex(activeIndex - 1);
    }
  }

  function handleResetAll() {
    setSteps([]);
    setActiveIndex(-1);
  }

  // Render current visual state onto an HTML5 Canvas (for thumbnail or copy export)
  async function renderEditedCanvas(maxWidth = null) {
    if (item.file_type !== 'image' || !signedUrl) return null;

    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const s = computeStateAtStep(steps, activeIndex);
        const rad = (s.rotate * Math.PI) / 180;
        const swapped = s.rotate === 90 || s.rotate === 270;

        let srcW = img.width;
        let srcH = img.height;

        // Apply aspect ratio center-crop on source dimensions
        let cropX = 0;
        let cropY = 0;
        if (s.crop !== 'original') {
          const [rw, rh] = s.crop.split(':').map(Number);
          const targetRatio = rw / rh;
          const currentRatio = srcW / srcH;
          if (currentRatio > targetRatio) {
            const newW = Math.round(srcH * targetRatio);
            cropX = Math.round((srcW - newW) / 2);
            srcW = newW;
          } else {
            const newH = Math.round(srcW / targetRatio);
            cropY = Math.round((srcH - newH) / 2);
            srcH = newH;
          }
        }

        let outW = swapped ? srcH : srcW;
        let outH = swapped ? srcW : srcH;

        if (maxWidth && outW > maxWidth) {
          const scale = maxWidth / outW;
          outW = Math.round(outW * scale);
          outH = Math.round(outH * scale);
        }

        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');

        ctx.filter = `brightness(${draftAdjust.brightness}%) contrast(${draftAdjust.contrast}%) saturate(${draftAdjust.saturate}%) sepia(${s.sepia}%) grayscale(${s.grayscale}%)`;
        ctx.translate(outW / 2, outH / 2);
        ctx.rotate(rad);
        ctx.scale(s.flipH ? -1 : 1, s.flipV ? -1 : 1);

        const drawW = swapped ? outH : outW;
        const drawH = swapped ? outW : outH;
        ctx.drawImage(img, cropX, cropY, srcW, srcH, -drawW / 2, -drawH / 2, drawW, drawH);

        canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.9);
      };
      img.onerror = () => resolve(null);
      img.src = signedUrl;
    });
  }

  async function persistStepsForMedia(targetMediaId, finalSteps) {
    await supabase.from('media_edit_steps').delete().eq('media_id', targetMediaId);
    if (finalSteps.length > 0) {
      const rows = finalSteps.map((st, idx) => ({
        media_id: targetMediaId,
        step_index: idx,
        operation: st.operation,
        params: st.params,
        created_by: user.id,
      }));
      const { error } = await supabase.from('media_edit_steps').insert(rows);
      if (error) throw error;
    }
  }

  async function handleSaveOver() {
    setBusy(true);
    try {
      // Include any uncommitted slider tweaks as a final step
      let finalSteps = steps.slice(0, activeIndex + 1);
      if (
        draftAdjust.brightness !== currentState.brightness ||
        draftAdjust.contrast !== currentState.contrast ||
        draftAdjust.saturate !== currentState.saturate
      ) {
        finalSteps = [
          ...finalSteps,
          {
            operation: 'adjust',
            params: {
              ...draftAdjust,
              _label: `Light/Color (${draftAdjust.brightness}% / ${draftAdjust.contrast}% / ${draftAdjust.saturate}%)`,
            },
          },
        ];
      }

      await persistStepsForMedia(item.id, finalSteps);

      // Update thumbnail in storage so the gallery reflects the non-destructive edit
      if (item.file_type === 'image') {
        const thumbBlob = await renderEditedCanvas(480);
        if (thumbBlob) {
          const newThumbPath = `${item.team_id}/thumbs/${crypto.randomUUID()}.jpg`;
          const { error: upErr } = await supabase.storage
            .from('team-media')
            .upload(newThumbPath, thumbBlob, { contentType: 'image/jpeg' });
          if (!upErr) {
            await supabase
              .from('media_items')
              .update({ thumb_path: newThumbPath })
              .eq('id', item.id);
          }
        }
      }

      await supabase.from('activity_logs').insert({
        team_id: item.team_id,
        media_id: item.id,
        actor_id: user.id,
        action: 'edited',
        details: { mode: 'save_over', steps_count: finalSteps.length },
      });

      if (onSaved) await onSaved();
      onClose();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveAsCopy() {
    setBusy(true);
    try {
      let finalSteps = steps.slice(0, activeIndex + 1);
      if (
        draftAdjust.brightness !== currentState.brightness ||
        draftAdjust.contrast !== currentState.contrast ||
        draftAdjust.saturate !== currentState.saturate
      ) {
        finalSteps = [
          ...finalSteps,
          {
            operation: 'adjust',
            params: {
              ...draftAdjust,
              _label: `Light/Color (${draftAdjust.brightness}% / ${draftAdjust.contrast}% / ${draftAdjust.saturate}%)`,
            },
          },
        ];
      }

      let newFilePath = item.file_path;
      let newThumbPath = item.thumb_path;

      if (item.file_type === 'image') {
        const fullBlob = await renderEditedCanvas(null);
        const thumbBlob = await renderEditedCanvas(480);
        const baseId = crypto.randomUUID();

        if (fullBlob) {
          const candidatePath = `${item.team_id}/originals/${baseId}.jpg`;
          const { error: upErr } = await supabase.storage
            .from('team-media')
            .upload(candidatePath, fullBlob, { contentType: 'image/jpeg' });
          if (!upErr) newFilePath = candidatePath;
        }
        if (thumbBlob) {
          const candidateThumb = `${item.team_id}/thumbs/${baseId}.jpg`;
          const { error: thErr } = await supabase.storage
            .from('team-media')
            .upload(candidateThumb, thumbBlob, { contentType: 'image/jpeg' });
          if (!thErr) newThumbPath = candidateThumb;
        }
      }

      const dotIdx = item.file_name.lastIndexOf('.');
      const copyName =
        dotIdx > 0
          ? `${item.file_name.slice(0, dotIdx)} (Edited)${item.file_name.slice(dotIdx)}`
          : `${item.file_name} (Edited)`;

      // Place copy immediately adjacent to the original in sort order
      const adjacentSortOrder = Number(item.sort_order) - 0.5;

      const { data: createdCopy, error: insertErr } = await supabase
        .from('media_items')
        .insert({
          team_id: item.team_id,
          uploader_id: user.id,
          file_path: newFilePath,
          thumb_path: newThumbPath,
          file_name: copyName,
          file_type: item.file_type,
          mime_type: item.file_type === 'image' ? 'image/jpeg' : item.mime_type,
          taken_at: item.taken_at,
          sort_order: adjacentSortOrder,
        })
        .select()
        .single();

      if (insertErr) throw insertErr;

      await persistStepsForMedia(createdCopy.id, finalSteps);

      await supabase.from('activity_logs').insert({
        team_id: item.team_id,
        media_id: createdCopy.id,
        actor_id: user.id,
        action: 'edited',
        details: { mode: 'save_as_copy', source_media_id: item.id, steps_count: finalSteps.length },
      });

      if (onSaved) await onSaved();
      onClose();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  const previewFilter = `brightness(${draftAdjust.brightness}%) contrast(${draftAdjust.contrast}%) saturate(${draftAdjust.saturate}%) sepia(${currentState.sepia}%) grayscale(${currentState.grayscale}%)`;
  const previewTransform = `rotate(${currentState.rotate}deg) scaleX(${currentState.flipH ? -1 : 1}) scaleY(${currentState.flipV ? -1 : 1})`;

  const aspectClass =
    currentState.crop === '1:1'
      ? 'aspect-square object-cover'
      : currentState.crop === '4:3'
      ? 'aspect-[4/3] object-cover'
      : currentState.crop === '16:9'
      ? 'aspect-video object-cover'
      : 'max-h-[65vh] object-contain';

  return (
    <div className="fixed inset-0 bg-slate-950 z-50 flex flex-col text-white">
      {/* Top Bar */}
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-900">
        <div className="flex items-center gap-3">
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-300"
            title="Cancel"
          >
            <X className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-sm font-bold">Non-Destructive Editor</h2>
            <p className="text-xs text-slate-400 truncate max-w-xs">{item.file_name}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleUndo}
            disabled={activeIndex < 0 || busy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium"
          >
            <Undo2 className="w-4 h-4" /> Undo Step
          </button>
          <button
            onClick={handleResetAll}
            disabled={steps.length === 0 || busy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium"
          >
            <RotateCcw className="w-4 h-4" /> Reset
          </button>
          <button
            onClick={handleSaveAsCopy}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-emerald-500/40 text-emerald-300 text-xs sm:text-sm font-semibold"
          >
            <CopyPlus className="w-4 h-4" /> Save as Copy
          </button>
          <button
            onClick={handleSaveOver}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-semibold"
          >
            <Save className="w-4 h-4" /> {busy ? 'Saving...' : 'Save Over'}
          </button>
        </div>
      </div>

      {/* Main Editor Area */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Live Canvas Preview */}
        <div className="flex-1 flex items-center justify-center p-6 bg-black overflow-hidden">
          {!signedUrl ? (
            <p className="text-slate-400 text-sm">Loading preview...</p>
          ) : item.file_type === 'video' ? (
            <video
              src={signedUrl}
              controls
              style={{ filter: previewFilter, transform: previewTransform }}
              className="max-h-[65vh] max-w-full rounded-lg transition-all duration-200"
            />
          ) : (
            <img
              ref={imgRef}
              src={signedUrl}
              alt={item.file_name}
              style={{ filter: previewFilter, transform: previewTransform }}
              className={`max-w-full rounded-lg transition-all duration-200 ${aspectClass}`}
            />
          )}
        </div>

        {/* Right Controls + Non-Destructive Step Timeline */}
        <aside className="w-full lg:w-96 border-t lg:border-t-0 lg:border-l border-slate-800 bg-slate-900 flex flex-col max-h-[45vh] lg:max-h-none">
          {/* Tool Tabs */}
          <div className="grid grid-cols-3 border-b border-slate-800 text-xs font-semibold">
            <button
              onClick={() => setTab('adjust')}
              className={`py-3 flex items-center justify-center gap-1.5 ${
                tab === 'adjust' ? 'text-emerald-400 border-b-2 border-emerald-400' : 'text-slate-400'
              }`}
            >
              <Sun className="w-4 h-4" /> Adjust
            </button>
            <button
              onClick={() => setTab('filters')}
              className={`py-3 flex items-center justify-center gap-1.5 ${
                tab === 'filters' ? 'text-emerald-400 border-b-2 border-emerald-400' : 'text-slate-400'
              }`}
            >
              <Sparkles className="w-4 h-4" /> Filters
            </button>
            <button
              onClick={() => setTab('crop')}
              className={`py-3 flex items-center justify-center gap-1.5 ${
                tab === 'crop' ? 'text-emerald-400 border-b-2 border-emerald-400' : 'text-slate-400'
              }`}
            >
              <Crop className="w-4 h-4" /> Crop & Rotate
            </button>
          </div>

          {/* Active Tool Controls */}
          <div className="p-4 space-y-4 overflow-y-auto flex-1">
            {tab === 'adjust' && (
              <div className="space-y-4">
                {[
                  { key: 'brightness', label: 'Brightness', min: 40, max: 180 },
                  { key: 'contrast', label: 'Contrast', min: 40, max: 180 },
                  { key: 'saturate', label: 'Saturation', min: 0, max: 200 },
                ].map(({ key, label, min, max }) => (
                  <div key={key} className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-300">
                      <span>{label}</span>
                      <span>{draftAdjust[key]}%</span>
                    </div>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      value={draftAdjust[key]}
                      onChange={(e) =>
                        setDraftAdjust((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                      }
                      onMouseUp={handleCommitAdjustments}
                      onTouchEnd={handleCommitAdjustments}
                      className="w-full accent-emerald-500"
                    />
                  </div>
                ))}
              </div>
            )}

            {tab === 'filters' && (
              <div className="grid grid-cols-3 gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p.name}
                    onClick={() =>
                      pushStep('filter', `Filter: ${p.name}`, {
                        brightness: p.brightness,
                        contrast: p.contrast,
                        saturate: p.saturate,
                        sepia: p.sepia,
                        grayscale: p.grayscale,
                      })
                    }
                    className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-center"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            )}

            {tab === 'crop' && (
              <div className="space-y-4">
                <div className="flex gap-2">
                  <button
                    onClick={() => pushStep('rotate', 'Rotate 90°', { deg: 90 })}
                    className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    <RotateCw className="w-4 h-4 text-emerald-400" /> Rotate 90°
                  </button>
                  <button
                    onClick={() => pushStep('flip', 'Flip Horizontal', { axis: 'h' })}
                    className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    <FlipHorizontal2 className="w-4 h-4 text-emerald-400" /> Flip H
                  </button>
                  <button
                    onClick={() => pushStep('flip', 'Flip Vertical', { axis: 'v' })}
                    className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    <FlipVertical2 className="w-4 h-4 text-emerald-400" /> Flip V
                  </button>
                </div>

                <div>
                  <p className="text-xs text-slate-400 mb-2">Aspect Ratio Crop</p>
                  <div className="grid grid-cols-2 gap-2">
                    {CROP_RATIOS.map((c) => (
                      <button
                        key={c.value}
                        onClick={() => pushStep('crop', `Crop ${c.label}`, { ratio: c.value })}
                        className={`py-2 rounded-xl text-xs font-medium border ${
                          currentState.crop === c.value
                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Step-by-Step Replay Timeline */}
            <div className="pt-4 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Layers className="w-3.5 h-3.5 text-emerald-400" /> Edit Steps ({steps.length})
                </span>
                <span>Click any step to preview</span>
              </div>

              <div className="space-y-1 max-h-40 overflow-y-auto">
                <button
                  onClick={() => setActiveIndex(-1)}
                  className={`w-full text-left px-3 py-1.5 rounded-lg text-xs ${
                    activeIndex === -1
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'bg-slate-800/60 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  0. Original Unedited File
                </button>
                {steps.map((st, idx) => (
                  <button
                    key={idx}
                    onClick={() => setActiveIndex(idx)}
                    className={`w-full text-left px-3 py-1.5 rounded-lg text-xs truncate ${
                      activeIndex === idx
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : idx > activeIndex
                        ? 'bg-slate-800/30 text-slate-500 line-through'
                        : 'bg-slate-800/60 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {idx + 1}. {st.params?._label || st.operation}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}