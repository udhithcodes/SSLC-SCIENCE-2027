import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, Save, User } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { getStaleCached, setCached } from '../lib/cache';
import { useAuth } from '../contexts/AuthContext';
import { ExamHistoryItem } from '../types';

export function ProfilePage() {
  const { profile, refreshProfile, signOut } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState<ExamHistoryItem[]>(
    () => getStaleCached<ExamHistoryItem[]>('exam_history')?.data ?? [],
  );

  useEffect(() => {
    setFullName(profile?.full_name || '');
  }, [profile]);

  useEffect(() => {
    const cached = getStaleCached<ExamHistoryItem[]>('exam_history');
    if (cached?.data) setHistory(cached.data);
    if (!cached?.isFresh) {
      apiRequest<ExamHistoryItem[]>('/api/exams/history')
        .then((h) => {
          setCached('exam_history', h);
          setHistory(h);
        })
        .catch(() => {});
    }
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ full_name: fullName }),
      });
      await refreshProfile();
      setMessage('Profile updated.');
    } catch (err: any) {
      setMessage(err?.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  if (!profile) return null;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#302424] text-[#FCF4EE]">
              <User className="h-7 w-7" />
            </div>
            <div>
              <h1 className="font-heading text-2xl font-bold text-[#302424]">
                {profile.full_name || 'Student'}
              </h1>
              <p className="text-sm text-[#433333]">{profile.email}</p>
              <span className="mt-1 inline-block rounded-md bg-[#E7DCCB] px-2 py-0.5 text-xs font-semibold capitalize text-[#302424]">
                {profile.role}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-2 rounded-xl border border-[#302424] bg-[#FFFAF5] px-4 py-2 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB]"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-6 max-w-md space-y-3 border-t border-[#E7DCCB] pt-5">
          <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
            Full Name
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="flex-1 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-sm text-[#302424]"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#433333]"
            >
              <Save className="h-3.5 w-3.5" />
              Save
            </button>
          </div>
          {message && <p className="text-xs text-[#433333]">{message}</p>}
        </form>
      </section>

      <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
        <h2 className="font-heading text-lg font-bold text-[#302424]">
          Examination History ({history.length})
        </h2>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-[#AC9F92]">No tests completed yet.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {history.map((item) => (
              <Link
                key={item.result_id}
                to={`/exam/${item.attempt_id}/result`}
                className="flex items-center justify-between rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-4 py-3 hover:bg-[#E7DCCB]/40"
              >
                <div>
                  <p className="text-sm font-semibold text-[#302424]">{item.title}</p>
                  <p className="text-xs capitalize text-[#AC9F92]">
                    {item.mode} · {item.attempted_count}/{item.total_questions} attempted
                  </p>
                </div>
                <span className="rounded-lg bg-[#302424] px-2.5 py-1 text-xs font-bold text-[#FCF4EE]">
                  {item.percentage}%
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
