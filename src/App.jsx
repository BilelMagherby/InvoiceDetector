import { useEffect } from 'react';
import { ToastContainer } from './components/ToastContainer';
import { AuditWorkspacePage } from './pages/AuditWorkspacePage';
import { useAppStore } from './store/useAppStore';

export function App() {
  const initializeApp = useAppStore((s) => s.initializeApp);
  const initialized = useAppStore((s) => s.initialized);

  useEffect(() => {
    initializeApp();
  }, [initializeApp]);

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
