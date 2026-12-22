<?php

namespace App\Services;

use App\Repositories\StudentRepository;

class StudentLookup
{
    private const FIELDS = ['registration_code', 'document'];

    public function __construct(private readonly StudentRepository $students) {}

    /** La fila mas reciente de cada estudiante. */
    public function list(): array
    {
        return collect($this->students->all())->unique('registration_code')
            ->map(fn ($student) => $this->present($student))->values()->all();
    }

    /** Acepta registration_code, document o ambos (para comprobar que son de la misma persona). */
    public function lookup(array $body): array
    {
        // Lista blanca: ademas evita que un objeto o un valor vacio lleguen a la consulta.
        $valid = $body !== [];
        foreach ($body as $field => $value) {
            $valid = $valid && in_array($field, self::FIELDS, true) && is_string($value)
                && preg_match('/\A[A-Za-z0-9-]{3,20}\z/', $value);
        }
        abort_unless($valid, 400, 'Envia "registration_code", "document" o ambos, con valores validos.');

        $code = strtoupper($body['registration_code'] ?? '');
        $document = strtoupper($body['document'] ?? '');
        $student = $this->students->findLatest(...($code !== '' ? ['registration_code', $code] : ['document', $document]))
            ?? abort(404, 'Estudiante no encontrado.');
        // Sin documento registrado no se puede confirmar la identidad: tambien es discordante.
        abort_if($document !== '' && $student->document !== $document, 409, 'El documento no coincide con el registro.');

        return $this->present($student);
    }

    /** La gestion escolar es el año calendario. */
    private function present(\App\Models\Student $student): array
    {
        return $student->toArray() + [
            'is_current' => $student->enrollment_status === 'enrolled' && $student->school_year === (int) date('Y'),
        ];
    }
}
