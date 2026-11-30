import { useCallback, useEffect, useState } from 'react';
import { LogOut, Loader2, RefreshCw, LayoutDashboard, FilePlus2, Send, Settings, Menu, X, BellRing } from 'lucide-react';
import { AuthProvider, useAuth } from './lib/auth';
import { supabase, type Invoice } from './lib/supabase';
import { LiveClock } from './lib/LiveClock';
import LoginPage from './pages/LoginPage';
import Dashboard from './pages/Dashboard';
import CreateInvoicePage from './pages/CreateInvoicePage';
import SendToBranchPage from './pages/SendToBranchPage';
import InvoiceDetailPage from './pages/InvoiceDetailPage';
import SettingsPage from './pages/SettingsPage';

type View =
  | { page: 'dashboard' }
  | { page: 'create' }
  | { page: 'send_to_branch' }
  | { page: 'detail'; id: string }
  | { page: 'settings' };

function Shell() {
  const { user, loading } = useAuth();
  const [view, setView] = useState<View>({ page: 'dashboard' });
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [returnedInvoiceIds, setReturnedInvoiceIds] = useState<Set<string>>(new Set());
  const [dataLoading, setDataLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const loadData = useCallback(async () => {
    setDataLoading(true);
    const [{ data: invs, error }, { data: returnedExpenses }] = await Promise.all([
      supabase.from('invoices').select('*').order('created_at', { ascending: false }),
      supabase.from('invoice_returned_expenses').select('invoice_id'),
    ]);
    if (!error && invs) setInvoices(invs);
    const returnedIds = (returnedExpenses ?? []).map((row: { invoice_id: string }) => row.invoice_id);
    setReturnedInvoiceIds(new Set(returnedIds));
    setDataLoading(false);
  }, []);

  useEffect(() => {
    if (user) loadData();
  }, [user, refreshKey, loadData]);

  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(loadData, 30000);
    return () => window.clearInterval(interval);
  }, [user, loadData]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
      </div>
    );
  }

  if (!user) return <LoginPage />;

  async function handleSignOut() {
    await supabase.auth.signOut();
    setView({ page: 'dashboard' });
  }

  const navItems = [
    { key: 'dashboard', label: 'داشبورد', icon: LayoutDashboard },
    { key: 'create', label: 'ثبت صورتحساب', icon: FilePlus2 },
    { key: 'send_to_branch', label: 'ارسال ارزیاب', icon: Send },
    { key: 'settings', label: 'تنظیمات', icon: Settings, adminOnly: true },
  ].filter((item) => !item.adminOnly || user.role === 'admin');

  function navigate(v: View) {
    setView(v);
    setSidebarOpen(false);
  }

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <nav className="flex-1 space-y-1 p-3">
        {navItems.map((item) => (
          <button
            key={item.key}
            onClick={() => navigate({ page: item.key as 'dashboard' | 'create' | 'send_to_branch' | 'settings' })}
            className={`w-full flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
              view.page === item.key
                ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/30'
                : 'text-slate-300 hover:bg-white/5 border border-transparent'
            }`}
          >
            <item.icon className="w-4.5 h-4.5 w-[18px] h-[18px]" />
            {item.label}
          </button>
        ))}
      </nav>
      <div className="p-3 border-t border-white/10">
        <button onClick={handleSignOut} className="w-full btn-ghost justify-start">
          <LogOut className="w-4 h-4" />
          خروج از حساب
        </button>
      </div>
    </div>
  );

  const pendingApprovalCount = invoices.filter((invoice) => ['sent_to_branch', 'branch_received'].includes(invoice.workflow_stage)).length;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* ستون کناری دسکتاپ */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 sticky top-0 h-screen border-l border-white/10 bg-slate-950/60 backdrop-blur-xl">
        <div className="flex items-center gap-3 p-4 border-b border-white/10">
          <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-xl ring-1 ring-white/25 shadow-lg shadow-black/30 flex items-center justify-center overflow-hidden shrink-0 p-1.5">
            <img src="/alborz-logo.png" alt="بیمه البرز" className="w-full h-full object-contain rounded-lg" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xs font-bold text-slate-100 leading-5">
              سامانه مدیریت صورتحساب مراکز درمانی
            </h1>
            <p className="text-[11px] text-slate-400 leading-4">
              طرف قرارداد شرکت بیمه البرز
            </p>
          </div>
        </div>
        {sidebarContent}
      </aside>

      {/* کشوی موبایل */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <aside className="absolute right-0 top-0 h-full w-72 bg-slate-950 border-l border-white/10 flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-white/10">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-white/15 backdrop-blur-xl ring-1 ring-white/25 shadow-lg shadow-black/30 flex items-center justify-center overflow-hidden shrink-0 p-1">
                  <img src="/alborz-logo.png" alt="بیمه البرز" className="w-full h-full object-contain rounded-md" />
                </div>
                <div>
                  <h1 className="text-xs font-bold text-slate-100 leading-4">سامانه مدیریت صورتحساب</h1>
                  <p className="text-[11px] text-slate-400">بیمه البرز</p>
                </div>
              </div>
              <button onClick={() => setSidebarOpen(false)} className="p-2 rounded-lg hover:bg-white/10 text-slate-300">
                <X className="w-5 h-5" />
              </button>
            </div>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* بدنه اصلی */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-40 bg-slate-950/70 backdrop-blur-xl border-b border-white/10">
          <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 rounded-xl hover:bg-white/10 text-slate-200">
                <Menu className="w-5 h-5" />
              </button>
              <div className="lg:hidden w-11 h-11 rounded-xl bg-white/15 backdrop-blur-xl ring-1 ring-white/25 shadow-lg shadow-black/30 flex items-center justify-center overflow-hidden shrink-0 p-1">
                <img src="/alborz-logo.png" alt="بیمه البرز" className="w-full h-full object-contain rounded-md" />
              </div>
              <div className="hidden sm:block lg:hidden">
                <h1 className="text-sm font-bold text-slate-100">سامانه مدیریت صورتحساب</h1>
              </div>
            </div>
            <div className="flex items-center gap-3 sm:gap-5">
              <div className="hidden sm:block">
                <LiveClock />
              </div>
              <span className="text-xs text-slate-400 hidden md:inline">
                {user.full_name} · {user.role === 'admin' ? 'مدیر' : 'ارزیاب'}
              </span>
              {user.role === 'admin' && pendingApprovalCount > 0 && (
                <button onClick={() => navigate({ page: 'dashboard' })} title="اسناد منتظر تأیید نهایی" className="relative p-2 rounded-xl hover:bg-amber-500/10 text-amber-300 transition">
                  <BellRing className="w-4 h-4" />
                  <span className="absolute -top-1 -left-1 min-w-4 h-4 rounded-full bg-amber-400 px-1 text-[10px] leading-4 text-slate-950 font-bold">
                    {pendingApprovalCount}
                  </span>
                </button>
              )}
              <button onClick={() => setRefreshKey((k) => k + 1)} title="به‌روزرسانی" className="p-2 rounded-xl hover:bg-white/10 text-slate-300 transition">
                <RefreshCw className={`w-4 h-4 ${dataLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
          <div className="sm:hidden px-4 pb-2">
            <LiveClock />
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 py-6 max-w-7xl w-full mx-auto">
          {view.page === 'dashboard' && (
            <Dashboard
              invoices={invoices}
              returnedInvoiceIds={returnedInvoiceIds}
              loading={dataLoading}
              isAdmin={user.role === 'admin'}
              onOpen={(inv) => navigate({ page: 'detail', id: inv.id })}
              onNew={() => navigate({ page: 'create' })}
            />
          )}
          {view.page === 'create' && (
            <CreateInvoicePage
              onDone={() => {
                navigate({ page: 'dashboard' });
                setRefreshKey((k) => k + 1);
              }}
            />
          )}
          {view.page === 'send_to_branch' && (
            <SendToBranchPage onChanged={() => setRefreshKey((k) => k + 1)} />
          )}
          {view.page === 'detail' && (
            <InvoiceDetailPage
              id={view.id}
              onChanged={() => setRefreshKey((k) => k + 1)}
            />
          )}
          {view.page === 'settings' && user.role === 'admin' && <SettingsPage />}
        </main>

        <footer className="px-4 sm:px-6 pb-8 pt-4 text-center border-t border-white/10 mt-4">
          <p className="text-xs text-slate-400">
            سامانه مدیریت صورتحساب مراکز درمانی طرف قرارداد شرکت بیمه البرز
          </p>
          <p className="text-xs text-slate-500 mt-1">
            طراح سایت: محمد جلال شیرازیان
          </p>
        </footer>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
