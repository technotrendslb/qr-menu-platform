import React from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import Menu from './Menu';
import Home, { WebsiteProvider } from './Website';
import Admin from './Admin';
import Brochure from './Brochure';
import './styles.css';
import './interface.css';
import './restaurant-admin.css';
import './ordering-menu.css';
createRoot(document.getElementById('root')).render(
  <HashRouter><WebsiteProvider><Routes>
    <Route path="/" element={<Home />} />
    <Route path="/menu" element={<Menu />} />
    <Route path="/admin" element={<Admin />} />
    <Route path="/brochure" element={<Brochure />} />
    <Route path="*" element={<Navigate to="/" />} />
  </Routes></WebsiteProvider></HashRouter>
);

