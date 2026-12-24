import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const platformRoot = fileURLToPath(new URL('../', import.meta.url));
export const restaurantFrontend = path.join(platformRoot, 'restaurant-frontend');
export const phpRoot = path.join(platformRoot, 'backend/php');
export const databaseRoot = path.join(platformRoot, 'database');
export const uploadsRoot = path.resolve(platformRoot, process.env.TENANT_ASSET_ROOT || 'restaurants');
