<?php
class Repository {
  function __construct(private PDO $db) {}
  private function q($sql, $p = []) { $s = $this->db->prepare($sql); $s->execute($p); return $s; }

  function categories() { return $this->q('SELECT * FROM categories ORDER BY sort_order, id')->fetchAll(); }
  function saveCategory($name, $sort, $id = null) {
    if ($id) { $this->q('UPDATE categories SET name=?, sort_order=? WHERE id=?', [$name, $sort, $id]); return $id; }
    $this->q('INSERT INTO categories(name, sort_order) VALUES (?,?)', [$name, $sort]);
    return $this->db->lastInsertId();
  }
  function deleteCategory($id) { $this->q('DELETE FROM categories WHERE id=?', [$id]); }
  function categoryImages($id) { return $this->q('SELECT image FROM items WHERE category_id=? AND image IS NOT NULL', [$id])->fetchAll(PDO::FETCH_COLUMN); }

  function items($onlyAvailable) {
    $rows = $this->q('SELECT * FROM items' . ($onlyAvailable ? ' WHERE is_available=1' : '') . ' ORDER BY id')->fetchAll();
    $sizes = [];
    foreach ($this->q('SELECT * FROM item_sizes ORDER BY sort_order,id')->fetchAll() as $size) { $size['id'] = (int)$size['id']; $size['price'] = (float)$size['price']; $sizes[$size['item_id']][] = $size; }
    foreach ($rows as &$r) { $r['price'] = (float)$r['price']; $r['is_available'] = (int)$r['is_available']; $r['sizes'] = $sizes[$r['id']] ?? []; if ($r['sizes']) $r['price'] = min(array_column($r['sizes'], 'price')); }
    $labels = [];
    foreach ($this->q('SELECT x.item_id,l.* FROM item_label_links x JOIN item_labels l ON l.id=x.label_id ORDER BY l.name')->fetchAll() as $label) { $itemId=$label['item_id']; unset($label['item_id']); $labels[$itemId][]=$label; }
    foreach ($rows as &$row) $row['labels']=$labels[$row['id']]??[];
    return $rows;
  }
  function item($id) {
    $item = $this->q('SELECT * FROM items WHERE id=?', [$id])->fetch();
    if (!$item) return null;
    $item['price'] = (float)$item['price'];
    $item['sizes'] = $this->q('SELECT * FROM item_sizes WHERE item_id=? ORDER BY sort_order,id', [$id])->fetchAll();
    foreach ($item['sizes'] as &$size) { $size['id'] = (int)$size['id']; $size['price'] = (float)$size['price']; }
    if ($item['sizes']) $item['price'] = min(array_column($item['sizes'], 'price'));
    $item['labels']=$this->q('SELECT l.* FROM item_labels l JOIN item_label_links x ON x.label_id=l.id WHERE x.item_id=? ORDER BY l.name',[$id])->fetchAll();
    return $item;
  }
  function labels() { return $this->q('SELECT * FROM item_labels ORDER BY name')->fetchAll(); }
  function saveLabel($name,$icon,$id=null) {
    if ($id) { if (!$this->q('SELECT id FROM item_labels WHERE id=?',[$id])->fetch()) throw new Exception('Label not found',404); $this->q('UPDATE item_labels SET name=?,icon=? WHERE id=?',[$name,$icon,$id]); return $id; }
    $this->q('INSERT INTO item_labels(name,icon) VALUES(?,?)',[$name,$icon]); return $this->db->lastInsertId();
  }
  function deleteLabel($id) { $this->q('DELETE FROM item_labels WHERE id=?',[$id]); }
  function saveItem($d, $id = null, $sizes = null, $labels = null) {
    $owned = !$this->db->inTransaction(); if ($owned) $this->db->beginTransaction();
    try {
      if ($id) {
        if (!$this->q('SELECT id FROM items WHERE id=? FOR UPDATE', [$id])->fetch()) throw new Exception('Item not found', 404);
      }
      $nid = $this->writeItem($d, $id);
      if ($sizes !== null) {
        $existing = array_map('intval', $this->q('SELECT id FROM item_sizes WHERE item_id=? FOR UPDATE', [$nid])->fetchAll(PDO::FETCH_COLUMN));
        $kept = [];
        foreach ($sizes as $index => $size) {
          if (!empty($size['id'])) {
            if (!in_array((int)$size['id'], $existing, true) || in_array((int)$size['id'], $kept, true)) throw new Exception('One of the sizes does not belong to this product', 422);
            $this->q('UPDATE item_sizes SET name=?,price=?,sort_order=?,icon=? WHERE id=? AND item_id=?', [$size['name'],$size['price'],$index,$size['icon']??'circle',$size['id'],$nid]); $kept[] = (int)$size['id'];
          } else {
            $this->q('INSERT INTO item_sizes(item_id,name,price,sort_order,icon) VALUES(?,?,?,?,?)', [$nid,$size['name'],$size['price'],$index,$size['icon']??'circle']); $kept[] = (int)$this->db->lastInsertId();
          }
        }
        foreach (array_diff($existing,$kept) as $removed) $this->q('DELETE FROM item_sizes WHERE id=? AND item_id=?', [$removed,$nid]);
      }
      if ($labels !== null) {
        $this->q('DELETE FROM item_label_links WHERE item_id=?',[$nid]);
        foreach ($labels as $label) $this->q('INSERT INTO item_label_links(item_id,label_id) VALUES(?,?)',[$nid,$label]);
      }
      if ($owned) $this->db->commit(); return $nid;
    } catch (Throwable $e) { if ($owned && $this->db->inTransaction()) $this->db->rollBack(); throw $e; }
  }
  private function writeItem($d, $id = null) {
    $p = [$d['category_id'], $d['name'], $d['description'], $d['price'], $d['unit'], $d['image'], $d['is_available']];
    if ($id) { $this->q('UPDATE items SET category_id=?, name=?, description=?, price=?, unit=?, image=?, is_available=? WHERE id=?', [...$p, $id]); return $id; }
    $this->q('INSERT INTO items(category_id,name,description,price,unit,image,is_available) VALUES (?,?,?,?,?,?,?)', $p);
    return $this->db->lastInsertId();
  }
  function deleteItem($id) { $this->q('DELETE FROM items WHERE id=?', [$id]); }

  function offers($activeOnly = false) {
    $where = $activeOnly ? ' WHERE is_active=1 AND (starts_at IS NULL OR starts_at<=NOW()) AND (ends_at IS NULL OR ends_at>=NOW())' : '';
    $rows = $this->q('SELECT * FROM offers' . $where . ' ORDER BY sort_order, id')->fetchAll();
    foreach ($rows as &$r) $r['is_active'] = (int)$r['is_active'];
    return $rows;
  }
  function offer($id) { return $this->q('SELECT * FROM offers WHERE id=?', [$id])->fetch() ?: null; }
  function saveOffer($d, $id = null) {
    $p = [$d['title'], $d['description'], $d['image'], $d['starts_at'], $d['ends_at'], $d['is_active'], $d['sort_order']];
    if ($id) { $this->q('UPDATE offers SET title=?, description=?, image=?, starts_at=?, ends_at=?, is_active=?, sort_order=? WHERE id=?', [...$p, $id]); return $id; }
    $this->q('INSERT INTO offers(title,description,image,starts_at,ends_at,is_active,sort_order) VALUES (?,?,?,?,?,?,?)', $p);
    return $this->db->lastInsertId();
  }
  function deleteOffer($id) { $this->q('DELETE FROM offers WHERE id=?', [$id]); }

  function tables() { $rows = $this->q('SELECT * FROM dining_tables ORDER BY id')->fetchAll(); foreach ($rows as &$r) $r['is_active'] = (int)$r['is_active']; return $rows; }
  function table($id) { return $this->q('SELECT * FROM dining_tables WHERE id=? AND is_active=1', [$id])->fetch() ?: null; }
  function saveTable($name, $id = null) {
    if ($id) { $this->q('UPDATE dining_tables SET name=? WHERE id=?', [$name, $id]); return $id; }
    $this->q('INSERT INTO dining_tables(name) VALUES (?)', [$name]); return $this->db->lastInsertId();
  }
  function deleteTable($id) { $this->q('UPDATE dining_tables SET is_active=0 WHERE id=?', [$id]); }
  private function addOrderAudit($orderId, $action, $d, $items) {
    $snapshot = json_encode([
      'items' => array_map(fn($i) => [
        'name' => $i['name'] . (!empty($i['size_name']) ? ' (' . $i['size_name'] . ')' : ''),
        'quantity' => (int)$i['quantity'],
        'unit_price' => (float)$i['price'],
        'line_total' => (float)$i['line_total'],
      ], $items),
      'address' => $d['address'] ?? null,
      'note' => $d['note'] ?? null,
    ], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    $this->q('INSERT INTO order_audits(order_id,action,customer_name,customer_phone,order_type,table_id,status,total,snapshot) VALUES (?,?,?,?,?,?,?,?,?)',
      [$orderId,$action,$d['customer_name'],$d['customer_phone'],$d['order_type'],$d['table_id'],$d['status'] ?? 'new',$d['total'],$snapshot]);
  }
  private function insertOrder($d, $items) {
    if (isset($d['ai_session_id'])) {
      $this->q('INSERT INTO orders(table_id,customer_name,customer_phone,order_type,address,note,total,ai_session_id) VALUES (?,?,?,?,?,?,?,?)', [$d['table_id'], $d['customer_name'], $d['customer_phone'], $d['order_type'], $d['address'], $d['note'], $d['total'], $d['ai_session_id']]);
    } else {
      $this->q('INSERT INTO orders(table_id,customer_name,customer_phone,order_type,address,note,total) VALUES (?,?,?,?,?,?,?)', [$d['table_id'], $d['customer_name'], $d['customer_phone'], $d['order_type'], $d['address'], $d['note'], $d['total']]);
    }
    $id = (int)$this->db->lastInsertId();
    foreach ($items as $i) $this->q('INSERT INTO order_items(order_id,item_id,item_name,quantity,unit_price,line_total,size_name) VALUES (?,?,?,?,?,?,?)', [$id, $i['id'], $i['name'], $i['quantity'], $i['price'], $i['line_total'], $i['size_name'] ?? null]);
    $this->addOrderAudit($id,'created',$d,$items);
    return $id;
  }
  function createAiOrder($d, $items, $sessionId) {
    $this->db->beginTransaction();
    try {
      $cart = $this->q("SELECT status FROM ai_carts WHERE session_id=? FOR UPDATE", [$sessionId])->fetch();
      if (!$cart || $cart['status'] !== 'pending') throw new Exception('This AI waiter order is no longer waiting for confirmation', 409);
      if ($d['order_type'] === 'table' && !empty($d['table_id'])) {
        $table = $this->q('SELECT id FROM dining_tables WHERE id=? AND is_active=1 FOR UPDATE', [$d['table_id']])->fetch();
        if (!$table) throw new Exception('This table QR is no longer active', 422);
      }
      $total = 0.0;
      foreach ($items as &$item) {
        $current = $this->q('SELECT name,price,is_available FROM items WHERE id=? FOR UPDATE', [$item['id']])->fetch();
        if (!$current || !(int)$current['is_available']) throw new Exception('One of the selected items is no longer available', 422);
        if (!empty($item['size_id'])) {
          $size = $this->q('SELECT name,price FROM item_sizes WHERE id=? AND item_id=?', [$item['size_id'],$item['id']])->fetch();
          if (!$size) throw new Exception('One of the selected sizes is no longer available', 422);
          $item['size_name'] = $size['name'];
          $item['price'] = (float)$size['price'];
        } else {
          if ($this->q('SELECT id FROM item_sizes WHERE item_id=? LIMIT 1', [$item['id']])->fetch()) throw new Exception('Choose a size for ' . $current['name'], 422);
          $item['price'] = (float)$current['price'];
        }
        $item['name'] = $current['name'];
        $item['line_total'] = round($item['price'] * (int)$item['quantity'],2);
        $total += $item['line_total'];
      }
      unset($item);
      $d['total'] = round($total,2);
      $id = $this->insertOrder($d,$items);
      $this->emailOrder($id,$d,$items,$d['total']);
      $this->q('DELETE FROM ai_carts WHERE session_id=?',[$sessionId]);
      $this->db->commit();
      return $id;
    } catch (Throwable $e) { if ($this->db->inTransaction()) $this->db->rollBack(); throw $e; }
  }
  private function emailOrder($id, $d, $items, $total, $merged = false) {
    if (empty($d['customer_email'])) return;
    $settings = $this->settings();
    $table = !empty($d['table_id']) ? $this->table($d['table_id']) : null;
    $payload = ['to' => $d['customer_email'], 'orderId' => (int)$id, 'name' => $d['customer_name'], 'orderType' => $d['order_type'], 'tableName' => $table['name'] ?? '', 'items' => $items, 'total' => (float)$total, 'currency' => $settings['currency'] ?? '$', 'merged' => $merged];
    $this->q("INSERT INTO email_outbox(event_type,payload,created_at) VALUES('order_confirmation',?,UTC_TIMESTAMP())", [json_encode($payload, JSON_THROW_ON_ERROR)]);
  }
  function createOrder($d, $items) {
    $this->db->beginTransaction();
    try {
      $id = $this->insertOrder($d, $items);
      $this->emailOrder($id, $d, $items, $d['total']);
      $this->db->commit(); return $id;
    } catch (Throwable $e) { if ($this->db->inTransaction()) $this->db->rollBack(); throw $e; }
  }
  function saveTableOrder($d, $items) {
    $this->db->beginTransaction();
    try {
      $table = $this->q('SELECT id FROM dining_tables WHERE id=? AND is_active=1 FOR UPDATE', [$d['table_id']])->fetch();
      if (!$table) throw new Exception('This table QR is no longer active', 422);
      $active = $this->q("SELECT id, total, note FROM orders WHERE table_id=? AND order_type='table' AND status IN ('new','accepted','preparing','ready','delivered') ORDER BY id DESC LIMIT 1 FOR UPDATE", [$d['table_id']])->fetch();
      if ($active) {
        foreach ($items as $item) $this->q('INSERT INTO order_items(order_id,item_id,item_name,quantity,unit_price,line_total,size_name) VALUES (?,?,?,?,?,?,?)', [$active['id'], $item['id'], $item['name'], $item['quantity'], $item['price'], $item['line_total'], $item['size_name'] ?? null]);
        $total = round((float)$active['total'] + (float)$d['total'], 2);
        $note = $d['note'];
        if ($note !== null) {
          $combinedNote = trim(($active['note'] ?? '') . "\n" . $note);
          $this->q("UPDATE orders SET total=?, status='new', note=? WHERE id=?", [$total, $combinedNote, $active['id']]);
        } else {
          $this->q("UPDATE orders SET total=?, status='new' WHERE id=?", [$total, $active['id']]);
        }
        $audit = ['customer_name' => $d['customer_name'], 'customer_phone' => $d['customer_phone'], 'order_type' => $d['order_type'], 'table_id' => $d['table_id'], 'status' => 'new', 'total' => $total, 'address' => $d['address'], 'note' => $d['note']];
        $this->addOrderAudit((int)$active['id'],'items_added',$audit,$items);
        $this->emailOrder($active['id'], $d, $items, $total, true);
        $this->db->commit();
        return ['id' => (int)$active['id'], 'total' => $total, 'merged' => true];
      }
      $id = $this->insertOrder($d, $items);
      $this->emailOrder($id, $d, $items, $d['total']);
      $this->db->commit();
      return ['id' => $id, 'total' => (float)$d['total'], 'merged' => false];
    } catch (Throwable $e) { if ($this->db->inTransaction()) $this->db->rollBack(); throw $e; }
  }
  function orders() {
    $rows = $this->q('SELECT o.*, t.name AS table_name FROM orders o LEFT JOIN dining_tables t ON t.id=o.table_id ORDER BY FIELD(o.status,"new","accepted","preparing","ready","served","delivered","cancelled"), o.created_at DESC')->fetchAll();
    foreach ($rows as &$r) { $r['total'] = (float)$r['total']; $r['items'] = $this->q("SELECT CASE WHEN size_name IS NULL OR size_name='' THEN item_name ELSE CONCAT(item_name,' (',size_name,')') END AS name, size_name, quantity, unit_price AS price, line_total FROM order_items WHERE order_id=? ORDER BY id", [$r['id']])->fetchAll(); foreach ($r['items'] as &$i) { $i['quantity'] = (int)$i['quantity']; $i['price'] = (float)$i['price']; $i['line_total'] = (float)$i['line_total']; } }
    return $rows;
  }
  function orderAudits() {
    $rows = $this->q('SELECT * FROM order_audits ORDER BY created_at DESC, id DESC LIMIT 500')->fetchAll();
    $known = [];
    foreach ($rows as &$row) {
      $known[(int)$row['order_id']] = true;
      $row['id'] = (int)$row['id'];
      $row['order_id'] = (int)$row['order_id'];
      $row['table_id'] = $row['table_id'] === null ? null : (int)$row['table_id'];
      $row['total'] = (float)$row['total'];
      $row['snapshot'] = json_decode((string)$row['snapshot'], true) ?: ['items' => []];
    }
    $existing = $this->q('SELECT o.*, t.name AS table_name FROM orders o LEFT JOIN dining_tables t ON t.id=o.table_id ORDER BY o.created_at DESC, o.id DESC')->fetchAll();
    foreach ($existing as $order) {
      $orderId = (int)$order['id'];
      if (isset($known[$orderId])) continue;
      $items = $this->q("SELECT CASE WHEN size_name IS NULL OR size_name='' THEN item_name ELSE CONCAT(item_name,' (',size_name,')') END AS name, quantity, unit_price AS price, line_total FROM order_items WHERE order_id=? ORDER BY id", [$orderId])->fetchAll();
      $snapshotItems = [];
      foreach ($items as $item) $snapshotItems[] = ['name' => $item['name'], 'quantity' => (int)$item['quantity'], 'unit_price' => (float)$item['price'], 'line_total' => (float)$item['line_total']];
      array_unshift($rows, [
        'id' => -$orderId,
        'order_id' => $orderId,
        'action' => 'created',
        'customer_name' => $order['customer_name'],
        'customer_phone' => $order['customer_phone'],
        'order_type' => $order['order_type'],
        'table_id' => $order['table_id'] === null ? null : (int)$order['table_id'],
        'status' => $order['status'],
        'total' => (float)$order['total'],
        'snapshot' => ['items' => $snapshotItems],
        'created_at' => $order['created_at'],
      ]);
    }
    usort($rows, fn($a,$b)=>strcmp((string)$b['created_at'],(string)$a['created_at']));
    return $rows;
  }
  function orderStatus($id) { return $this->q('SELECT status FROM orders WHERE id=?', [$id])->fetchColumn() ?: null; }
  function updateOrderStatus($id, $status) {
    $this->db->beginTransaction();
    try {
      $order = $this->q('SELECT * FROM orders WHERE id=? FOR UPDATE', [$id])->fetch();
      if (!$order) { $this->db->commit(); return false; }
      $this->q('UPDATE orders SET status=? WHERE id=?', [$status, $id]);
      $items = $this->q("SELECT CASE WHEN size_name IS NULL OR size_name='' THEN item_name ELSE CONCAT(item_name,' (',size_name,')') END AS name, size_name, quantity, unit_price AS price, line_total FROM order_items WHERE order_id=? ORDER BY id", [$id])->fetchAll();
      $order['status'] = $status;
      $order['total'] = (float)$order['total'];
      $this->addOrderAudit($id,'status_changed',$order,$items);
      $this->db->commit();
      return true;
    } catch (Throwable $e) { if ($this->db->inTransaction()) $this->db->rollBack(); throw $e; }
  }
  function appendOrderNote($id, $note) {
    $this->db->beginTransaction();
    try {
      $order = $this->q('SELECT note FROM orders WHERE id=? FOR UPDATE', [$id])->fetch();
      if (!$order) { $this->db->commit(); return false; }
      $existing = (string)($order['note'] ?? '');
      $combined = trim($existing) === '' ? $note : $existing . "\n" . $note;
      if (strlen($combined) > 60000) throw new Exception('This order has reached its note limit', 422);
      $this->q('UPDATE orders SET note=? WHERE id=?', [$combined, $id]);
      $this->db->commit();
      return true;
    } catch (Throwable $e) { if ($this->db->inTransaction()) $this->db->rollBack(); throw $e; }
  }

  function syncExternal($source, $externalId, $save) {
    $this->db->beginTransaction();
    try {
      $this->q('INSERT IGNORE INTO external_items(source, external_id) VALUES (?,?)', [$source, $externalId]);
      $id = $this->q('SELECT item_id FROM external_items WHERE source=? AND external_id=? FOR UPDATE', [$source, $externalId])->fetchColumn();
      $item = $save($id ?: null);
      $this->q('UPDATE external_items SET item_id=?, synced_at=CURRENT_TIMESTAMP WHERE source=? AND external_id=?', [$item['id'], $source, $externalId]);
      $this->db->commit();
      return ['id' => (int)$item['id'], 'action' => $id ? 'updated' : 'created'];
    } catch (Throwable $e) { $this->db->rollBack(); throw $e; }
  }
  function integrationItems() {
    return $this->q('SELECT e.source, e.external_id, e.synced_at, i.id, i.category_id, i.name, i.description, i.price, i.unit, i.is_available FROM external_items e JOIN items i ON i.id=e.item_id ORDER BY e.source, e.external_id')->fetchAll();
  }
  function settings() { return $this->q('SELECT k, v FROM settings')->fetchAll(PDO::FETCH_KEY_PAIR); }
  function setSetting($k, $v) { $this->q('INSERT INTO settings(k,v) VALUES (?,?) ON DUPLICATE KEY UPDATE v=VALUES(v)', [$k, $v]); }
}
