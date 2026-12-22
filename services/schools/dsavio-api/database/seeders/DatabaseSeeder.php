<?php

namespace Database\Seeders;

use App\Models\Student;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /** Registros locales con el ORM. Se puede repetir sin pisar filas; en una gestion nueva agrega las de ese año. */
    public function run(): void
    {
        Student::query()->insertOrIgnore(StudentFixtures::all((int) date('Y')));
        $this->command?->info('Estudiantes en la base: '.Student::query()->count().'.');
    }
}
