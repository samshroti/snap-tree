import Logo from '../components/Logo';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Camera, Users, FolderHeart, ShieldCheck, UserCircle2 } from 'lucide-react';

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      <header className="max-w-6xl w-full mx-auto px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="text-xl font-bold tracking-tight">Snap Tree</span>
        </div>
        <div className="flex items-center gap-3">
          {user ? (
            <>
              <Link
                to="/profile"
                className="px-3.5 py-2 text-sm font-medium text-slate-300 hover:text-white flex items-center gap-1.5"
              >
                <UserCircle2 className="w-4 h-4 text-emerald-400" />
                Profile
              </Link>
              <Link
                to="/teams"
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition"
              >
                Open Workspace
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/auth?mode=login"
                className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white"
              >
                Log in
              </Link>
              <Link
                to="/auth?mode=signup"
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition"
              >
                Get started
              </Link>
            </>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-16 flex flex-col items-center text-center justify-center">
        <span className="px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-6">
          Shared Team Media Workspace
        </span>
        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight max-w-3xl leading-tight">
          One home for every photo and video your team captures.
        </h1>
        <p className="mt-5 text-slate-400 text-base sm:text-lg max-w-2xl">
          Collect media from everyone in one place—with Google Photos-style browsing,
          role-based permissions, automatic member albums, and non-destructive edits.
        </p>

        <div className="mt-8 flex flex-wrap gap-4 justify-center">
          <Link
            to="/auth?mode=signup"
            className="px-6 py-3 rounded-xl bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400 transition"
          >
            Create a Team
          </Link>
          <Link
            to="/auth?mode=join"
            className="px-6 py-3 rounded-xl bg-slate-800 text-white font-semibold hover:bg-slate-700 transition"
          >
            Join a Team
          </Link>
        </div>

        <div className="mt-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 text-left w-full">
          {[
            { icon: Users, title: 'Multi-Team Hub', desc: 'Switch between active shoots, events, and completed project archives.' },
            { icon: FolderHeart, title: 'Auto-Sorted Albums', desc: 'Instant Photos, Videos, Shared, and per-member username albums.' },
            { icon: Camera, title: 'Photos & Videos', desc: 'Fast thumbnail grid with unified viewing, tagging, and 30-day trash.' },
            { icon: ShieldCheck, title: 'Granular Roles', desc: 'Owner, Admin, Editor, and Viewer enforced at the database level.' },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
              <Icon className="w-6 h-6 text-emerald-400 mb-3" />
              <h3 className="font-semibold text-white">{title}</h3>
              <p className="mt-1.5 text-sm text-slate-400">{desc}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}