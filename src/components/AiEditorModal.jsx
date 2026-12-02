import { useState } from 'react';
import { X, Sparkles, Wand2, CopyPlus, Save } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { getSignedMediaUrl } from '../utils/mediaUtils';

const AI_PRESETS = [
  { id: 'auto_enhance', label: 'Auto Lighting & Color', prompt: 'Enhance dynamic range, exposure balance, and natural color vibrancy' },
  { id: 'portrait_glow', label: 'Portrait Relight', prompt: 'Soft warm studio key light on faces with gentle background depth' },
  { id: 'cinematic_grade', label: 'Cinematic Film Grade', prompt: 'Rich cinema teal-and-warm contrast curve with subtle film grain' },
  { id: 'crisp_detail', label: 'Sharpen & Denoise', prompt: 'Remove low-light sensor noise and sharpen fine edge details' },
];

export default function AiEditorModal({ item, onClose, onSaved }) {
  const { user } = useAuth();
  const [selectedPreset, setSelectedPreset] = useState(AI_PRESETS[0].id);
  const [customPrompt, setCustomPrompt] = useState(AI_PRESETS[0].prompt);
  const [saveMode, setSaveMode] = useState('copy'); // 'copy' | 'over'
  const [busy, setBusy] = useState(false);
  const [statusText, setStatusText] = useState('');

  async function handleRunAiEdit(e) {
    e.preventDefault();
    if (!customPrompt.trim()) return;
    setBusy(true);
    setStatusText('Sending request to Snap Tree AI Edge Function...');

    try {
      const signedUrl = await getSignedMediaUrl(item.file_path);

      // Invoke Supabase Edge Function 'ai-edit'
      const { data: fnData, error: fnError } = await supabase.functions.invoke('ai-edit', {
        body: {
          team_id: item.team_id,
          media_id: item.id,
          file_type: item.file_type,
          signed_url: signedUrl,
          preset: selectedPreset,
          prompt: customPrompt.trim(),
        },
      });

      if (fnError) throw fnError;

      // Edge function returns non-destructive filter/adjustment parameters (and optional processed_path)
      const aiStepParams = fnData?.step_params || {
        brightness: 106,
        contrast: 114,
        saturate: 118,
        sepia: selectedPreset === 'portrait_glow' ? 10 : 0,
        grayscale: 0,
        _label: `AI: ${customPrompt.trim().slice(0, 36)}`,
      };

      if (saveMode === 'copy') {
        const dotIdx = item.file_name.lastIndexOf('.');
        const copyName =
          dotIdx > 0
            ? `${item.file_name.slice(0, dotIdx)} (AI)${item.file_name.slice(dotIdx)}`
            : `${item.file_name} (AI)`;

        const { data: createdCopy, error: copyErr } = await supabase
          .from('media_items')
          .insert({
            team_id: item.team_id,
            uploader_id: user.id,
            file_path: fnData?.processed_path || item.file_path,
            thumb_path: fnData?.processed_thumb_path || item.thumb_path,
            file_name: copyName,
            file_type: item.file_type,
            mime_type: item.mime_type,
            taken_at: item.taken_at,
            sort_order: Number(item.sort_order) - 0.5,
          })
          .select()
          .single();

        if (copyErr) throw copyErr;

        await supabase.from('media_edit_steps').insert({
          media_id: createdCopy.id,
          step_index: 0,
          operation: 'filter',
          params: aiStepParams,
          created_by: user.id,
        });

        await supabase.from('activity_logs').insert({
          team_id: item.team_id,
          media_id: createdCopy.id,
          actor_id: user.id,
          action: 'ai_edited',
          details: { mode: 'save_as_copy', prompt: customPrompt.trim() },
        });
      } else {
        const { data: existingSteps } = await supabase
          .from('media_edit_steps')
          .select('step_index')
          .eq('media_id', item.id)
          .order('step_index', { ascending: false })
          .limit(1);

        const nextIdx = existingSteps?.length ? existingSteps[0].step_index + 1 : 0;

        await supabase.from('media_edit_steps').insert({
          media_id: item.id,
          step_index: nextIdx,
          operation: 'filter',
          params: aiStepParams,
          created_by: user.id,
        });

        await supabase.from('activity_logs').insert({
          team_id: item.team_id,
          media_id: item.id,
          actor_id: user.id,
          action: 'ai_edited',
          details: { mode: 'save_over', prompt: customPrompt.trim() },
        });
      }

      if (onSaved) await onSaved();
      onClose();
    } catch (err) {
      alert(`AI Edit error: ${err.message}`);
    } finally {
      setBusy(false);
      setStatusText('');
    }
  }

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50 text-white">
      <form
        onSubmit={handleRunAiEdit}
        className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-emerald-400" />
            <h3 className="text-lg font-bold">AI Studio Edit</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {AI_PRESETS.map((p) => (
            <button
              type="button"
              key={p.id}
              onClick={() => {
                setSelectedPreset(p.id);
                setCustomPrompt(p.prompt);
              }}
              className={`p-3 rounded-xl border text-left text-xs transition ${
                selectedPreset === p.id
                  ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300 font-semibold'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">AI Enhancement Prompt</label>
          <textarea
            rows={3}
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            placeholder="Describe how you want AI to enhance this photo or video..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 focus:border-emerald-500 outline-none text-sm"
          />
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSaveMode('copy')}
            className={`flex-1 py-2 px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
              saveMode === 'copy'
                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
          >
            <CopyPlus className="w-4 h-4" /> Save as Copy
          </button>
          <button
            type="button"
            onClick={() => setSaveMode('over')}
            className={`flex-1 py-2 px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
              saveMode === 'over'
                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
          >
            <Save className="w-4 h-4" /> Save Over (Non-Destructive)
          </button>
        </div>

        {statusText && <p className="text-xs text-emerald-400 animate-pulse">{statusText}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold"
          >
            <Wand2 className="w-4 h-4" /> {busy ? 'Processing...' : 'Apply AI Edit'}
          </button>
        </div>
      </form>
    </div>
  );
}