<?php

use App\Repositories\EloquentStudentRepository;
use App\Repositories\StudentRepository;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    // Sin grupo "web": no hay sesiones, cookies ni vistas.
    ->withRouting(api: __DIR__.'/../routes/api.php', apiPrefix: '')
    ->withBindings([StudentRepository::class => EloquentStudentRepository::class])
    ->withMiddleware(function (Middleware $middleware) {})
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->shouldRenderJsonWhen(fn () => true);
    })
    ->create();
