import { useEffect } from 'react';
import { ToastContainer } from './components/ToastContainer';
import { AuditWorkspacePage } from './pages/AuditWorkspacePage';
import { useAppStore } from './store/useAppStore';

export function App() {
  const initializeApp = useAppStore((s) => s.initializeApp);
  const initialized = useAppStore((s) => s.initialized);
  const language = useAppStore((s) => s.settings.language || 'ar');

  useEffect(() => {
    initializeApp();
  }, [initializeApp]);

  useEffect(() => {
    const isEn = language === 'en';
    document.documentElement.lang = isEn ? 'en' : 'ar';
    document.documentElement.dir = isEn ? 'ltr' : 'rtl';
    document.title = isEn
      ? 'Smart Invoice Auditor — Financial Audit & Digital Archive'
      : 'المدقق الذكي للفواتير — نظام التدقيق المالي والأرشفة الرقمية';
  }, [language]);

  if (!initialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
        Loading Smart Invoice Auditor...
      </div>
    );
  }

  return (
    <>
      <AuditWorkspacePage />
      <ToastContainer />
    </>
  );
}

export default App;
