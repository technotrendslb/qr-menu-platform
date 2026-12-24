<?php
class AssetStorage {
  function __construct(private array $config) {}
  private function remote($method, $reference, $body = '', $type = 'application/octet-stream') {
    if (!preg_match('#^r2/(menu|offers|branding)/[a-z0-9_]{1,80}\.(jpg|png|webp|pdf)$#D', $reference)) throw new Exception('Invalid restaurant asset', 422);
    $base = $this->config['storage_url'] ?? '';
    if (!$base) throw new Exception('Cloudflare storage is not configured', 503);
    $slug = $this->config['storage_slug'] ?? '';
    $url = rtrim($base, '/') . '/' . rawurlencode($slug) . '/' . substr($reference, 3);
    $context = stream_context_create(['http'=>[
      'method'=>$method, 'header'=>"Content-Type: $type\r\nX-Platform-Key: " . ($this->config['storage_secret'] ?? '') . "\r\nConnection: close\r\n",
      'content'=>$body, 'timeout'=>35, 'ignore_errors'=>true, 'follow_location'=>0,
    ]]);
    $response = @file_get_contents($url, false, $context);
    $status = $http_response_header[0] ?? '';
    $result = $response === false ? null : json_decode($response, true);
    if (!preg_match('#^HTTP/\S+ 2[0-9]{2}#', $status) || !is_array($result)) throw new Exception('Cloudflare storage is unavailable. Check the server storage configuration.', 502);
    return $result;
  }
  function save($file, $name, $group, $mime) {
    if (!is_uploaded_file($file['tmp_name'])) throw new Exception('Invalid uploaded file', 422);
    if (!empty($this->config['storage_url'])) {
      $reference = 'r2/' . $group . '/' . $name;
      $body = file_get_contents($file['tmp_name']);
      $result = $this->remote('PUT', $reference, $body, $mime);
      if (($result['reference'] ?? '') !== $reference) throw new Exception('Invalid storage response', 502);
      return $reference;
    }
    $directory = $this->config['upload_dir'];
    if (!is_dir($directory) && !mkdir($directory, 0775, true)) throw new Exception('Could not create the restaurant upload directory', 500);
    if (!move_uploaded_file($file['tmp_name'], $directory . $name)) throw new Exception('Could not save the restaurant file', 500);
    return $name;
  }
  function remove($reference) {
    if (!$reference) return;
    if (str_starts_with($reference, 'r2/')) { $this->remote('DELETE', $reference); return; }
    if ($reference !== basename($reference) || !preg_match('/^[a-zA-Z0-9_.-]+$/D', $reference)) return;
    $path = $this->config['upload_dir'] . $reference;
    if (is_file($path) && !unlink($path)) throw new Exception('Could not remove the restaurant file', 500);
  }
  function cleanup($reference) {
    try { $this->remove($reference); }
    catch (Throwable $error) { error_log('Restaurant asset cleanup failed for ' . ($this->config['storage_slug'] ?? 'local') . '/' . $reference . '; retry removing the unused file from storage.'); }
  }
}
