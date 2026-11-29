import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import Race3DTest from './Race3DTest.jsx';
import './style.css';

const isRace3DTest =
  new URLSearchParams(window.location.search).get('race3d') === '1';

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('MATH_RACING_RENDER_ERROR:', error, info?.componentStack || '');
  }

  render() {
    if (this.state.error) {
      const message = this.state.error?.message || String(this.state.error);
      return (
        <main style={{ minHeight: '100vh', padding: 24, boxSizing: 'border-box', background: '#071426', color: '#f8fafc', fontFamily: 'system-ui, sans-serif' }}>
          <section style={{ maxWidth: 850, margin: '40px auto', padding: 24, border: '1px solid #ef4444', borderRadius: 16, background: '#111827' }}>
            <h1 style={{ color: '#fca5a5' }}>MATH RACING gagal dimuat</h1>
            <p>Aplikasi mengalami kesalahan saat menampilkan halaman. Kirimkan pesan di bawah ini kepada pengembang.</p>
            <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', padding: 16, borderRadius: 10, background: '#030712', color: '#fde68a' }}>{message}</pre>
            <button onClick={() => window.location.reload()} style={{ padding: '12px 18px', border: 0, borderRadius: 9, fontWeight: 800, cursor: 'pointer' }}>Muat ulang aplikasi</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  document.body.innerHTML = '<main style="padding:24px;color:white;background:#071426;font:16px system-ui">MATH RACING: elemen aplikasi (#root) tidak ditemukan.</main>';
} else {
  createRoot(rootElement).render(
    <AppErrorBoundary>
      {isRace3DTest ? <Race3DTest /> : <App />}
    </AppErrorBoundary>
  );
}
