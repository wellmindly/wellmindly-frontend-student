import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initNativeShell } from './lib/native'
import { initAnalytics } from './lib/analytics';
import { whenHomeReady } from './lib/homeBoot';

// Initialize analytics (GA4 & Microsoft Clarity) if configured
initAnalytics();

// Status bar, keyboard resize and the hardware back button, before first paint.
// No-op on the web build.
initNativeShell();


// On the prerendered home page (home.html) createRoot replaces markup that is
// already on screen; whenHomeReady holds it until the hero has painted. Every
// other page, and the native apps, start at once.
whenHomeReady(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)
