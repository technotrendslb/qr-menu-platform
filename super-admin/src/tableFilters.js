const matches = (values, search = '') => values.some(value => String(value ?? '').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
const inRange = (value, from, to) => {
  const date = String(value || '').slice(0, 10);
  return (!from || date >= from) && (!to || (!!date && date <= to));
};
export function filterCustomers(rows, { search = '', status = 'all', today = new Date().toISOString().slice(0, 10) } = {}) {
  return rows.filter(row => {
    if (!matches([row.restaurant, row.name, row.phone, row.email], search)) return false;
    const archived = row.tenant_status === 'archived';
    const days = row.expires_at ? Math.round((Date.parse(row.expires_at.slice(0, 10)) - Date.parse(today)) / 86400000) : null;
    switch (status) {
      case 'active': return row.tenant_status === 'active' && days !== null && days >= 0;
      case 'due': return !archived && days !== null && days >= 0 && days <= 30;
      case 'expired': return !archived && days !== null && days < 0;
      case 'archived': return archived;
      case 'unconnected': return !row.tenant_status;
      default: return true;
    }
  });
}
export function filterPayments(rows, { search = '', method = '', from = '', to = '' } = {}) {
  return rows.filter(row => matches([row.restaurant || 'Deleted customer', row.method, row.note], search) && (!method || row.method === method) && inRange(row.paid_at, from, to));
}
export function filterExpenses(rows, { search = '', category = '', from = '', to = '' } = {}) {
  return rows.filter(row => matches([row.title, row.category], search) && (!category || row.category === category) && inRange(row.spent_at, from, to));
}
