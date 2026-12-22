<?php

namespace App\Repositories;

use App\Models\Student;

/** Patron Repository: el servicio no sabe que detras hay Eloquent. */
interface StudentRepository
{
    /** @param 'student_code'|'identity_number' $field */
    public function findBy(string $field, string $value): ?Student;

    /** @return iterable<Student> */
    public function all(): iterable;
}
