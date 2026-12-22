<?php

namespace Database\Seeders;

use App\Models\Student;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /** Registros locales con el ORM. Se puede repetir: no pisa las filas que ya existen. */
    public function run(): void
    {
        Student::query()->insertOrIgnore(StudentFixtures::all());
        $this->command?->info('Estudiantes en la base: '.Student::query()->count().'.');
    }
}
