import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Landing from './pages/Landing';
import Admin from './pages/Admin';
import './styles.css';
import './pages/customers.css';
import './public-refresh.css';
import './customer-password-reset.css';

createRoot(document.getElementById('root')).render(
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
);
