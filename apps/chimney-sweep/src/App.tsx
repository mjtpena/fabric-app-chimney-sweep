import { Navigate, Route, Routes } from 'react-router-dom';

import { AppShell } from '@x10/shared/runtime';

import { AboutPage } from './pages/AboutPage';
import { DraughtGaugePage } from './pages/DraughtGaugePage';
import { FluePage } from './pages/FluePage';
import { HomePage } from './pages/HomePage';
import { SootBookPage } from './pages/SootBookPage';
import { SweepPage } from './pages/SweepPage';

export function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <AppShell immersive>
            <HomePage />
          </AppShell>
        }
      />
      <Route
        path="/flue"
        element={
          <AppShell>
            <FluePage />
          </AppShell>
        }
      />
      <Route
        path="/soot-book"
        element={
          <AppShell>
            <SootBookPage />
          </AppShell>
        }
      />
      <Route
        path="/sweep"
        element={
          <AppShell>
            <SweepPage />
          </AppShell>
        }
      />
      <Route
        path="/draught-gauge"
        element={
          <AppShell>
            <DraughtGaugePage />
          </AppShell>
        }
      />
      <Route
        path="/about"
        element={
          <AppShell>
            <AboutPage />
          </AppShell>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
