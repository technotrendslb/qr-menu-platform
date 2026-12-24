<?php
require_once __DIR__ . '/AssetStorage.php';
class MenuService {
  function __construct(private Repository $r, private array $c) {}
  private function assets() { return new AssetStorage($this->c); }

  function login($pw) {
    if (isset($this->c['admin_hash'])) {
      [$format, $salt, $hash] = explode(':', $this->c['admin_hash']);
      $valid = $format === 'pbkdf2' && hash_equals($hash, hash_pbkdf2('sha256', (string)$pw, $salt, 210000, 64));
    } else $valid = hash_equals($this->c['admin_password'], (string)$pw);
    if (!$valid) throw new Exception('Wrong password', 401);
    $e = time() + 7 * 86400;
    return $e . '.' . hash_hmac('sha256', $e, $this->c['secret']);
  }
  function auth($h) {
    [$e, $sig] = array_pad(explode('.', preg_replace('/^Bearer /', '', $h), 2), 2, '');
    if (!ctype_digit($e) || $e < time() || !hash_equals(hash_hmac('sha256', $e, $this->c['secret']), $sig))
      throw new Exception('Unauthorized', 401);
  }
  function menu($admin) {
    $items = $this->r->items(!$admin); $cats = $this->r->categories();
    foreach ($cats as &$c) $c['items'] = array_values(array_filter($items, fn($i) => $i['category_id'] == $c['id']));
    $settings=$this->r->settings();
    $settings['menu_plan']=$this->c['menu_plan']??'ordering';
    return ['settings' => $settings, 'categories' => $cats, 'offers' => $this->r->offers(!$admin), 'labels'=>$this->r->labels(), 'tables' => $admin ? $this->r->tables() : []];
  }
  private function icon($icon) {
    if (!is_string($icon) || !in_array($icon,['circle','small','medium','large','cup','bottle','plate','leaf','sprout','flame','chef','star','snow','sun','heart','fish','nut'],true)) throw new Exception('Choose a valid icon',422);
    return $icon;
  }
  function saveLabel($d,$id=null) {
    $name=trim($d['name']??'');
    if ($name==='' || mb_strlen($name)>80) throw new Exception('Label name must contain 1 to 80 characters',422);
    foreach ($this->r->labels() as $label) if (mb_strtolower($name)===mb_strtolower($label['name']) && (string)$label['id']!==(string)$id) throw new Exception('A label with this name already exists',422);
    return ['id'=>$this->r->saveLabel($name,$this->icon($d['icon']??'leaf'),$id)];
  }
  function deleteLabel($id) { $this->r->deleteLabel($id); return ['ok'=>true]; }
  function saveTable($d, $id = null) {
    $name = trim($d['name'] ?? '');
    if ($name === '') throw new Exception('Table name is required', 422);
    return ['id' => $this->r->saveTable($name, $id)];
  }
  function publicTable($id) {
    $table = $this->r->table((int)$id);
    if (!$table) throw new Exception('This table QR is no longer active', 404);
    return ['id' => (int)$table['id'], 'name' => $table['name']];
  }
  function deleteTable($id) { $this->r->deleteTable($id); return ['ok' => true]; }
  private function orderStatusToken($id) { return hash_hmac('sha256', 'customer-order-status:' . (int)$id, $this->c['secret']); }
  private function customerOrderId($d) {
    if (!is_array($d)) throw new Exception('Order receipt not found', 404);
    $id = $d['id'] ?? null; $token = $d['token'] ?? '';
    if ((!is_int($id) && !(is_string($id) && ctype_digit($id))) || (int)$id < 1 || !is_string($token) || !hash_equals($this->orderStatusToken($id), $token))
      throw new Exception('Order receipt not found', 404);
    return (int)$id;
  }
  function publicOrderStatus($d) {
    $id = $this->customerOrderId($d);
    $status = $this->r->orderStatus($id);
    if (!$status) throw new Exception('Order receipt not found', 404);
    return ['id' => $id, 'status' => $status];
  }
  function appendCustomerOrderNote($d) {
    $id = $this->customerOrderId($d);
    $note = $d['note'] ?? null;
    if (!is_string($note) || ($note = trim($note)) === '' || mb_strlen($note) > 1000)
      throw new Exception('Enter a note of up to 1000 characters', 422);
    if (!$this->r->appendOrderNote($id, $note)) throw new Exception('Order receipt not found', 404);
    return ['ok' => true];
  }
  function createOrder($d) {
    if (($this->c['menu_plan']??'ordering')!=='ordering') throw new Exception('Online ordering is not included in this menu plan',403);
    $name = trim($d['customer_name'] ?? ''); $phone = trim($d['customer_phone'] ?? '');
    $email = trim($d['customer_email'] ?? '');
    if ($email !== '' && (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL))) throw new Exception('Enter a valid receipt email address', 422);
    $settings = $this->r->settings();
    $requireTableQr = ($settings['require_table_qr'] ?? '1') !== '0';
    $type = $d['order_type'] ?? '';
    $guest = $type === 'pickup' && ($d['guest'] ?? false) === true;
    if (!in_array($type, ['table', 'pickup', 'delivery'], true)) throw new Exception('Invalid order type', 422);
    if ($type === 'table') { $name = $name ?: 'Guest'; }
    elseif ($guest) { $name = 'Guest'; $phone = ''; }
    elseif ($name === '' || $phone === '') throw new Exception('Your name and contact number are required', 422);
    $tableId = $type === 'table' && !empty($d['table_id']) ? (int)$d['table_id'] : null;
    if ($tableId && !$this->r->table($tableId)) throw new Exception('This table QR is no longer active', 422);
    if ($type === 'table' && !$tableId && $requireTableQr) throw new Exception('Scan your table QR code before ordering', 422);
    $address = $type === 'delivery' ? trim($d['address'] ?? '') : null;
    if ($type === 'delivery' && (!$address || mb_strlen($address) > 255)) throw new Exception('Delivery address is required (maximum 255 characters)', 422);
    $requested = $d['items'] ?? [];
    if (!is_array($requested) || !$requested) throw new Exception('Your cart is empty', 422);
    $all = [];
    foreach ($this->r->items(true) as $item) $all[(int)$item['id']] = $item;
    $items = []; $total = 0;
    foreach ($requested as $line) {
      $id = (int)($line['id'] ?? 0); $qty = (int)($line['quantity'] ?? 0);
      if (!isset($all[$id]) || $qty < 1 || $qty > 99) throw new Exception('One of the selected items is unavailable', 422);
      $item = $all[$id]; $sizeName = null; $price = (float)$item['price'];
      $sizes = $item['sizes'] ?? [];
      if ($sizes) {
        $sizeId = $line['size_id'] ?? null;
        if ((!is_int($sizeId) && !(is_string($sizeId) && ctype_digit($sizeId))) || (int)$sizeId < 1) throw new Exception('Choose a size for ' . $item['name'], 422);
        $selected = null;
        foreach ($sizes as $size) if ((int)$size['id'] === (int)$sizeId) { $selected = $size; break; }
        if (!$selected) throw new Exception('The selected size is no longer available for this product', 422);
        $sizeName = $selected['name']; $price = (float)$selected['price'];
      } elseif (!empty($line['size_id'])) throw new Exception('This product no longer has the selected size', 422);
      $lineTotal = round($price * $qty, 2); $total += $lineTotal;
      $items[] = ['id' => $id, 'name' => $item['name'], 'size_name' => $sizeName, 'quantity' => $qty, 'price' => $price, 'line_total' => $lineTotal];
    }
    $order = ['customer_email' => $email, 'table_id' => $tableId, 'customer_name' => $name, 'customer_phone' => $phone, 'order_type' => $type, 'address' => $address, 'note' => trim($d['note'] ?? '') ?: null, 'total' => round($total, 2)];
    $saved = $type === 'table' && $tableId
      ? $this->r->saveTableOrder($order, $items)
      : ['id' => $this->r->createOrder($order, $items), 'total' => round($total, 2), 'merged' => false];
    return ['id' => $saved['id'], 'status' => 'new', 'total' => $saved['total'], 'merged' => $saved['merged'], 'status_token' => $this->orderStatusToken($saved['id'])];
  }
  function integrationAuth($header) {
    $key = $this->c['integration_key'] ?? '';
    if (strlen($key) < 32 || !hash_equals($key, preg_replace('/^Bearer /', '', $header))) throw new Exception('Invalid or disabled integration key', 401);
  }
  function integrationItems() { return ['items' => $this->r->integrationItems(), 'categories' => $this->r->categories()]; }
  function integrationSchema() {
    $categories = $this->r->categories();
    $categoryIds = array_map('intval', array_column($categories, 'id'));
    return [
      'version' => 1,
      'endpoint' => '/api/integration/items',
      'method' => 'POST',
      'authentication' => ['type' => 'bearer', 'header' => 'Authorization: Bearer YOUR_INTEGRATION_KEY'],
      'identity_fields' => ['source', 'external_id'],
      'request_schema' => [
        'type' => 'object', 'required' => ['source', 'items'],
        'properties' => [
          'source' => ['type' => 'string', 'pattern' => '^[a-zA-Z0-9_-]{1,64}$', 'description' => 'Stable source system identifier'],
          'items' => ['type' => 'array', 'minItems' => 1, 'maxItems' => 200, 'items' => [
            'type' => 'object', 'required' => ['external_id', 'category_id', 'name', 'price'],
            'properties' => [
              'external_id' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 120, 'description' => 'Stable product ID in the source system; case-sensitive'],
              'category_id' => ['type' => 'integer', 'enum' => $categoryIds, 'description' => 'An existing category ID from this website'],
              'name' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 150],
              'description' => ['type' => 'string', 'default' => ''],
              'price' => ['type' => 'number', 'minimum' => 0, 'maximum' => 99999999.99],
              'unit' => ['type' => 'string', 'maxLength' => 30, 'default' => 'piece'],
              'is_available' => ['type' => 'integer', 'enum' => [0, 1], 'default' => 1],
            ],
          ]],
        ],
      ],
      'categories' => $categories,
      'example' => ['source' => 'my-pos', 'items' => [['external_id' => 'SKU-1001', 'category_id' => $categoryIds[0] ?? null, 'name' => 'Classic Burger', 'description' => 'Beef, lettuce and tomato', 'price' => 12.5, 'unit' => 'piece', 'is_available' => 1]]],
      'notes' => [
        'This describes the supported item API contract. Map source database columns to these fields.',
        'Create a category before syncing if categories is empty; the example then needs a valid category_id.',
        'Send a complete row on each update. Omitted description and unit use their defaults.',
        'Existing photos are preserved. Omitted products are retained. Send is_available=0 to hide a product.',
        'Repeated source/external_id pairs update the same item. Inspect failed and results in the response.',
      ],
    ];
  }
  function syncItems($d) {
    $source = $d['source'] ?? '';
    if (!is_string($source) || !preg_match('/^[a-zA-Z0-9_-]{1,64}$/', $source)) throw new Exception('Source must be 1-64 letters, numbers, underscores or hyphens', 422);
    $rows = $d['items'] ?? null;
    if (!is_array($rows) || !array_is_list($rows) || !count($rows) || count($rows) > 200) throw new Exception('Send an items array with 1-200 rows', 422);
    $categories = array_column($this->r->categories(), 'id');
    $results = []; $seen = [];
    foreach ($rows as $index => $row) {
      $external = is_array($row) ? ($row['external_id'] ?? '') : '';
      try {
        if (!is_array($row) || !is_scalar($external) || trim((string)$external) === '' || mb_strlen((string)$external) > 120) throw new Exception('An external_id of 1-120 characters is required', 422);
        $external = trim((string)$external);
        if (isset($seen[$external])) throw new Exception('Duplicate external_id in this batch', 422);
        $seen[$external] = true;
        if (!is_string($row['name'] ?? null) || trim($row['name']) === '' || mb_strlen($row['name']) > 150) throw new Exception('Name must be 1-150 characters', 422);
        if (!in_array((string)($row['category_id'] ?? ''), array_map('strval', $categories), true)) throw new Exception('Map category_id to an existing menu category', 422);
        if (!is_numeric($row['price'] ?? null) || !is_finite((float)$row['price']) || $row['price'] < 0 || $row['price'] > 99999999.99) throw new Exception('Invalid price', 422);
        if (isset($row['unit']) && (!is_string($row['unit']) || mb_strlen($row['unit']) > 30)) throw new Exception('Unit must be at most 30 characters', 422);
        if (isset($row['description']) && !is_string($row['description'])) throw new Exception('Description must be text', 422);
        if (isset($row['is_available']) && !in_array($row['is_available'], [0,1,'0','1',true,false], true)) throw new Exception('Availability must be 0 or 1', 422);
        $row['is_available'] = $row['is_available'] ?? 1;
        $result = $this->r->syncExternal($source, $external, fn($id) => $this->saveItem($row, null, $id));
        $results[] = ['row' => $index + 1, 'external_id' => $external, 'ok' => true] + $result;
      } catch (Throwable $e) {
        $results[] = ['row' => $index + 1, 'external_id' => is_scalar($external) ? $external : '', 'ok' => false, 'error' => $e instanceof PDOException ? 'Database error; verify migration and category mapping' : $e->getMessage()];
      }
    }
    return ['created' => count(array_filter($results, fn($r) => ($r['action'] ?? '') === 'created')), 'updated' => count(array_filter($results, fn($r) => ($r['action'] ?? '') === 'updated')), 'failed' => count(array_filter($results, fn($r) => !$r['ok'])), 'results' => $results];
  }
  function updateOrder($id, $d) {
    $status = $d['status'] ?? '';
    if (!in_array($status, ['new','accepted','preparing','ready','served','delivered','cancelled'], true)) throw new Exception('Invalid order status', 422);
    if (!$this->r->updateOrderStatus((int)$id, $status)) throw new Exception('Order not found', 404);
    return ['ok' => true];
  }
  function orders() { return $this->r->orders(); }
  function orderAudits() { return $this->r->orderAudits(); }
  function saveOffer($d, $file, $id = null) {
    $title = trim($d['title'] ?? '');
    if ($title === '') throw new Exception('Offer title is required', 422);
    $img = $id ? ($this->r->offer($id)['image'] ?? null) : null;
    $previousImage = $img;
    if ($file && $file['error'] !== UPLOAD_ERR_NO_FILE) {
      if ($file['error'] !== UPLOAD_ERR_OK) throw new Exception('Photo upload failed', 422);
      $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
      $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$mime] ?? null;
      if (!$ext || $file['size'] > 3 * 1024 * 1024) throw new Exception('Photo must be JPG, PNG or WEBP under 3 MB', 422);
      $n = bin2hex(random_bytes(8)) . ".$ext";
      $img = $this->assets()->save($file, $n, 'offers', $mime);
    }
    $starts = trim($d['starts_at'] ?? '') ?: null;
    $ends = trim($d['ends_at'] ?? '') ?: null;
    $sort = (int)($d['sort_order'] ?? 0);
    $active = empty($d['is_active']) || $d['is_active'] === '0' ? 0 : 1;
    try { $savedId = $this->r->saveOffer([
      'title' => $title, 'description' => trim($d['description'] ?? ''), 'image' => $img,
      'starts_at' => $starts ? str_replace('T', ' ', $starts) . (strlen($starts) === 16 ? ':00' : '') : null,
      'ends_at' => $ends ? str_replace('T', ' ', $ends) . (strlen($ends) === 16 ? ':00' : '') : null,
      'is_active' => $active, 'sort_order' => $sort,
    ], $id); }
    catch (Throwable $error) { if ($img !== $previousImage) $this->assets()->cleanup($img); throw $error; }
    if ($previousImage && $img !== $previousImage) $this->assets()->cleanup($previousImage);
    return ['id' => $savedId];
  }
  function deleteOffer($id) {
    if ($offer = $this->r->offer($id)) { if ($offer['image']) $this->assets()->remove($offer['image']); $this->r->deleteOffer($id); }
    return ['ok' => true];
  }
  function saveCategory($d, $id = null) {
    $name = trim($d['name'] ?? '');
    if ($name === '') throw new Exception('Category name is required', 422);
    return ['id' => $this->r->saveCategory($name, (int)($d['sort_order'] ?? 0), $id)];
  }
  function deleteCategory($id) {
    foreach ($this->r->categoryImages($id) as $img) $this->assets()->remove($img);
    $this->r->deleteCategory($id); return ['ok' => true];
  }
  function saveItem($d, $file, $id = null) {
    $labels=null;
    if (array_key_exists('label_ids',$d)) {
      $labels=is_string($d['label_ids'])?json_decode($d['label_ids'],true):$d['label_ids'];
      if (!is_array($labels) || !array_is_list($labels) || count($labels)>30) throw new Exception('Choose up to 30 item labels',422);
      $available=array_map('intval',array_column($this->r->labels(),'id'));
      foreach ($labels as $label) if ((!is_int($label)&&!(is_string($label)&&ctype_digit($label))) || !in_array((int)$label,$available,true)) throw new Exception('Choose an existing item label',422);
      $labels=array_values(array_unique(array_map('intval',$labels)));
    }
    if (isset($d['unit']) && (!is_string($d['unit']) || mb_strlen($d['unit'])>30)) throw new Exception('Unit must be at most 30 characters',422);
    $sizes = null;
    if (array_key_exists('sizes',$d)) {
      $sizes = is_string($d['sizes']) ? json_decode($d['sizes'],true) : $d['sizes'];
      if (!is_array($sizes) || !array_is_list($sizes) || count($sizes)>30) throw new Exception('Add up to 30 size rows',422);
      $names = [];
      foreach ($sizes as &$size) {
        if (!is_array($size) || !is_string($size['name'] ?? null) || trim($size['name'])==='' || mb_strlen(trim($size['name']))>80 || !is_numeric($size['price'] ?? null) || !is_finite((float)$size['price']) || $size['price']<0 || $size['price']>99999999.99) throw new Exception('Each size needs a name and a valid price',422);
        $size['name'] = trim($size['name']); $key = mb_strtolower($size['name']);
        $size['icon']=$this->icon($size['icon']??'circle');
        if (in_array($key,$names,true)) throw new Exception('Size names must be unique for this product',422);
        $names[] = $key;
        if (isset($size['id']) && (!is_numeric($size['id']) || (int)$size['id']!=$size['id'] || $size['id']<1)) throw new Exception('Invalid size ID',422);
      }
      unset($size);
      if ($sizes) $d['price'] = min(array_column($sizes,'price'));
    }
    $name = trim($d['name'] ?? '');
    if ($name === '' || !is_numeric($d['price'] ?? null) || $d['price'] < 0 || empty($d['category_id']))
      throw new Exception('Name, category and a valid price are required', 422);
    $img = $id ? ($this->r->item($id)['image'] ?? null) : null;
    $previousImage = $img;
    if ($file && !in_array($file['error'], [UPLOAD_ERR_OK, UPLOAD_ERR_NO_FILE], true)) throw new Exception('Photo upload failed', 422);
    if ($file && $file['error'] === UPLOAD_ERR_OK) {
      $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
      $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$mime] ?? null;
      if (!$ext || $file['size'] > 3 * 1024 * 1024) throw new Exception('Photo must be JPG, PNG or WEBP under 3 MB', 422);
      $n = bin2hex(random_bytes(8)) . ".$ext";
      $img = $this->assets()->save($file, $n, 'menu', $mime);
    }
    try { $nid = $this->r->saveItem([
      'category_id' => (int)$d['category_id'], 'name' => $name, 'description' => trim($d['description'] ?? ''),
      'price' => $d['price'], 'unit' => trim($d['unit'] ?? '') ?: 'piece', 'image' => $img,
      'is_available' => empty($d['is_available']) || $d['is_available'] === '0' ? 0 : 1,
    ], $id, $sizes, $labels); }
    catch (Throwable $error) { if ($img !== $previousImage) $this->assets()->cleanup($img); throw $error; }
    if ($previousImage && $img !== $previousImage) $this->assets()->cleanup($previousImage);
    return $this->r->item($nid);
  }
  function importItems($rows, $files = []) {
    if (is_string($rows)) $rows = json_decode($rows, true);
    if (!is_array($rows) || !$rows) throw new Exception('Import must include an items array', 422);
    if (count($rows) > 200) throw new Exception('Import up to 200 items per request', 422);
    $results = [];
    foreach (array_values($rows) as $i => $row) {
      try {
        if (!is_array($row)) throw new Exception('Item row must be an object');
        $file = $files['photo_' . $i] ?? null;
        $item = $this->saveItem($row, $file);
        $results[] = ['row' => (int)($row['_row'] ?? $i + 1), 'ok' => true, 'id' => (int)$item['id'], 'name' => $item['name']];
      } catch (Throwable $e) {
        $results[] = ['row' => (int)($row['_row'] ?? $i + 1), 'ok' => false, 'error' => $e->getMessage()];
      }
    }
    return ['imported' => count(array_filter($results, fn($r) => $r['ok'])), 'failed' => count(array_filter($results, fn($r) => !$r['ok'])), 'results' => $results];
  }
  function deleteItem($id) {
    if ($it = $this->r->item($id)) { if ($it['image']) $this->assets()->remove($it['image']); $this->r->deleteItem($id); }
    return ['ok' => true];
  }
  function saveSettingsAsset($kind, $file = null, $remove = false) {
    if (!in_array($kind, ['logo', 'menu', 'cover'], true)) throw new Exception('Unknown customer asset', 404);
    $key = $kind === 'menu' ? 'menu_file' : $kind;
    $old = $this->r->settings()[$key] ?? '';
    $name = '';
    if (!$remove) {
      if (!$file || $file['error'] !== UPLOAD_ERR_OK) throw new Exception('Choose a file under 2 MB', 422);
      if ($file['size'] > 2 * 1024 * 1024 || !is_uploaded_file($file['tmp_name'])) throw new Exception('Choose a file under 2 MB', 422);
      $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
      if ($kind !== 'menu') {
        $extension = ['image/png'=>'png', 'image/jpeg'=>'jpg', 'image/webp'=>'webp'][$mime] ?? null;
        $dimensions = @getimagesize($file['tmp_name']);
        if (!$extension || !$dimensions || $dimensions[0] > 4096 || $dimensions[1] > 4096) throw new Exception('Photo must be PNG, JPG or WEBP, at most 4096 pixels per side', 422);
      } else {
        if ($mime !== 'application/pdf' || file_get_contents($file['tmp_name'], false, null, 0, 5) !== '%PDF-') throw new Exception('Menu must be a PDF file', 422);
        $extension = 'pdf';
      }
      $name = 'brand_' . $kind . '_' . bin2hex(random_bytes(12)) . '.' . $extension;
      $name = $this->assets()->save($file, $name, $kind === 'menu' ? 'menu' : 'branding', $mime);
    }
    try { $this->r->setSetting($key, $name); }
    catch (Throwable $error) { if ($name) $this->assets()->cleanup($name); throw $error; }
    if ($old) $this->assets()->cleanup($old);
    return $this->r->settings();
  }
  function saveSettings($d) {
    $colorKeys = ['primary','hero','hero_text','background','surface','text','heading','muted','border','accent','cart','button_text'];
    if (isset($d['theme_preset']) && !in_array($d['theme_preset'], ['garden','terracotta','ocean','midnight'], true)) throw new Exception('Invalid theme preset', 422);
    foreach ($colorKeys as $key) if (isset($d['color_'.$key]) && $d['color_'.$key] !== '' && (!is_string($d['color_'.$key]) || !preg_match('/^#[0-9a-fA-F]{6}$/', $d['color_'.$key]))) throw new Exception('Invalid component color', 422);
    if (isset($d['theme_color']) && !preg_match('/^#[0-9a-fA-F]{6}$/', $d['theme_color'])) throw new Exception('Invalid theme color', 422);
    foreach (['name', 'whatsapp', 'currency', 'theme_color', 'name_ar', 'hero_en', 'hero_ar', 'intro_en', 'intro_ar', 'about_en', 'about_ar', 'services_en', 'services_ar', 'address_en', 'address_ar', 'hours_en', 'hours_ar', 'contact_phone', 'contact_email'] as $k) if (isset($d[$k]) && (!is_string($d[$k]) || mb_strlen($d[$k]) > 255)) throw new Exception('Website fields must be at most 255 characters', 422);
    if (isset($d['theme_preset'])) $this->r->setSetting('theme_preset', $d['theme_preset']);
    foreach ($colorKeys as $key) if (isset($d['color_'.$key])) $this->r->setSetting('color_'.$key, $d['color_'.$key]);
    foreach (['name', 'whatsapp', 'currency', 'theme_color', 'name_ar', 'hero_en', 'hero_ar', 'intro_en', 'intro_ar', 'about_en', 'about_ar', 'services_en', 'services_ar', 'address_en', 'address_ar', 'hours_en', 'hours_ar', 'contact_phone', 'contact_email'] as $k) if (isset($d[$k])) $this->r->setSetting($k, trim($d[$k]));
    if (isset($d['require_table_qr'])) $this->r->setSetting('require_table_qr', in_array($d['require_table_qr'], ['0', 0, false], true) ? '0' : '1');
    foreach ($d as $key => $value) {
      if (preg_match('/^(cat|item|offer)_[0-9]+_(name|title|description)_ar$/', $key)) {
        if (!is_string($value) || mb_strlen($value) > 255) throw new Exception('Translation must be at most 255 characters', 422);
        $this->r->setSetting($key, trim($value));
      }
    }
    return $this->r->settings();
  }
}
