import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';

export default function JoinTeamPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  useEffect(() => {
    async function join() {
      try {
        const { data: teamId, error: err } = await supabase.rpc('join_team_by_code', {
          p_code: code,
        });
        if (err) throw err;
        navigate(`/team/${teamId}`, { replace: true });
      } catch (err) {
        setError(err.message);
      }
    }
    if (code) join();
  }, [code, navigate]);

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-4">
        {error ? (
          <>
            <h2 className="text-xl font-bold text-red-400">Could not join team</h2>
            <p className="text-sm text-slate-400">{error}</p>
            <button
              onClick={() => navigate('/teams')}
              className="px-4 py-2 rounded-lg bg-slate-800 text-sm"
            >
              Back to Team Picker
            </button>
          </>
        ) : (
          <p className="text-slate-300">Joining team with code {code}...</p>
        )}
      </div>
    </div>
  );
}