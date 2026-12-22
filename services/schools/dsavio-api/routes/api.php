<?php

use App\Http\Controllers\StudentController;
use App\Http\Middleware\RequireApiKey;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::get('health', function () {
    try {
        DB::select('SELECT 1');
    } catch (Throwable) {
        return response()->json(['message' => 'Base de datos no disponible.'], 503);
    }

    return ['status' => 'ok'];
});

// Solo consulta, para el panel del Centro de Control.
Route::get('api/students', [StudentController::class, 'index'])->middleware(RequireApiKey::class);

// POST y no GET: el codigo de registro o el documento no quedan en URLs ni en logs de acceso.
Route::post('api/students/lookup', [StudentController::class, 'lookup'])->middleware(RequireApiKey::class);
