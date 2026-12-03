import { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import {
  X,
  User,
  Mail,
  Calendar,
  Sparkles,
  FolderOpen,
  CheckCircle2,
  Edit3,
  Save,
  ArrowRight,
  LogOut,
  Camera,
  Shield,
} from 'lucide-react';

export default function ProfileSidebar({
  isOpen,
  onClose,
  user,
  profile,
  setProfile,
  teams = [],
  uploadCount = 0,
  onLogout,
}) {
  const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'ongoing' | 'completed'
  const [editingBio, setEditingBio] = useState(false);
  const [bioInput, setBioInput] = useState(profile?.bio || '');
  const [savingBio, setSavingBio] = useState(false);

  if (!isOpen) return null;

  const ongoingTeams = teams.filter((t) => t.status !== 'completed');
  const completedTeams = teams.filter((t) => t.status === 'completed');

  const handleSaveBio = async () => {
    if (!user) return;
    setSavingBio(true);
    const { error } = await supabase
      .from('profiles')
      .update({ bio: bioInput.trim() })
      .eq('id', user.id);
    setSavingBio(false);
    if (!error && setProfile) {
      setProfile((prev) => ({ ...prev, bio: bioInput.trim() }));
    }
    setEditingBio(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/65 backdrop-blur-xs transition-opacity"
      />

      {/* Left Slide-Over Drawer */}
      <aside className="relative z-10 w-full max-w-md bg-slate-900 border-r border-slate-800 h-full flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-lg font-bold text-emerald-400 uppercase">
              {profile?.username?.[0] || user?.email?.[0] || 'U'}
            </div>
            <div>
              <h2 className="text-base font-bold text-white leading-tight">
                @{profile?.username || user?.email?.split('@')[0] || 'member'}
              </h2>
              <p className="text-xs text-slate-400 truncate max-w-[220px]">
                {profile?.email || user?.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs inside Sidebar */}
        <div className="grid grid-cols-3 gap-1 p-2 m-4 mb-0 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`py-2 px-2 rounded-lg transition cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Profile
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ongoing')}
            className={`py-2 px-2 rounded-lg transition cursor-pointer ${
              activeTab === 'ongoing'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Ongoing ({ongoingTeams.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('completed')}
            className={`py-2 px-2 rounded-lg transition cursor-pointer ${
              activeTab === 'completed'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Completed ({completedTeams.length})
          </button>
        </div>

        {/* Drawer Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* TAB 1: USER INFORMATION & STATS */}
          {activeTab === 'profile' && (
            <>
              {/* Quick Stats */}
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-lg font-bold text-white">{ongoingTeams.length}</div>
                  <div className="text-[11px] text-slate-400">Ongoing</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-lg font-bold text-emerald-400">{completedTeams.length}</div>
                  <div className="text-[11px] text-slate-400">Completed</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-lg font-bold text-white">{uploadCount}</div>
                  <div className="text-[11px] text-slate-400">Uploads</div>
                </div>
              </div>

              {/* Personal Details */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3 text-sm">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Account Details
                </h3>

                <div className="flex items-center justify-between text-slate-300">
                  <span className="flex items-center gap-2 text-slate-400">
                    <User className="w-4 h-4 text-emerald-400" /> Username
                  </span>
                  <span className="font-medium text-white">@{profile?.username || '—'}</span>
                </div>

                <div className="flex items-center justify-between text-slate-300">
                  <span className="flex items-center gap-2 text-slate-400">
                    <Mail className="w-4 h-4 text-emerald-400" /> Email
                  </span>
                  <span className="font-medium text-white truncate max-w-[190px]">
                    {profile?.email || user?.email}
                  </span>
                </div>

                <div className="flex items-center justify-between text-slate-300">
                  <span className="flex items-center gap-2 text-slate-400">
                    <Calendar className="w-4 h-4 text-emerald-400" /> Date of Birth
                  </span>
                  <span className="font-medium text-white">{profile?.dob || 'Not set'}</span>
                </div>

                <div className="flex items-center justify-between text-slate-300">
                  <span className="flex items-center gap-2 text-slate-400">
                    <Shield className="w-4 h-4 text-emerald-400" /> Gender
                  </span>
                  <span className="font-medium text-white">{profile?.gender || 'Not set'}</span>
                </div>

                <div className="flex items-center justify-between text-slate-300">
                  <span className="flex items-center gap-2 text-slate-400">
                    <Sparkles className="w-4 h-4 text-emerald-400" /> Member Since
                  </span>
                  <span className="font-medium text-white">
                    {profile?.created_at
                      ? new Date(profile.created_at).toLocaleDateString()
                      : 'Recently'}
                  </span>
                </div>
              </div>

              {/* Bio / Role Note */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Bio / Creative Role
                  </span>
                  {!editingBio ? (
                    <button
                      type="button"
                      onClick={() => {
                        setBioInput(profile?.bio || '');
                        setEditingBio(true);
                      }}
                      className="text-xs text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={savingBio}
                      onClick={handleSaveBio}
                      className="text-xs text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" /> {savingBio ? 'Saving...' : 'Save'}
                    </button>
                  )}
                </div>

                {editingBio ? (
                  <textarea
                    rows={3}
                    value={bioInput}
                    onChange={(e) => setBioInput(e.target.value)}
                    placeholder="Event photographer, colorist, or team lead..."
                    className="w-full p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                ) : (
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {profile?.bio || 'No bio added yet. Click Edit to add a note for your teams.'}
                  </p>
                )}
              </div>
            </>
          )}

          {/* TAB 2: ONGOING TEAMS & AUTO-ALBUMS */}
          {activeTab === 'ongoing' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                Active workspaces where you can upload, organize, and edit media.
              </p>
              {ongoingTeams.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 text-center text-sm text-slate-400">
                  No ongoing teams yet.
                </div>
              ) : (
                ongoingTeams.map((team) => (
                  <Link
                    key={team.id}
                    to={`/team/${team.id}`}
                    onClick={onClose}
                    className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/40 transition flex items-center justify-between group"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <FolderOpen className="w-4 h-4 text-emerald-400" />
                        <h4 className="font-semibold text-white group-hover:text-emerald-300">
                          {team.name}
                        </h4>
                      </div>
                      <p className="text-xs text-slate-400 mt-1 capitalize">
                        Role: {team.role} • Personal album: @{profile?.username || 'member'}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400" />
                  </Link>
                ))
              )}
            </div>
          )}

          {/* TAB 3: COMPLETED TEAMS & ARCHIVES */}
          {activeTab === 'completed' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                Finished shoots and archived team albums.
              </p>
              {completedTeams.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 text-center text-sm text-slate-400">
                  No completed teams yet. Mark a team as Completed in Team Settings to archive it here.
                </div>
              ) : (
                completedTeams.map((team) => (
                  <Link
                    key={team.id}
                    to={`/team/${team.id}`}
                    onClick={onClose}
                    className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition flex items-center justify-between group"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <h4 className="font-semibold text-white">{team.name}</h4>
                      </div>
                      <p className="text-xs text-slate-400 mt-1 capitalize">
                        Archived • Role: {team.role}
                      </p>
                    </div>
                    <Camera className="w-4 h-4 text-slate-500 group-hover:text-white" />
                  </Link>
                ))
              )}
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        <div className="p-4 border-t border-slate-800 flex items-center justify-between">
          <Link
            to="/profile"
            onClick={onClose}
            className="text-xs font-medium text-emerald-400 hover:underline"
          >
            Open Full Profile View →
          </Link>
          <button
            type="button"
            onClick={onLogout}
            className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-red-500/40 text-xs font-semibold text-red-400 flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Log out
          </button>
        </div>
      </aside>
    </div>
  );
}