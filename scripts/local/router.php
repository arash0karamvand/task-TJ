<?php

/**
 * Router for PHP's built-in server (used as a no-root fallback when XAMPP Apache/MySQL
 * are not running). Serves the deployed SPA at /takhtjamshid/ and forwards /api to Laravel.
 */
$base = '/takhtjamshid';
$htdocs = '/Applications/XAMPP/xamppfiles/htdocs';
$publicDir = $htdocs.'/takhtjamshid';
$uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

if ($uri === '/' || $uri === $base) {
    header('Location: '.$base.'/', true, 302);
    exit;
}

if (! str_starts_with($uri, $base.'/')) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=UTF-8');
    echo 'Not Found';
    exit;
}

$relative = substr($uri, strlen($base));
$target = $publicDir.$relative;

// Existing static files (assets, fonts, favicon…) are served by the built-in server
if ($relative !== '/' && is_file($target) && pathinfo($target, PATHINFO_EXTENSION) !== 'php') {
    $mimes = [
        'css' => 'text/css; charset=UTF-8',
        'js' => 'application/javascript; charset=UTF-8',
        'json' => 'application/json; charset=UTF-8',
        'svg' => 'image/svg+xml',
        'png' => 'image/png',
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'webp' => 'image/webp',
        'ico' => 'image/x-icon',
        'woff' => 'font/woff',
        'woff2' => 'font/woff2',
        'ttf' => 'font/ttf',
        'html' => 'text/html; charset=UTF-8',
        'txt' => 'text/plain; charset=UTF-8',
        'xml' => 'application/xml; charset=UTF-8',
    ];
    $ext = strtolower(pathinfo($target, PATHINFO_EXTENSION));
    header('Content-Type: '.($mimes[$ext] ?? 'application/octet-stream'));
    header('Content-Length: '.filesize($target));
    if ($ext === 'html') {
        header('Cache-Control: no-cache, no-store, must-revalidate');
    } elseif (str_starts_with($relative, '/assets/')) {
        header('Cache-Control: public, max-age=31536000, immutable');
    }
    readfile($target);
    exit;
}

// Laravel API + health endpoint
if (preg_match('#^/(api(/.*)?|up)$#', $relative)) {
    $_SERVER['SCRIPT_NAME'] = $base.'/index.php';
    $_SERVER['SCRIPT_FILENAME'] = $publicDir.'/index.php';
    $_SERVER['PHP_SELF'] = $base.'/index.php';
    require $publicDir.'/index.php';
    exit;
}

// SPA history fallback
header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: no-cache, no-store, must-revalidate');
readfile($publicDir.'/index.html');
