<?php
require __DIR__ . '/../src/Data/Repository.php';
require __DIR__ . '/../src/Business/MenuService.php';
require __DIR__ . '/../src/Business/AIWaiter.php';
$requestPath = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/';
try {
  $cfg = require __DIR__ . '/../platform.php';
} catch (Throwable $e) {
  $code = (int)$e->getCode();
  http_response_code($code >= 400 && $code < 500 ? $code : 500);
  header('Content-Type: application/json');
  echo json_encode(['error' => $e instanceof PDOException ? 'Database error' : $e->getMessage()]);
  exit;
}
if (str_starts_with($requestPath, '/uploads/')) {
  $uploadRoot = realpath($cfg['upload_dir'] ?? __DIR__ . '/uploads');
  $uploadPath = $uploadRoot ? realpath($uploadRoot . '/' . substr($requestPath, strlen('/uploads/'))) : false;
  if ($uploadRoot && $uploadPath && str_starts_with($uploadPath, $uploadRoot . DIRECTORY_SEPARATOR) && is_file($uploadPath)) {
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($uploadPath);
    $menuPdf = $mime === 'application/pdf' && preg_match('/^brand_menu_[a-f0-9]{24}\.pdf$/', basename($uploadPath));
    if (in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true) || $menuPdf) {
      if ($menuPdf) header('Content-Disposition: inline; filename="menu.pdf"');
      header('Content-Type: ' . $mime);
      header('X-Content-Type-Options: nosniff');
      header('Cache-Control: public, max-age=86400');
      readfile($uploadPath);
      exit;
    }
  }
  http_response_code(404);
  exit;
}
header('Content-Type: application/json; charset=utf-8');
function out($d) { echo json_encode($d); exit; }
try {
  $db = new PDO($cfg['db']['dsn'], $cfg['db']['user'], $cfg['db']['pass'],
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
  $s = new MenuService(new Repository($db), $cfg);
  $m = $_SERVER['REQUEST_METHOD'];
  $p = array_values(array_filter(explode('/', preg_replace('#^/api#', '', parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH)))));
  [$a, $id] = [$p[0] ?? '', $p[1] ?? null];
  $body = json_decode(file_get_contents('php://input'), true) ?: $_POST;
  $aiWaiter = new AIWaiter($db, new Repository($db), $cfg);

  if ($a === 'menu' && $m === 'GET') out($s->menu(false));                 // public
  if ($a === 'tables' && $m === 'GET' && $id) out($s->publicTable($id));
  if ($a === 'login' && $m === 'POST') out(['token' => $s->login($body['password'] ?? '')]);
  if ($a === 'orders' && $m === 'POST' && !$id) out($s->createOrder($body));
  if ($a === 'order-status' && $m === 'POST') out($s->publicOrderStatus($body));
  if ($a === 'order-note' && $m === 'POST') out($s->appendCustomerOrderNote($body));
  if ($a === 'ai' && $id === 'chat' && $m === 'POST') out($aiWaiter->handle($body));

  if ($a === 'integration') {
    $s->integrationAuth($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if ($id === 'schema' && $m === 'GET') out($s->integrationSchema());
    if ($id === 'items' && $m === 'POST') out($s->syncItems($body));
    if ($id === 'items' && $m === 'GET') out($s->integrationItems());
    throw new Exception('Not found', 404);
  }
  $s->auth($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');   // admin only below
  if ($a === 'labels' && $m === 'POST') out($s->saveLabel($body,$id));
  if ($a === 'labels' && $m === 'DELETE') out($s->deleteLabel($id));
  if ($a === 'ai' && $id === 'settings' && $m === 'GET') out($aiWaiter->adminSettings());
  if ($a === 'ai' && $id === 'settings' && $m === 'POST') out($aiWaiter->saveSettings($body));
  if ($a === 'items' && $id === 'schema' && $m === 'GET') out($s->integrationSchema());
  if ($a === 'items' && $id === 'sync' && $m === 'POST') out($s->syncItems($body));
  if ($a === 'admin' && $m === 'GET') out($s->menu(true));
  if ($a === 'orders' && $m === 'GET') out(['orders' => $s->orders()]);
  if ($a === 'audits' && $m === 'GET') out(['audits' => $s->orderAudits()]);
  if ($a === 'orders' && $m === 'POST' && $id) out($s->updateOrder($id, $body));
  if ($a === 'tables' && $m === 'POST') out($s->saveTable($body, $id));
  if ($a === 'tables' && $m === 'DELETE') out($s->deleteTable($id));
  if ($a === 'categories' && $m === 'POST') out($s->saveCategory($body, $id));
  if ($a === 'categories' && $m === 'DELETE') out($s->deleteCategory($id));
  if ($a === 'items' && $id === 'import' && $m === 'POST') out($s->importItems($body['items'] ?? [], $_FILES));
  if ($a === 'items' && $m === 'POST') out($s->saveItem($_POST, $_FILES['image'] ?? null, $id));
  if ($a === 'items' && $m === 'DELETE') out($s->deleteItem($id));
  if ($a === 'offers' && $m === 'POST') out($s->saveOffer($_POST, $_FILES['image'] ?? null, $id));
  if ($a === 'offers' && $m === 'DELETE') out($s->deleteOffer($id));
  if ($a === 'settings' && in_array($id, ['logo','menu','cover'], true) && in_array($m, ['POST','DELETE'], true)) out($s->saveSettingsAsset($id, $_FILES['file'] ?? null, $m === 'DELETE'));
  if ($a === 'settings' && !$id && $m === 'POST') out($s->saveSettings($body));
  throw new Exception('Not found', 404);
} catch (Throwable $e) {
  $c = (int)$e->getCode();
  http_response_code($c >= 400 && $c < 600 ? $c : 500);
  echo json_encode(['error' => $e instanceof PDOException ? 'Database error' : $e->getMessage()]);
}
