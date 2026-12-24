<?php
declare(strict_types=1);

final class GeminiClient
{
  function __construct(private string $key, private string $model) {}

  function generate(string $system, array $contents, array $declarations): array
  {
    if ($this->key === '' || !preg_match('/^[A-Za-z0-9._-]{1,100}$/', $this->model)) {
      throw new RuntimeException('AI provider is not configured');
    }
    $body = [
      'systemInstruction' => ['parts' => [['text' => $system]]],
      'contents' => $contents,
      'generationConfig' => ['maxOutputTokens' => 700],
    ];
    if ($declarations) $body['tools'] = [['functionDeclarations' => $declarations]];
    $requestBody = json_encode($body, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    for ($attempt = 0; $attempt < 3; $attempt++) {
      $ch = curl_init('https://generativelanguage.googleapis.com/v1beta/models/' . $this->model . ':generateContent');
      curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => 45,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'x-goog-api-key: ' . $this->key],
        CURLOPT_POSTFIELDS => $requestBody,
      ]);
      $response = curl_exec($ch);
      $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
      $error = curl_error($ch);
      curl_close($ch);
      $failed = $response === false || $status < 200 || $status >= 300;
      $retryable = $response === false || in_array($status, [429, 500, 502, 503, 504], true);
      if (!$failed) break;
      if ($retryable && $attempt < 2) {
        usleep(($attempt + 1) * 500000);
        continue;
      }
      $providerError = is_string($response) ? (string)(json_decode($response, true)['error']['message'] ?? '') : '';
      throw new RuntimeException(
        'AI provider request failed: HTTP ' . $status
        . ($error !== '' ? ' ' . $error : '')
        . ($providerError !== '' ? ' ' . mb_substr($providerError, 0, 300) : '')
      );
    }
    $decoded = json_decode($response, true);
    if (!is_array($decoded)) throw new RuntimeException('AI provider returned invalid JSON');
    return $decoded;
  }
}
