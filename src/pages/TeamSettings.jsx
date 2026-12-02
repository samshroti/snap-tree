import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Copy,
  Check,
  RefreshCw,
  Users,
  Shield,
  CheckCircle2,
  Sparkles,
  LogOut,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export default function TeamSettings() {
  const { teamId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [team, setTeam] = useState(null);
  const [members, setMembers] = useState([]);
  const [myRole, setMyRole] = useState(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);

  const isOwner = myRole === 'owner';
  const isAdminOrOwner = myRole === 'owner' || myRole === 'admin';

  async function loadSettings() {
    setLoading(true);
    const [{ data: teamData }, { data: memberRows }] = await Promise.all([
      supabase.from('teams').select('*').eq('id', teamId).single(),
      supabase
        .from('team_members')
        .select('user_id, role, joined_at, profiles(username, email)')
        .eq('team_id', teamId)
        .order('joined_at', { ascending: true }),
    ]);

    if (teamData) setTeam(teamData);
    if (memberRows) {
      setMembers(memberRows);
      const me = memberRows.find((m) => m.user_id === user.id);
      setMyRole(me?.role || null);
    }
    setLoading(false);
  }

  useEffect(() => {
    if (user && teamId) loadSettings();
  }, [user, teamId]);

  async function handleCopyInvite() {
    if (!team?.invite_code) return;
    const url = `${window.location.origin}/join/${team.invite_code}`;
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleRegenerateInvite() {
    if (!isAdminOrOwner) return;
    const newCode = Math.random().toString(36).substring(2, 10).toUpperCase();
    const { error } = await supabase
      .from('teams')
      .update({ invite_code: newCode })
      .eq('id', teamId);
    if (!error) setTeam({ ...team, invite_code: newCode });
  }

  async function handleRoleChange(targetUserId, newRole) {
    if (!isAdminOrOwner) return;
    const { error } = await supabase
      .from('team_members')
      .update({ role: newRole })
      .eq('team_id', teamId)
      .eq('user_id', targetUserId);
    if (!error) await loadSettings();
  }

  async function handleToggleStatus() {
    if (!isAdminOrOwner) return;
    const nextStatus = team.status === 'active' ? 'completed' : 'active';
    const { error } = await supabase
      .from('teams')
      .update({ status: nextStatus })
      .eq('id', teamId);
    if (!error) setTeam({ ...team, status: nextStatus });
  }

  async function handleToggleAi() {
    if (!isAdminOrOwner) return;
    const nextAi = !team.ai_enabled;
    const { error } = await supabase
      .from('teams')
      .update({ ai_enabled: nextAi })
      .eq('id', teamId);
    if (!error) setTeam({ ...team, ai_enabled: nextAi });
  }

  async function handleLeaveTeam() {
    if (isOwner) {
      alert('As the Owner, transfer ownership or delete the team before leaving.');
      return;
    }
    if (!window.confirm('Leave this team?')) return;
    await supabase
      .from('team_members')
      .delete()
      .eq('team_id', teamId)
      .eq('user_id', user.id);
    navigate('/teams');
  }

  if (loading || !team) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center">
        Loading settings...
      </div>
    );
  }

  const inviteUrl = `${window.location.origin}/join/${team.invite_code}`;

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <Link
            to={`/team/${teamId}`}
            className="p-2 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold">{team.name} — Settings</h1>
            <p className="text-xs text-slate-400 capitalize">Your role: {myRole}</p>
          </div>
        </div>

        {/* Invite Link Card */}
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
          <h2 className="font-semibold flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-400" /> Team Invite Link
          </h2>
          <p className="text-xs text-slate-400">
            Anyone with this link can join as a Viewer. Admins and the Owner can upgrade roles below.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              readOnly
              value={inviteUrl}
              className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-300"
            />
            <button
              onClick={handleCopyInvite}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
            {isAdminOrOwner && (
              <button
                onClick={handleRegenerateInvite}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium"
                title="Generate new invite code"
              >
                <RefreshCw className="w-4 h-4" /> Reset
              </button>
            )}
          </div>
        </div>

        {/* AI Studio Edits Toggle (Admins & Owner) */}
        {isAdminOrOwner && (
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-400" /> AI Studio Edits
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Allow Editors, Admins, and the Owner to apply AI enhancements in the media viewer.
              </p>
            </div>
            <button
              onClick={handleToggleAi}
              className={`shrink-0 px-4 py-2 rounded-xl text-xs font-semibold transition ${
                team.ai_enabled
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {team.ai_enabled ? 'AI Enabled (On)' : 'AI Disabled (Off)'}
            </button>
          </div>
        )}

        {/* Team Status Toggle (Admins & Owner) */}
        {isAdminOrOwner && (
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Team Workspace Status
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Mark as Completed to freeze new uploads while preserving viewing and downloads.
              </p>
            </div>
            <button
              onClick={handleToggleStatus}
              className={`shrink-0 px-4 py-2 rounded-xl text-xs font-semibold transition ${
                team.status === 'active'
                  ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'bg-emerald-500 text-slate-950'
              }`}
            >
              {team.status === 'active' ? 'Mark Completed' : 'Reopen Team'}
            </button>
          </div>
        )}

        {/* Members & Role Management */}
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <h2 className="font-semibold flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-400" /> Members ({members.length})
          </h2>
          <div className="divide-y divide-slate-800">
            {members.map((m) => (
              <div key={m.user_id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">@{m.profiles?.username || 'member'}</p>
                  <p className="text-xs text-slate-500">{m.profiles?.email}</p>
                </div>

                {m.role === 'owner' ? (
                  <span className="px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 text-xs font-semibold">
                    Owner
                  </span>
                ) : isAdminOrOwner ? (
                  <select
                    value={m.role}
                    onChange={(e) => handleRoleChange(m.user_id, e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs capitalize"
                  >
                    <option value="admin">Admin</option>
                    <option value="editor">Editor</option>
                    <option value="viewer">Viewer</option>
                  </select>
                ) : (
                  <span className="text-xs text-slate-400 capitalize">{m.role}</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Leave Team */}
        {!isOwner && (
          <div className="flex justify-end">
            <button
              onClick={handleLeaveTeam}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-semibold"
            >
              <LogOut className="w-4 h-4" /> Leave Team
            </button>
          </div>
        )}
      </div>
    </div>
  );
}