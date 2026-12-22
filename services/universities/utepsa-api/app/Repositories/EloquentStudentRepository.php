<?php

namespace App\Repositories;

use App\Models\Student;

class EloquentStudentRepository implements StudentRepository
{
    public function all(): iterable
    {
        return Student::query()->orderBy('last_name')->orderBy('first_name')->get();
    }

    public function findBy(string $field, string $value): ?Student
    {
        return Student::query()->where($field, $value)->first();
    }
}
