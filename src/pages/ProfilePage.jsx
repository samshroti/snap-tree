import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
  ArrowLeft,
  User,
  Mail,
  Calendar,
  Sparkles,
  FolderOpen,
  CheckCircle2,
  Camera,
  Edit3,
  Save,
  Layers,
} from 'lucide-react';

export default function ProfilePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [teams, setTeams] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [stats, setStats] = useState({ uploads: 0, edits: 0 });
  const [activeTab, setActiveTab] = useState('ongoing'); // 'ongoing' | 'completed'
  const [editingBio, setEditingBio] = useState(false);
  const [bioInput, setBioInput] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const loadProfileData = async () => {
      setLoading(true);

      const [{ data: prof }, { data: memberships }, { count: uploadCount }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase
          .from('team_members')
          .select('role, teams(id, name, status, created_at)')
          .eq('user_id', user.id),
        supabase
          .from('media')
          .select('*', { count: 'exact', head: true })
          .eq('uploaded_by', user.id),
      ]);

      setProfile(prof);
      setBioInput(prof?.bio || '');

      const teamList = (memberships || [])
        .filter((m) => m.teams)
        .map((m) => ({ ...m.teams, role: m.role }));
      setTeams(teamList);

      // Fetch albums across user's teams if albums table exists
      const teamIds = teamList.map((t) => t.id);
      if (teamIds.length > 0) {
        const { data: albumRows } = await supabase
          .from('albums')
          .select('id, name, team_id, status, created_at')
          .in('team_id', teamIds);
        setAlbums(albumRows || []);
      }

      setStats({ uploads: uploadCount || 0, edits: 0 });
      setLoading(false);
    };

    loadProfileData();
  }, [user]);

  const handleSaveBio = async () => {
    await supabase.from('profiles').update({ bio: bioInput.trim() }).eq('id', user.id);
    setProfile((prev) => ({ ...prev, bio: bioInput.trim() }));
    setEditingBio(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center">
        Loading profile...
      </div>
    );
  }

  const ongoingTeams = teams.filter((t) => t.status !== 'completed');
  const completedTeams = teams.filter((t) => t.status === 'completed');

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/teams"
            className="text-sm text-slate-400 hover:text-white flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Teams
          </Link>
          <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            Snap Tree Profile
          </span>
        </div>

        {/* Profile Identity Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-800">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-2xl font-bold text-emerald-400 uppercase">
                {profile?.username?.[0] || user.email?.[0] || 'U'}
              </div>
              <div>
                <h1 className="text-2xl font-bold text-white">
                  @{profile?.username || 'member'}
                </h1>
                <p className="text-sm text-slate-400 flex items-center gap-1.5 mt-0.5">
                  <Mail className="w-3.5 h-3.5" /> {profile?.email || user.email}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-lg font-bold text-white">{teams.length}</div>
                <div className="text-[11px] text-slate-400">Teams</div>
              </div>
              <div className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-lg font-bold text-emerald-400">{stats.uploads}</div>
                <div className="text-[11px] text-slate-400">Uploads</div>
              </div>
              <div className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-lg font-bold text-white">{albums.length}</div>
                <div className="text-[11px] text-slate-400">Albums</div>
              </div>
            </div>
          </div>

          {/* Personal Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-5 border-b border-slate-800 text-sm">
            <div className="flex items-center gap-2.5 text-slate-300">
              <User className="w-4 h-4 text-emerald-400" />
              <span>
                <strong className="text-slate-400 font-normal">Gender:</strong>{' '}
                {profile?.gender || 'Not specified'}
              </span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-300">
              <Calendar className="w-4 h-4 text-emerald-400" />
              <span>
                <strong className="text-slate-400 font-normal">DOB:</strong>{' '}
                {profile?.dob || 'Not specified'}
              </span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-300">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>
                <strong className="text-slate-400 font-normal">Joined:</strong>{' '}
                {profile?.created_at
                  ? new Date(profile.created_at).toLocaleDateString()
                  : 'Recently'}
              </span>
            </div>
          </div>

          {/* Bio Section */}
          <div className="pt-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                About / Role Note
              </span>
              {!editingBio ? (
                <button
                  type="button"
                  onClick={() => setEditingBio(true)}
                  className="text-xs text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSaveBio}
                  className="text-xs text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Save
                </button>
              )}
            </div>
            {editingBio ? (
              <textarea
                rows={2}
                value={bioInput}
                onChange={(e) => setBioInput(e.target.value)}
                placeholder="Photographer, event editor, or team lead..."
                className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-sm focus:outline-none focus:border-emerald-500"
              />
            ) : (
              <p className="text-sm text-slate-300">
                {profile?.bio || 'No bio added yet. Click Edit to add a short description.'}
              </p>
            )}
          </div>
        </div>

        {/* Ongoing Projects & Completed Albums Tabs */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-4 mb-5">
            <button
              type="button"
              onClick={() => setActiveTab('ongoing')}
              className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
                activeTab === 'ongoing'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-950 text-slate-400 hover:text-white'
              }`}
            >
              <FolderOpen className="w-4 h-4" />
              Ongoing Projects & Albums ({ongoingTeams.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('completed')}
              className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
                activeTab === 'completed'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-950 text-slate-400 hover:text-white'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              Completed Albums ({completedTeams.length})
            </button>
          </div>

          {activeTab === 'ongoing' ? (
            ongoingTeams.length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">
                No ongoing projects yet. Create or join a team to start collecting media.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {ongoingTeams.map((team) => (
                  <Link
                    key={team.id}
                    to={`/team/${team.id}`}
                    className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/40 transition flex items-center justify-between"
                  >
                    <div>
                      <h3 className="font-semibold text-white">{team.name}</h3>
                      <p className="text-xs text-slate-400 mt-1 capitalize">
                        Role: {team.role} • Auto-album: @{profile?.username}
                      </p>
                    </div>
                    <Camera className="w-5 h-5 text-emerald-400" />
                  </Link>
                ))}
              </div>
            )
          ) : completedTeams.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              No completed project archives yet. Teams marked as Completed will appear here.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {completedTeams.map((team) => (
                <Link
                  key={team.id}
                  to={`/team/${team.id}`}
                  className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition flex items-center justify-between"
                >
                  <div>
                    <h3 className="font-semibold text-white">{team.name}</h3>
                    <p className="text-xs text-emerald-400 mt-1 flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5" /> Archived / Completed
                    </p>
                  </div>
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}