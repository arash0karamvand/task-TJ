<?php

use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

// XAMPP layout (both directories are siblings inside xamppfiles/htdocs):
//   htdocs/takhtjamshid       -> public document root (this file + SPA + assets)
//   htdocs/takhtjamshid-app   -> Laravel application (blocked from web access via .htaccess)
$appDir = dirname(__DIR__).'/takhtjamshid-app';

if (file_exists($maintenance = $appDir.'/storage/framework/maintenance.php')) {
    require $maintenance;
}

require $appDir.'/vendor/autoload.php';

/** @var \Illuminate\Foundation\Application $app */
$app = require_once $appDir.'/bootstrap/app.php';

$app->handleRequest(Request::capture());
