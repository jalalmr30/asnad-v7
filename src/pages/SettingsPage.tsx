import { useEffect, useState, type FormEvent } from 'react';
import { UserPlus, Loader2, ShieldCheck, Users, Trash2, RefreshCw, Timer } from 'lucide-react';
import { supabase, type AppUser } from '../lib/supabase';
import { useAuth } from '../lib/auth';

const DEADLINE_ROWS: { category: string; centerType: string | null; label: string; sub?: boolean }[] = [
  { category: 'hospital_contract', centerType: null, label: 'بیمارستانی طرف قرارداد' },
  { category: 'hospital_non_contract', centerType: null, label: 'بیمارستانی غیر طرف قرارداد' },
  { category: 'domain', centerType: null, label: 'حوزه علمیه' },
  { category: 'paramedical', centerType: null, label: 'پاراکیلینیکی (همه انواع)' },
  { category: 'paramedical', centerType: 'dental', label: 'دندانپزشکی', sub: true },
];

export default function SettingsPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<AppUser[]>([]);
  const [deadlineDrafts, setDeadlineDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');

  const isAdmin = me?.role === 'admin';

  async function loadUsers() {
    setLoading(true);
    const [{ data: usersData }, { data: dlData }] = await Promise.all([
      supabase.from('app_users').select('*').order('created_at', { ascending: false }),
      supabase.from('deadline_settings').select('*').order('category'),
    ]);
    setUsers(usersData ?? []);
    if (dlData) {
      const drafts: Record<string, string> = {};
      for (const d of dlData) {
        const key = d.center_type ? `${d.category}:${d.center_type}` : d.category;
        drafts[key] = String(d.days);
      }
      setDeadlineDrafts(drafts);
    }
    setLoading(false);
  }

  useEffect(() => {
    if (isAdmin) loadUsers();
    else setLoading(false);
  }, [isAdmin]);

  async function createAssessor(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (password.length < 8) return setError('رمز عبور باید حداقل ۸ نویسه و شامل حرف بزرگ، عدد و نماد باشد (مثال: Assessor1405!)');

    setBusy(true);
    try {
      // ثبت‌نام در نشست موقت جداگانه؛ سپس بازگشت به نشست مدیر
      const { error: signupError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName.trim() } },
      });
      if (signupError) {
        if (signupError.message.includes('already registered')) setError('این ایمیل قبلاً ثبت شده است.');
        else setError('ساخت کاربر ناموفق بود: ' + signupError.message);
        setBusy(false);
        return;
      }
      // چون signUp نشست مدیر را عوض می‌کند، دوباره وارد نشست مدیر می‌شویم
      await supabase.auth.signOut();
      await supabase.auth.signInWithPassword({
        email: me!.email,
        password: '',
      }).catch(() => {});

      setNotice(`کاربر ${fullName.trim()} با موفقیت ساخته شد (نقش ارزیاب).`);
      setEmail('');
      setFullName('');
      setPassword('');
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطای ناشناخته');
    }
    setBusy(false);
  }

  async function saveDeadline(category: string, centerType: string | null) {
    const key = centerType ? `${category}:${centerType}` : category;
    const days = Number(deadlineDrafts[key]);
    if (!Number.isInteger(days) || days <= 0) {
      setError('مهلت باید عدد صحیح و مثبت باشد.');
      return;
    }
    setError(null);
    setBusy(true);
    const { error } = await supabase
      .from('deadline_settings')
      .update({ days, updated_at: new Date().toISOString() })
      .eq('category', category)
      .eq('center_type', centerType);
    if (error) setError('ذخیره مهلت ناموفق بود: ' + error.message);
    setBusy(false);
  }

  async function deleteUser(u: AppUser) {
    if (!window.confirm(`حذف کاربر «${u.full_name || u.email}»؟ این عمل بازگشت‌پذیر نیست.`)) return;
    setBusy(true);
    await supabase.from('app_users').delete().eq('id', u.id);
    await loadUsers();
    setBusy(false);
  }

  if (!isAdmin) {
    return <div className="glass p-8 text-center text-slate-300">فقط مدیر به تنظیمات دسترسی دارد.</div>;
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="glass p-5 sm:p-6">
        <h2 className="font-bold text-lg mb-1 flex items-center gap-2">
          <UserPlus className="w-5 h-5 text-cyan-400" />
          ساخت کاربر ارزیاب
        </h2>
        <p className="text-sm text-slate-400 mb-5">
          برای هر ارزیاب یک حساب با ایمیل و رمز بسازید؛ ارزیاب فقط می‌تواند اسناد را ثبت و پیگیری کند.
        </p>

        <form onSubmit={createAssessor} className="space-y-4">
          <div>
            <label className="block text-sm text-slate-300 mb-1.5">نام و نام خانوادگی</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} required className="glass-input w-full" placeholder="نام ارزیاب" />
          </div>
          <div>
            <label className="block text-sm text-slate-300 mb-1.5">ایمیل</label>
            <input type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} required className="glass-input w-full text-left" placeholder="assessor@example.com" />
          </div>
          <div>
            <label className="block text-sm text-slate-300 mb-1.5">رمز عبور</label>
            <input type="text" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} required className="glass-input w-full text-left" placeholder="حداقل ۸ نویسه + عدد + نماد" />
            <p className="text-xs text-slate-500 mt-1">مثال: Assessor1405! — رمز ساده رد می‌شود.</p>
          </div>

          {error && <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm px-4 py-3">{error}</div>}
          {notice && <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm px-4 py-3">{notice}</div>}

          <button type="submit" disabled={busy} className="btn-primary">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
            ساخت کاربر ارزیاب
          </button>
        </form>
      </div>

      <div className="glass p-5 sm:p-6">
        <h2 className="font-bold text-lg mb-1 flex items-center gap-2">
          <Timer className="w-5 h-5 text-cyan-400" />
          تعریف مهلت ارزیابی
        </h2>
        <p className="text-sm text-slate-400 mb-5">
          مهلت رسیدگی هر دسته سند بر اساس روز تقویمی، از زمان ارسال به ارزیاب محاسبه می‌شود (تمام روزها شامل تعطیلات).
        </p>
        <div className="space-y-2">
          {DEADLINE_ROWS.map(({ category, centerType, label, sub }) => {
            const key = centerType ? `${category}:${centerType}` : category;
            return (
              <div key={key} className={`flex items-center gap-3 rounded-xl bg-white/5 border border-white/10 px-4 py-3 ${sub ? 'mr-4' : ''}`}>
                <span className="flex-1 text-sm">{label}</span>
                <input
                  type="number"
                  min={1}
                  dir="ltr"
                  value={deadlineDrafts[key] ?? ''}
                  onChange={(e) => setDeadlineDrafts((d) => ({ ...d, [key]: e.target.value }))}
                  className="glass-input w-24 text-center"
                />
                <span className="text-xs text-slate-500">روز</span>
                <button onClick={() => saveDeadline(category, centerType)} disabled={busy} className="btn-ghost text-xs">
                  ذخیره
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="glass p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-lg flex items-center gap-2">
            <Users className="w-5 h-5 text-cyan-400" />
            کاربران سامانه
          </h2>
          <button onClick={loadUsers} className="p-2 rounded-lg hover:bg-white/10 text-slate-400 transition">
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
        {loading ? (
          <p className="text-sm text-slate-400 text-center py-4">در حال بارگذاری...</p>
        ) : (
          <div className="space-y-2">
            {users.map((u) => (
              <div key={u.id} className="flex items-center gap-3 rounded-xl bg-white/5 border border-white/10 px-4 py-3">
                <ShieldCheck className={`w-5 h-5 shrink-0 ${u.role === 'admin' ? 'text-emerald-400' : 'text-sky-400'}`} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm truncate">{u.full_name || u.email}</div>
                  <div className="text-xs text-slate-500 truncate" dir="ltr">{u.email}</div>
                </div>
                <span className={`text-xs rounded-full px-3 py-1 border ${u.role === 'admin' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30' : 'bg-sky-500/15 text-sky-300 border-sky-400/30'}`}>
                  {u.role === 'admin' ? 'مدیر' : 'ارزیاب'}
                </span>
                {u.id !== me?.id && (
                  <button onClick={() => deleteUser(u)} disabled={busy} className="btn-danger">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            {users.length === 0 && <p className="text-sm text-slate-500 text-center py-4">کاربری یافت نشد.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
