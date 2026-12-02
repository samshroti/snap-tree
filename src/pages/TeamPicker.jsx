import Logo from '../components/Logo';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Users, CheckCircle2, Link2, LogOut, FolderArchive } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export default function TeamPicker() {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();

  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function fetchTeams() {
    setLoading(true);
    const { data: memberships, error: err } = await supabase
      .from('team_members')
      .select(`
        role,
        teams (
          id,
          name,
          cover_url,
          status,
          invite_code,
          team_members(count)
        )
      `)
      .eq('user_id', user.id);

    if (!err && memberships) {
      const formatted = memberships
        .filter((m) => m.teams)
        .map((m) => ({
          ...m.teams,
          myRole: m.role,
          memberCount: m.teams.team_members?.[0]?.count ?? 1,
        }));
      setTeams(formatted);
    }
    setLoading(false);
  }

  useEffect(() => {
    if (user) fetchTeams();
  }, [user]);

  async function handleCreateTeam(e) {
    e.preventDefault();
    if (!teamName.trim()) return;
    setBusy(true);
    setError('');
    try {
      const { data, error: createErr } = await supabase
        .from('teams')
        .insert({ name: teamName.trim(), owner_id: user.id })
        .select()
        .single();
      if (createErr) throw createErr;
      setTeamName('');
      setShowCreate(false);
      navigate(`/team/${data.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinTeam(e) {
    e.preventDefault();
    if (!inviteInput.trim()) return;
    setBusy(true);
    setError('');
    try {
      // Extract code if full URL was pasted (e.g., .../join/ABCD1234)
      const cleaned = inviteInput.trim().split('/').pop();
      const { data: joinedTeamId, error: joinErr } = await supabase.rpc('join_team_by_code', {
        p_code: cleaned,
      });
      if (joinErr) throw joinErr;
      setInviteInput('');
      setShowJoin(false);
      navigate(`/team/${joinedTeamId}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const activeTeams = teams.filter((t) => t.status === 'active');
  const completedTeams = teams.filter((t) => t.status === 'completed');

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Logo size="sm" />
            <span className="font-bold text-lg">Snap Tree</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-slate-400 hidden sm:inline">
              @{profile?.username || 'user'}
            </span>
            <button
              onClick={signOut}
              className="inline-flex items-center gap-1.5 text-sm text-slate-300 hover:text-white px-3 py-1.5 rounded-lg bg-slate-800"
            >
              <LogOut className="w-4 h-4" /> Log out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-10">
        {/* Top Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold">Your Active Teams</h1>
            <p className="text-sm text-slate-400 mt-1">
              Select a team workspace to view, upload, and organize media.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => { setShowJoin(true); setError(''); }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium transition"
            >
              <Link2 className="w-4 h-4 text-emerald-400" /> Join via Code / Link
            </button>
            <button
              onClick={() => { setShowCreate(true); setError(''); }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold transition"
            >
              <Plus className="w-4 h-4" /> Create team
            </button>
          </div>
        </div>

        {/* Active Teams Grid */}
        {loading ? (
          <p className="text-slate-400">Loading teams...</p>
        ) : activeTeams.length === 0 ? (
          <div className="p-10 rounded-2xl border border-dashed border-slate-800 text-center space-y-3">
            <p className="text-slate-300 font-medium">No active teams yet</p>
            <p className="text-sm text-slate-400">
              Create your first team or paste an invite code from a teammate.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {activeTeams.map((team) => (
              <button
                key={team.id}
                onClick={() => navigate(`/team/${team.id}`)}
                className="group text-left rounded-2xl bg-slate-900 border border-slate-800 hover:border-emerald-500/60 overflow-hidden transition flex flex-col"
              >
                <div className="h-36 w-full bg-gradient-to-br from-emerald-600/30 via-slate-800 to-slate-900 flex items-center justify-center overflow-hidden">
                  {team.cover_url ? (
                    <img src={team.cover_url} alt={team.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-3xl font-extrabold text-emerald-400/60">
                      {team.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-lg group-hover:text-emerald-400 transition">
                      {team.name}
                    </h3>
                    <span className="text-[11px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {team.myRole}
                    </span>
                  </div>
                  <div className="mt-4 flex items-center gap-1.5 text-xs text-slate-400">
                    <Users className="w-4 h-4" />
                    <span>
                      {team.memberCount} {team.memberCount === 1 ? 'member' : 'members'}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Completed Teams Section */}
        <section className="pt-6 border-t border-slate-800/80 space-y-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-slate-400" />
            <h2 className="text-lg font-semibold text-slate-200">Completed teams</h2>
          </div>

          {completedTeams.length === 0 ? (
            <p className="text-sm text-slate-500">
              Completed teams appear here as single consolidated albums and can be reopened anytime by Admins or the Owner.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {completedTeams.map((team) => (
                <button
                  key={team.id}
                  onClick={() => navigate(`/team/${team.id}`)}
                  className="text-left p-4 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-slate-700 flex items-center gap-4 transition"
                >
                  <div className="w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center shrink-0">
                    <FolderArchive className="w-6 h-6 text-emerald-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold truncate">{team.name}</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Completed album • {team.memberCount} members
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Create Team Modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleCreateTeam}
            className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
          >
            <h3 className="text-xl font-bold">Create a new team</h3>
            {error && <p className="text-sm text-red-400">{error}</p>}
            <div>
              <label className="block text-sm text-slate-400 mb-1">Team Name</label>
              <input
                type="text"
                required
                autoFocus
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="e.g., Meghalaya Trip 2026"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 focus:border-emerald-500 outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                disabled={busy}
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
              >
                {busy ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Join Team Modal */}
      {showJoin && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleJoinTeam}
            className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
          >
            <h3 className="text-xl font-bold">Join a team</h3>
            {error && <p className="text-sm text-red-400">{error}</p>}
            <div>
              <label className="block text-sm text-slate-400 mb-1">Invite Code or Invite Link</label>
              <input
                type="text"
                required
                autoFocus
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="e.g., A1B2C3D4 or https://.../join/A1B2C3D4"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 focus:border-emerald-500 outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowJoin(false)}
                className="px-4 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                disabled={busy}
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
              >
                {busy ? 'Joining...' : 'Join Team'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}