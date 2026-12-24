import { useState } from 'react';
import { tenantBase, tokenKey } from './api';

function filenameFrom(response, fallback) {
  const value = response.headers.get('content-disposition') || '';
  return value.match(/filename="?([^";]+)"?/i)?.[1] || fallback;
}

export default function DatabaseBackup() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const download = async () => {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const response = await fetch(tenantBase + '/api/backup', {
        headers: { Authorization: 'Bearer ' + (localStorage.getItem(tokenKey) || '') },
      });
      if (!response.ok) {
        const issue = await response.json().catch(() => ({}));
        throw new Error(issue.error || 'Could not create a restaurant database backup.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filenameFrom(response, 'restaurant-database.sql');
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('The restaurant database backup has been downloaded.');
    } catch (issue) {
      setError(issue.message || 'Could not create a restaurant database backup.');
    } finally {
      setBusy(false);
    }
  };

  return <section className="panel flat database-backup-card" aria-labelledby="restaurant-backup-title">
    <span className="section-kicker">DATABASE EXPORT</span>
    <h2 id="restaurant-backup-title">Restaurant database backup</h2>
    <p className="muted">Download a SQL backup of this restaurant’s menu, settings, tables, orders, and order history.</p>
    <button className="btn" type="button" disabled={busy} onClick={download}>{busy ? 'Preparing backup…' : 'Download restaurant database backup'}</button>
    {error && <p className="err" role="alert">{error}</p>}
    {message && <p className="saved-toast" role="status">{message}</p>}
    <p className="muted">Keep the SQL file somewhere private. Menu images and uploaded files are stored separately.</p>
  </section>;
}
