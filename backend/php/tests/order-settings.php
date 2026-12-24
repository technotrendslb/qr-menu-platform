<?php
require __DIR__ . '/../src/Data/Repository.php';
require __DIR__ . '/../src/Business/MenuService.php';
class OrderTestRepository extends Repository {
  public array $saved = [];
  public array $values = ['require_table_qr' => '1'];
  public string $orderState = 'new';
  public ?string $updatedStatus = null;
  public ?string $submittedNote = null;
  function __construct() {}
  function settings() { return $this->values; }
  function items($available) { return [['id'=>1, 'name'=>'Dish', 'price'=>12.5]]; }
  function table($id) { return $id === 7 ? ['id'=>7] : null; }
  function createOrder($d, $items) { $this->saved = $d; return 42; }
  function saveTableOrder($d, $items) { $this->saved = $d; return ['id'=>42, 'total'=>$d['total'], 'merged'=>true]; }
  function orderStatus($id) { return $id === 42 ? $this->orderState : null; }
  function updateOrderStatus($id, $status) { $this->updatedStatus = $status; return true; }
  function appendOrderNote($id, $note) { $this->submittedNote = $note; return $id === 42; }
  function setSetting($k, $v) { $this->values[$k] = $v; }
}
$r = new OrderTestRepository(); $s = new MenuService($r, ['secret'=>'order-test-secret']);
function check($condition, $message) { if (!$condition) throw new Exception($message); }
function rejects($fn) { try { $fn(); } catch (Exception $e) { check($e->getCode() === 422, $e->getMessage()); return; } throw new Exception('Expected validation failure'); }
function rejectsCode($fn, $code) { try { $fn(); } catch (Exception $e) { check($e->getCode() === $code, $e->getMessage()); return; } throw new Exception('Expected request failure'); }
$base = ['customer_name'=>'Test', 'customer_phone'=>'123456', 'items'=>[['id'=>1,'quantity'=>2]]];
rejects(fn()=> $s->createOrder($base + ['order_type'=>'delivery']));
rejects(fn()=> $s->createOrder($base + ['order_type'=>'invalid']));
rejects(fn()=> $s->createOrder($base + ['order_type'=>'table']));
$s->createOrder($base + ['order_type'=>'delivery','address'=>'Area, Street, Building, Floor 2','table_id'=>7]);
check($r->saved['address'] === 'Area, Street, Building, Floor 2' && $r->saved['table_id'] === null && $r->saved['total'] === 25.0, 'Delivery details or total lost');
$s->createOrder($base + ['order_type'=>'pickup','address'=>'ignored']);
check($r->saved['address'] === null && $r->saved['order_type'] === 'pickup', 'Pickup failed');
$s->createOrder(['items'=>$base['items'],'order_type'=>'table','table_id'=>7]);
check($r->saved['table_id'] === 7 && $r->saved['customer_name'] === 'Guest' && $r->saved['customer_phone'] === '', 'Table guest details or table not retained');
$s->saveSettings(['require_table_qr'=>false]);
$s->createOrder(['items'=>$base['items'],'order_type'=>'table']);
check($r->saved['table_id'] === null && $r->saved['order_type'] === 'table', 'Dine-in without a table QR was not allowed when QR scanning is optional');
$s->saveSettings(['require_table_qr'=>true]);
rejects(fn()=> $s->createOrder(['items'=>$base['items'],'order_type'=>'table']));
$tableOrder = $s->createOrder(['items'=>[['id'=>1,'quantity'=>1]],'order_type'=>'table','table_id'=>7]);
check($tableOrder['id'] === 42 && $tableOrder['merged'] && $tableOrder['total'] === 12.5 && strlen($tableOrder['status_token']) === 64, 'Table add-on order was not returned as merged with a status receipt');
check($s->publicOrderStatus(['id'=>42,'token'=>$tableOrder['status_token']])['status'] === 'new', 'Valid order receipt did not return status');
$r->orderState = 'delivered';
check($s->publicOrderStatus(['id'=>42,'token'=>$tableOrder['status_token']])['status'] === 'delivered', 'Order receipt did not reflect delivered status');
$r->orderState = 'served';
check($s->publicOrderStatus(['id'=>42,'token'=>$tableOrder['status_token']])['status'] === 'served', 'Order receipt did not reflect served status');
$s->appendCustomerOrderNote(['id'=>42,'token'=>$tableOrder['status_token'],'note'=>'Please bring extra napkins']);
check($r->submittedNote === 'Please bring extra napkins', 'Customer order note was not appended');
rejectsCode(fn()=> $s->appendCustomerOrderNote(['id'=>42,'token'=>str_repeat('0',64),'note'=>'Unauthorized']),404);
rejectsCode(fn()=> $s->appendCustomerOrderNote('invalid payload'),404);
rejects(fn()=> $s->appendCustomerOrderNote(['id'=>42,'token'=>$tableOrder['status_token'],'note'=>'   ']));
rejects(fn()=> $s->appendCustomerOrderNote(['id'=>42,'token'=>$tableOrder['status_token'],'note'=>str_repeat('n',1001)]));
$s->updateOrder(42, ['status'=>'served']);
check($r->updatedStatus === 'served', 'Served status was not accepted for an order update');
rejects(fn()=> $s->updateOrder(42, ['status'=>'invalid']));
rejectsCode(fn()=> $s->publicOrderStatus(['id'=>42,'token'=>str_repeat('0',64)]),404);
rejects(fn()=> $s->createOrder($base + ['order_type'=>'table','table_id'=>99]));
$s->saveSettings(['theme_color'=>'#123abc', 'hero_ar'=>'مرحبا', 'item_1_name_ar'=>'طبق']);
check($r->values['hero_ar'] === 'مرحبا' && $r->values['theme_color'] === '#123abc' && $r->values['item_1_name_ar'] === 'طبق', 'Settings were not saved');
rejects(fn()=> $s->saveSettings(['theme_color'=>'invalid']));
echo "PASS: delivery, takeaway, dine-in, validation, totals, theme and Arabic settings\n";

$s->saveSettings(['theme_preset'=>'midnight', 'color_hero'=>'#112233', 'color_surface'=>'#223344', 'color_primary'=>'']);
check($r->values['theme_preset'] === 'midnight' && $r->values['color_hero'] === '#112233' && $r->values['color_surface'] === '#223344' && $r->values['color_primary'] === '', 'Component colors or reset not saved');
rejects(fn()=> $s->saveSettings(['color_hero'=>'invalid']));
rejects(fn()=> $s->saveSettings(['theme_preset'=>'unknown']));
echo "PASS: theme preset, independent colors, reset and validation\n";

$guestItems = ['items'=>[['id'=>1,'quantity'=>1]]];
$s->createOrder($guestItems + ['order_type'=>'pickup','guest'=>true]);
check($r->saved['customer_name'] === 'Guest' && $r->saved['customer_phone'] === '' && $r->saved['order_type'] === 'pickup', 'Guest takeaway failed');
rejects(fn()=> $s->createOrder($guestItems + ['order_type'=>'pickup','guest'=>false]));
rejects(fn()=> $s->createOrder($guestItems + ['order_type'=>'delivery','guest'=>true,'address'=>'Street 1']));
$s->createOrder($guestItems + ['order_type'=>'table','table_id'=>7]);
check($r->saved['customer_name'] === 'Guest' && $r->saved['customer_phone'] === '', 'Anonymous table ordering failed');
rejects(fn()=> $s->createOrder($base));
$s->createOrder($base + ['order_type'=>'delivery','guest'=>true,'address'=>'Street 1']);
check($r->saved['customer_name'] === 'Test' && $r->saved['customer_phone'] === '123456', 'Delivery must retain contact details');
echo "PASS: explicit order type, guest pickup and dine-in, required delivery contact details\n";
