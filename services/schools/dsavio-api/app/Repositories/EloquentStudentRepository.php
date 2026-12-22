<?php

namespace App\Repositories;

use App\Models\Student;

class EloquentStudentRepository implements StudentRepository
{
    public function all(): iterable
    {
        return Student::query()->orderByDesc('school_year')->orderBy('full_name')->get();
    }

    public function findLatest(string $field, string $value): ?Student
    {
        return Student::query()->where($field, $value)->orderByDesc('school_year')->first();
    }
}
