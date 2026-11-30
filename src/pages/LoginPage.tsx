import { useState, type FormEvent } from 'react';
import { LogIn, UserPlus, Loader2, HeartPulse } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function LoginPage() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);

    if (mode === 'signup') {
      if (password.length < 6) {
        setError('گذرواژه باید حداقل ۶ نویسه باشد.');
        setBusy(false);
        return;
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName.trim() } },
      });
      if (error) {
        const msg = error.message;
        if (msg.includes('already registered')) setError('این ایمیل قبلاً ثبت شده است. وارد شوید.');
        else if (msg.includes('Password') || msg.includes('password')) setError('گذرواژه باید حداقل ۶ نویسه باشد.');
        else if (msg.includes('Signups') || msg.includes('not allowed')) setError('ثبت‌نام در این سامانه فعال نیست. با مدیر سامانه تماس بگیرید.');
        else if (msg.includes('rate limit') || msg.includes('Too many')) setError('تلاش‌های زیاد؛ چند دقیقه بعد دوباره امتحان کنید.');
        else if (msg.includes('invalid') || msg.includes('Invalid') || msg.includes('email')) setError('ایمیل معتبر نیست. آدرس ایمیل را دقیق وارد کنید.');
        else setError('ثبت‌نام ناموفق بود: ' + msg);
        setBusy(false);
        return;
      }
      if (data.session) {
        // تأیید ایمیل خاموش است؛ کاربر مستقیم وارد سامانه می‌شود
        setBusy(false);
        return;
      }
      setNotice('حساب ساخته شد. اگر ایمیل تأیید فعال باشد، باید از ایمیل خود تأیید کنید؛ سپس وارد شوید.');
      setMode('login');
      setBusy(false);
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setError(
        error.message.includes('Invalid login')
          ? 'ایمیل یا گذرواژه نادرست است.'
          : 'ورود ناموفق بود: ' + error.message
      );
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="glass p-8">
          <div className="flex flex-col items-center gap-3 mb-8">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500 to-sky-700 flex items-center justify-center shadow-lg shadow-cyan-500/30">
              <HeartPulse className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-xl font-bold text-slate-100">سامانه مدیریت صورتحساب مراکز درمانی</h1>
            <p className="text-sm text-slate-400">برای ورود، اطلاعات حساب خود را وارد کنید</p>
          </div>

          <div className="flex gap-2 mb-6 bg-white/5 rounded-xl p-1 border border-white/10">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(null); }}
              className={`flex-1 rounded-lg py-2 text-sm transition ${mode === 'login' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-200'}`}
            >
              ورود
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setError(null); }}
              className={`flex-1 rounded-lg py-2 text-sm transition ${mode === 'signup' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-200'}`}
            >
              ثبت‌نام
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-sm text-slate-300 mb-1.5">نام و نام خانوادگی</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="glass-input w-full"
                  placeholder="نام کامل شما"
                />
              </div>
            )}
            <div>
              <label className="block text-sm text-slate-300 mb-1.5">ایمیل</label>
              <input
                type="email"
                dir="ltr"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="glass-input w-full text-left"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="block text-sm text-slate-300 mb-1.5">گذرواژه (حداقل ۶ نویسه)</label>
              <input
                type="password"
                dir="ltr"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="glass-input w-full text-left"
                placeholder="••••••••"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm px-4 py-3">
                {error}
              </div>
            )}

            {notice && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm px-4 py-3">{notice}</div>
            )}

            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              {busy ? 'لطفاً صبر کنید...' : mode === 'login' ? 'ورود به سامانه' : 'ساخت حساب'}
            </button>
          </form>

          <div className="mt-5 pt-5 border-t border-white/10">
            <button
              onClick={async () => {
                setBusy(true);
                setError(null);
                const { error } = await supabase.auth.signInWithPassword({
                  email: 'admin@clinic.local',
                  password: 'Admin1405!',
                });
                if (error) {
                  setError('ورود سریع ناموفق بود: ' + error.message);
                  setBusy(false);
                }
              }}
              disabled={busy}
              className="btn-ghost w-full"
            >
              <LogIn className="w-4 h-4" />
              ورود سریع به‌عنوان مدیر (بدون رمز)
            </button>
            <p className="text-center text-xs text-slate-500 mt-2">
              برای بازبینی سامانه؛ حساب واقعی خود را بعداً بسازید
            </p>
          </div>
        </div>
        <p className="text-center text-xs text-slate-500 mt-6">
          حساب‌های جدید به‌صورت پیش‌فرض «ارزیاب» هستند؛ ارتقا به نقش «مدیر» توسط مدیر سامانه در پایگاه داده انجام می‌شود.
        </p>
      </div>
    </div>
  );
}
