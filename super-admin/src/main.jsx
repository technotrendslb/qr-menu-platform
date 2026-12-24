import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { API_CONNECTION_EVENT, isApiUnavailable } from './api';
import Landing from './pages/Landing';
import Admin from './pages/Admin';
import './styles.css';
import './pages/customers.css';
import './public-refresh.css';
import './customer-password-reset.css';

function ApiConnectionScreen() {
  const [unavailable, setUnavailable] = useState(() => isApiUnavailable());
  useEffect(() => {
    const sync = () => setUnavailable(isApiUnavailable());
    window.addEventListener(API_CONNECTION_EVENT, sync);
    sync();
    return () => window.removeEventListener(API_CONNECTION_EVENT, sync);
  }, []);
  if (!unavailable) return null;
  return <main className="api-connection-screen" role="alert" aria-live="assertive">
    <section className="api-connection-card">
      <span className="api-connection-icon" aria-hidden="true">!</span>
      <p className="api-connection-label">SERVER CONNECTION</p>
      <h1>No connection to server</h1>
      <p>The app could not reach the server. Check your connection and try again.</p>
      <button className="btn" type="button" onClick={() => window.location.reload()}>Try again</button>
    </section>
  </main>;
}

createRoot(document.getElementById('root')).render(
  <>
    <BrowserRouter><Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/reset-password" element={<Navigate to="/admin/customers" replace />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="/admin/:section" element={<Admin />} />
      <Route path="/settings" element={<Navigate to="/admin/settings" replace />} />
      <Route path="/superadmin" element={<Navigate to="/admin" replace />} />
      <Route path="/super-admin" element={<Navigate to="/admin" replace />} />
      <Route path="/superadmin/settings" element={<Navigate to="/admin/settings" replace />} />
      <Route path="/super-admin/settings" element={<Navigate to="/admin/settings" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes></BrowserRouter>
    <ApiConnectionScreen />
  </>
);
