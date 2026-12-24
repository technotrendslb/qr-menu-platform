import { q, run } from './database.js';

const defaults = {
  mobile_phone: '',
  whatsapp_number: process.env.CONTACT_WHATSAPP || '96176765054',
};

const validPhone = value => !value || (value.length <= 40 && /^\+?[0-9().\-\s]+$/.test(value) && /\d/.test(value));

export async function getContactSettings() {
  await run('INSERT IGNORE INTO platform_settings(id,settings) VALUES(1,?)', [JSON.stringify(defaults)]);
  const [row] = await q('SELECT settings FROM platform_settings WHERE id=1');
  const saved = typeof row.settings === 'string' ? JSON.parse(row.settings) : row.settings;
  const [emailRow] = await q('SELECT settings FROM email_service WHERE id=1');
  const emailSettings = emailRow && (typeof emailRow.settings === 'string' ? JSON.parse(emailRow.settings) : emailRow.settings);
  return {
    administration_email: String(emailSettings?.admin_email || ''),
    mobile_phone: String(saved.mobile_phone || ''),
    whatsapp_number: String(saved.whatsapp_number || ''),
  };
}

export async function saveContactSettings(body) {
  const settings = {
    mobile_phone: String(body.mobile_phone || '').trim(),
    whatsapp_number: String(body.whatsapp_number || '').trim(),
  };
  if (!validPhone(settings.mobile_phone) || !validPhone(settings.whatsapp_number)) {
    throw new Error('Enter valid mobile and WhatsApp numbers');
  }
  await getContactSettings();
  await run("UPDATE platform_settings SET settings=JSON_SET(settings,'$.mobile_phone',?,'$.whatsapp_number',?) WHERE id=1", [settings.mobile_phone,settings.whatsapp_number]);
  return { ok: true };
}
