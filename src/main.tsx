import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initNativeShell } from './lib/native'
import { initAnalytics } from './lib/analytics';

// Initialize analytics (GA4 & Microsoft Clarity) if configured
initAnalytics();

// Status bar, keyboard resize and the hardware back button, before first paint.
// No-op on the web build.
initNativeShell();


createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
