<?php

use Illuminate\Support\Facades\Route;

// Root of the API container; the SPA is served by Nginx in front of it.
// Using Route::view (instead of a Closure) keeps `php artisan route:cache` working in production.
Route::view('/', 'welcome');
