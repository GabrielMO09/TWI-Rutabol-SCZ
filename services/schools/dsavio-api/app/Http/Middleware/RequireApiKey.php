<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequireApiKey
{
    public function handle(Request $request, Closure $next): Response
    {
        $expected = (string) env('API_KEY');
        // Sin clave configurada se cierra: nunca queda abierta por olvido.
        abort_if(strlen($expected) < 16, 503, 'Servicio sin configurar.');
        abort_unless(hash_equals($expected, (string) $request->header('X-API-Key')), 401, 'No autorizado.');

        return $next($request);
    }
}
