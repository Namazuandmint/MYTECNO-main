import React, { useEffect, useState } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { ThemeProvider, CssBaseline } from '@mui/material'
import { createAppTheme, type ThemeVariant } from './theme'

function Root() {
  const [mode, setMode] = useState<'light' | 'dark'>(() => {
    const v = localStorage.getItem('prefers-dark');
    return v === 'true' ? 'dark' : 'light';
  });
  const [fontSize, setFontSize] = useState<number>(() => {
    const v = localStorage.getItem('prefers-font-size');
    return v ? Number(v) : 14;
  });
  const [themeVariant, setThemeVariant] = useState<ThemeVariant>(() => {
    const v = localStorage.getItem('prefers-theme-variant');
    return (v as ThemeVariant) || 'default';
  });

  useEffect(() => {
    const handler = (e: Event) => {
      const ev = e as CustomEvent;
      const detail = ev.detail || {};
      if (detail.mode) setMode(detail.mode === 'dark' ? 'dark' : 'light');
      if (detail.fontSize) setFontSize(Number(detail.fontSize));
      if (detail.themeVariant) setThemeVariant(detail.themeVariant as ThemeVariant);
    };
    window.addEventListener('app-theme-change', handler as EventListener);
    return () => window.removeEventListener('app-theme-change', handler as EventListener);
  }, []);

  const theme = createAppTheme(mode, fontSize, themeVariant);

  return (
    <React.StrictMode>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <App />
      </ThemeProvider>
    </React.StrictMode>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(<Root />)