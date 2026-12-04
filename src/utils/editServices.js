import { supabase } from '../lib/supabase';

export const editService = {
  /**
   * Fetches all ordered non-destructive edit steps for a single media item.
   */
  async getSteps(mediaId) {
    const { data, error } = await supabase
      .from('media_edit_steps')
      .select('*')
      .eq('media_id', mediaId)
      .order('step_index', { ascending: true });

    if (error) throw error;
    return data || [];
  },

  /**
   * Appends a new edit operation at the end of the media item's pipeline.
   */
  async appendStep({ mediaId, userId, operation, params }) {
    const existing = await this.getSteps(mediaId);
    const nextIndex =
      existing.length > 0
        ? Math.max(...existing.map((s) => s.step_index)) + 1
        : 0;

    const { data, error } = await supabase
      .from('media_edit_steps')
      .insert({
        media_id: mediaId,
        step_index: nextIndex,
        operation,
        params: { enabled: true, ...params },
        created_by: userId,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Toggles an individual edit layer on or off without deleting it.
   */
  async toggleStep(step) {
    const updatedParams = {
      ...(step.params || {}),
      enabled: step.params?.enabled === false,
    };

    const { data, error } = await supabase
      .from('media_edit_steps')
      .update({ params: updatedParams })
      .eq('id', step.id)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Removes the most recent edit step (Undo).
   */
  async undoLastStep(mediaId) {
    const existing = await this.getSteps(mediaId);
    if (existing.length === 0) return null;

    const lastStep = existing[existing.length - 1];
    const { error } = await supabase
      .from('media_edit_steps')
      .delete()
      .eq('id', lastStep.id);

    if (error) throw error;
    return lastStep;
  },

  /**
   * Resets all non-destructive edits back to the untouched original.
   */
  async resetAllSteps(mediaId) {
    const { error } = await supabase
      .from('media_edit_steps')
      .delete()
      .eq('media_id', mediaId);

    if (error) throw error;
  },

  /**
   * Copies the active edit pipeline from one photo onto multiple target media items.
   */
  async copyPipelineToMedia({ sourceMediaId, targetMediaIds, userId }) {
    const sourceSteps = await this.getSteps(sourceMediaId);
    if (sourceSteps.length === 0 || targetMediaIds.length === 0) return;

    await supabase
      .from('media_edit_steps')
      .delete()
      .in('media_id', targetMediaIds);

    const rowsToInsert = targetMediaIds.flatMap((targetId) =>
      sourceSteps.map((step, idx) => ({
        media_id: targetId,
        step_index: idx,
        operation: step.operation,
        params: step.params,
        created_by: userId,
      }))
    );

    const { error } = await supabase
      .from('media_edit_steps')
      .insert(rowsToInsert);

    if (error) throw error;
  },
};