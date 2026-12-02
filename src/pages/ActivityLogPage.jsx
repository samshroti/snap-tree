import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Shield } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function ActivityLogPage() {
  const { teamId } = useParams();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadLogs() {
      const { data } = await supabase
        .from('activity_logs')
        .select('id, action, details, created_at, profiles(username), media_items(file_name)')
        .eq('team_id', teamId)
        .order('created_at', { ascending: false })
        .limit(200);

      setLogs(data || []);
      setLoading(false);
    }
    if (teamId) loadLogs();
  }, [teamId]);

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <Link
            to={`/team/${teamId}`}
            className="p-2 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold">Team Activity Log</h1>
            <p className="text-xs text-slate-400 inline-flex items-center gap-1 mt-0.5">
              <Shield className="w-3.5 h-3.5 text-emerald-400" />
              Immutable audit records enforced by database policy
            </p>
          </div>
        </div>

        {loading ? (
          <p className="text-slate-400">Loading log...</p>
        ) : logs.length === 0 ? (
          <p className="text-slate-500">No activity recorded yet.</p>
        ) : (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 divide-y divide-slate-800">
            {logs.map((log) => (
              <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <div>
                  <span className="font-semibold text-emerald-400">@{log.profiles?.username || 'member'}</span>{' '}
                  <span className="text-slate-300">{log.action.replaceAll('_', ' ')}</span>{' '}
                  <span className="font-medium text-white">
                    {log.media_items?.file_name || log.details?.file_name || ''}
                  </span>
                  {log.details?.album_name && (
                    <span className="text-slate-400"> → {log.details.album_name}</span>
                  )}
                </div>
                <span className="text-xs text-slate-500 shrink-0">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}