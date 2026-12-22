<?php

namespace App\Repositories;

use App\Models\Student;

/** Patron Repository: el servicio no sabe que detras hay Eloquent. */
interface StudentRepository
{
    /**
     * La fila de la gestion mas reciente.
     *
     * @param 'registration_code'|'document' $field
     */
    public function findLatest(string $field, string $value): ?Student;

    /** @return iterable<Student> */
    public function all(): iterable;
}
