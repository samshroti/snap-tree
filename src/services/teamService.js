import { supabase } from '../lib/supabase';

export const teamService = {
  async getTeamWithCurrentRole(teamId, userId) {
    const [teamRes, memberRes] = await Promise.all([
      supabase.from('teams').select('*').eq('id', teamId).single(),
      supabase
        .from('team_members')
        .select('role')
        .eq('team_id', teamId)
        .eq('user_id', userId)
        .maybeSingle(),
    ]);

    if (teamRes.error) throw teamRes.error;
    return {
      team: teamRes.data,
      role: memberRes.data?.role || null,
    };
  },

  async listMembers(teamId) {
    const { data, error } = await supabase
      .from('team_members')
      .select('user_id, role, joined_at, profiles(username, email, avatar_url)')
      .eq('team_id', teamId)
      .order('joined_at', { ascending: true });

    if (error) throw error;
    return data || [];
  },

  async updateMemberRole(teamId, targetUserId, newRole) {
    const { error } = await supabase
      .from('team_members')
      .update({ role: newRole })
      .eq('team_id', teamId)
      .eq('user_id', targetUserId);

    if (error) throw error;
  },

  async setTeamStatus(teamId, status) {
    const { data, error } = await supabase
      .from('teams')
      .update({ status })
      .eq('id', teamId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },
};
