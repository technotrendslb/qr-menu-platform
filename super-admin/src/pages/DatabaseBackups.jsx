import { useState } from 'react';
import { API_BASE, TOKEN_KEY } from '../api';

function filenameFrom(response, fallback) {
  const value = response.headers.get('content-disposition') || '';
  return value.match(/filename="?([^";]+)"?/i)?.[1] || fallback;
}

export default function DatabaseBackups() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const download = async () => {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const response = await fetch(API_BASE + 'backup/master', {
        headers: { Authorization: 'Bearer ' + (localStorage.getItem(TOKEN_KEY) || '') },
        credentials: 'same-origin',
      });
      if (!response.ok) {
        const issue = await response.json().catch(() => ({}));
        throw new Error(issue.error || 'Could not create a database backup.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filenameFrom(response, 'qr-menu-platform-master.sql');
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('The master database backup has been downloaded.');
    } catch (issue) {
      setError(issue.message || 'Could not create a database backup.');
    } finally {
      setBusy(false);
    }
  };

  return <section className="panel database-backup-card" aria-labelledby="master-backup-title">
    <div className="dashboard-heading"><div><span className="section-kicker">DATA EXPORT</span><h2 id="master-backup-title">Database backups</h2></div></div>
    <p className="field-note">Download the platform master database, including customers, payments, settings, and the restaurant database registry.</p>
    <button className="btn" type="button" disabled={busy} onClick={download}>{busy ? 'Preparing backup…' : 'Download master database backup'}</button>
    {error && <p className="msg err" role="alert">{error}</p>}
    {message && <p className="msg" role="status">{message}</p>}
    <p className="field-note">The SQL file contains sensitive platform data. Store it in a restricted backup location.</p>
  </section>;
}
