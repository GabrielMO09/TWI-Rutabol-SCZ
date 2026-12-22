<?php

namespace App\Services;

use App\Models\Student;
use App\Repositories\StudentRepository;

class StudentLookup
{
    private const FIELDS = ['student_code' => 30, 'identity_number' => 20];

    public function __construct(private readonly StudentRepository $students) {}

    public function list(): array
    {
        return collect($this->students->all())->values()->all();
    }

    /** Acepta exactamente una clave: student_code o identity_number. */
    public function lookup(array $body): Student
    {
        $field = array_key_first($body);
        $value = $field === null ? null : $body[$field];

        abort_unless(
            count($body) === 1 && isset(self::FIELDS[$field]) && is_string($value)
                && preg_match('/\A[A-Za-z0-9@._-]{3,30}\z/', $value) && strlen($value) <= self::FIELDS[$field],
            400,
            'Envia solo "student_code" o solo "identity_number", con un valor valido.',
        );

        return $this->students->findBy($field, $value) ?? abort(404, 'Estudiante no encontrado.');
    }
}
