import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import Logo from '../components/Logo';
import ProfileSidebar from '../components/ProfileSidebar';
import {
  Plus,
  Users,
  LogOut,
  FolderOpen,
  CheckCircle2,
  ArrowRight,
  Loader2,
  Link2,
  PanelLeftOpen,
} from 'lucide-react';

export default function TeamPicker() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [teams, setTeams] = useState([]);
  const [uploadCount, setUploadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Create team form state
  const [showCreate, setShowCreate] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [teamDesc, setTeamDesc] = useState('');
  const [creating, setCreating] = useState(false);

  // Join team input state
  const [showJoin, setShowJoin] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    loadWorkspace();
  }, [user]);

  const loadWorkspace = async () => {
    setLoading(true);
    setError('');

    const [{ data: prof }, { data: memberships, error: memErr }, { count: uploads }] =
      await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase
          .from('team_members')
          .select('role, teams(id, name, description, status, created_at)')
          .eq('user_id', user.id),
        supabase
          .from('media')
          .select('*', { count: 'exact', head: true })
          .eq('uploaded_by', user.id),
      ]);

    setProfile(prof);
    setUploadCount(uploads || 0);

    if (memErr) {
      setError(memErr.message);
    } else {
      const list = (memberships || [])
        .filter((m) => m.teams)
        .map((m) => ({
          ...m.teams,
          role: m.role,
        }));
      setTeams(list);
    }

    setLoading(false);
  };

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    if (!teamName.trim()) return;
    setError('');
    setCreating(true);

    try {
      const { data: newTeam, error: teamErr } = await supabase
        .from('teams')
        .insert({
          name: teamName.trim(),
          description: teamDesc.trim() || null,
          created_by: user.id,
        })
        .select()
        .single();

      if (teamErr) throw teamErr;

      const { error: memberErr } = await supabase.from('team_members').insert({
        team_id: newTeam.id,
        user_id: user.id,
        role: 'owner',
      });

      if (memberErr) throw memberErr;

      setTeamName('');
      setTeamDesc('');
      setShowCreate(false);
      navigate(`/team/${newTeam.id}`);
    } catch (err) {
      setError(err.message || 'Failed to create team.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinSubmit = (e) => {
    e.preventDefault();
    const cleanCode = inviteInput.trim().split('/').pop();
    if (!cleanCode) return;
    navigate(`/join/${cleanCode}`);
  };

  const handleLogout = async () => {
    if (signOut) {
      await signOut();
    } else {
      await supabase.auth.signOut();
    }
    navigate('/', { replace: true });
  };

  const ongoingTeams = teams.filter((t) => t.status !== 'completed');
  const completedTeams = teams.filter((t) => t.status === 'completed');

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Left Slide-Over Profile & Teams Drawer */}
      <ProfileSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        user={user}
        profile={profile}
        setProfile={setProfile}
        teams={teams}
        uploadCount={uploadCount}
        onLogout={handleLogout}
      />

      {/* Top Workspace Header — Profile Button on Left */}
      <header className="border-b border-slate-800/80 bg-slate-950/90 sticky top-0 z-10 backdrop-blur">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Left-Side Profile Drawer Trigger */}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              title="Open Profile & Teams Sidebar"
              className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-emerald-500/50 text-xs font-semibold text-slate-200 hover:text-emerald-400 transition flex items-center gap-2 cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4 text-emerald-400" />
              <span>@{profile?.username || user?.email?.split('@')[0] || 'Profile'}</span>
            </button>

            <span className="text-slate-700">|</span>

            <Link to="/" className="flex items-center gap-2">
              <Logo />
              <span className="text-lg font-bold tracking-tight text-white">Snap Tree</span>
            </Link>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="px-3.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-red-500/40 text-xs font-medium text-slate-300 hover:text-red-400 transition flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Log out</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">Your Teams</h1>
            <p className="text-sm text-slate-400 mt-1">
              Select a workspace to upload, browse, and edit shared photos & videos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setShowJoin((v) => !v);
                setShowCreate(false);
                setError('');
              }}
              className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-sm font-semibold text-white flex items-center gap-2 transition cursor-pointer"
            >
              <Link2 className="w-4 h-4 text-emerald-400" />
              Join with Code
            </button>

            <button
              type="button"
              onClick={() => {
                setShowCreate((v) => !v);
                setShowJoin(false);
                setError('');
              }}
              className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold flex items-center gap-2 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Team
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
            {error}
          </div>
        )}

        {/* Join Team Box */}
        {showJoin && (
          <form
            onSubmit={handleJoinSubmit}
            className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row gap-3"
          >
            <input
              type="text"
              required
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value)}
              placeholder="Paste team invite code or invite URL..."
              className="flex-1 px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm cursor-pointer"
            >
              Join Team
            </button>
          </form>
        )}

        {/* Create Team Box */}
        {showCreate && (
          <form
            onSubmit={handleCreateTeam}
            className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4"
          >
            <h2 className="text-lg font-semibold text-white">Create a New Team</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Team Name *
                </label>
                <input
                  type="text"
                  required
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g. Rajasthan Trip 2026"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={teamDesc}
                  onChange={(e) => setTeamDesc(e.target.value)}
                  placeholder="Shared photos & raw edits"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-xl text-sm text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Create Workspace'}
              </button>
            </div>
          </form>
        )}

        {/* Teams Grid */}
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-sm">Loading your teams...</div>
        ) : teams.length === 0 ? (
          <div className="p-12 rounded-2xl bg-slate-900/60 border border-dashed border-slate-800 text-center space-y-3">
            <Users className="w-10 h-10 text-emerald-400 mx-auto" />
            <h3 className="text-lg font-semibold text-white">No teams yet</h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Create your first team workspace or paste an invite link from a teammate to get started.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            <section className="space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-emerald-400" />
                Ongoing Teams ({ongoingTeams.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {ongoingTeams.map((team) => (
                  <Link
                    key={team.id}
                    to={`/team/${team.id}`}
                    className="group p-5 rounded-2xl bg-slate-900 border border-slate-800 hover:border-emerald-500/50 transition flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          {team.role}
                        </span>
                        <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 group-hover:translate-x-0.5 transition" />
                      </div>
                      <h3 className="mt-3 text-lg font-bold text-white group-hover:text-emerald-300 transition">
                        {team.name}
                      </h3>
                      {team.description && (
                        <p className="mt-1 text-xs text-slate-400 line-clamp-2">{team.description}</p>
                      )}
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-800/80 text-[11px] text-slate-500">
                      Created {new Date(team.created_at).toLocaleDateString()}
                    </div>
                  </Link>
                ))}
              </div>
            </section>

            {completedTeams.length > 0 && (
              <section className="space-y-4">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-slate-400" />
                  Completed Teams ({completedTeams.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {completedTeams.map((team) => (
                    <Link
                      key={team.id}
                      to={`/team/${team.id}`}
                      className="group p-5 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-slate-700 transition flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300">
                            Completed • {team.role}
                          </span>
                          <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-white transition" />
                        </div>
                        <h3 className="mt-3 text-lg font-bold text-slate-200">{team.name}</h3>
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-800/80 text-[11px] text-slate-500">
                        Archived workspace
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}