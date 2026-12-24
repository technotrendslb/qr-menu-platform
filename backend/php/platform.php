<?php
// Only the local gateway may choose a tenant. Browser-supplied headers are replaced there.
$key = getenv('PLATFORM_GATEWAY_SECRET');
if (!$key || !hash_equals($key, $_SERVER['HTTP_X_PLATFORM_KEY'] ?? '')) throw new Exception('Forbidden', 403);
$slug = $_SERVER['HTTP_X_RESTAURANT_SLUG'] ?? '';
if (!preg_match('/^[a-z0-9-]{1,110}$/D', $slug)) throw new Exception('Restaurant not found', 404);
$masterName = getenv('MYSQL_DATABASE') ?: 'qr_menu_master';
if (!preg_match('/^[a-zA-Z0-9_]+$/D', $masterName)) throw new Exception('Invalid configuration', 500);
$host = getenv('MYSQL_HOST') ?: '127.0.0.1';
$port = getenv('MYSQL_PORT') ?: '3306';
$master = new PDO("mysql:host=$host;port=$port;dbname=$masterName;charset=utf8mb4", getenv('MYSQL_USER') ?: 'root', getenv('MYSQL_PASSWORD') ?: '', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$stmt = $master->prepare('SELECT c.id,c.expires_at,c.menu_plan,r.* FROM customers c JOIN database_registry r ON r.customer_id=c.id WHERE c.slug=?');
$stmt->execute([$slug]);
$tenant = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$tenant) throw new Exception('Restaurant not found', 404);
if ($tenant['status'] !== 'active' || $tenant['expires_at'] < gmdate('Y-m-d')) throw new Exception('Restaurant subscription is inactive', 403);
if (!preg_match('/^[a-zA-Z0-9_]+$/D', $tenant['db_name'])) throw new Exception('Invalid tenant configuration', 500);
$master = null;
if (getenv('ASSET_STORAGE') === 'r2' && !getenv('TENANT_STORAGE_URL')) throw new Exception('Cloudflare storage bridge is not configured', 503);
return [
  'db' => ['dsn' => "mysql:host=$host;port=$port;dbname={$tenant['db_name']};charset=utf8mb4", 'user' => $tenant['db_user'], 'pass' => $tenant['db_password']],
  'admin_hash' => $tenant['admin_hash'], 'secret' => $tenant['token_secret'],
  'integration_key' => '',
  'menu_plan' => $tenant['menu_plan'],
  'storage_slug' => $slug, 'storage_secret' => $key,
  'storage_url' => getenv('TENANT_STORAGE_URL') ?: '',
  'upload_dir' => rtrim(getenv('TENANT_ASSET_ROOT'), '/\\') . DIRECTORY_SEPARATOR . $slug . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR,
];
