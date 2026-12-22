<?php

namespace Tests;

use App\Models\Student;
use App\Repositories\StudentRepository;
use Database\Seeders\StudentFixtures;
use Illuminate\Foundation\Testing\TestCase;

class StudentLookupTest extends TestCase
{
    private const KEY = 'clave-solo-de-prueba-123';

    protected function setUp(): void
    {
        parent::setUp();
        $this->app->instance(StudentRepository::class, new class implements StudentRepository
        {
            public function all(): iterable
            {
                return collect(StudentFixtures::all())->map(fn ($row) => new Student($row));
            }

            public function findBy(string $field, string $value): ?Student
            {
                $row = collect(StudentFixtures::all())->firstWhere($field, $value);

                return $row ? new Student($row) : null;
            }
        });
    }

    private function lookup(array $body, ?string $key = self::KEY)
    {
        return $this->postJson('/api/students/lookup', $body, $key === null ? [] : ['X-API-Key' => $key]);
    }

    public function test_el_listado_exige_la_clave_y_no_repite_estudiantes(): void
    {
        $this->getJson('/api/students')->assertUnauthorized();
        $rows = $this->getJson('/api/students', ['X-API-Key' => self::KEY])->assertOk()->json();
        $this->assertCount(30, array_unique(array_column($rows, 'student_code')));
        $this->assertCount(30, $rows);
    }

    public function test_hay_30_estudiantes_sin_claves_repetidas(): void
    {
        foreach (['student_code', 'identity_number', 'institutional_email'] as $field) {
            $this->assertCount(30, array_unique(array_column(StudentFixtures::all(), $field)), $field);
        }
    }

    public function test_encuentra_cada_estado_por_codigo_o_documento(): void
    {
        foreach ([1, 25, 30] as $number) {
            $student = StudentFixtures::all()[$number - 1];
            foreach (['student_code', 'identity_number'] as $field) {
                $this->lookup([$field => $student[$field]])->assertOk()->assertExactJson($student);
            }
        }
    }

    public function test_inexistente_responde_404(): void
    {
        $this->lookup(['student_code' => 'UTP-0000-0000'])->assertNotFound();
    }

    public function test_entradas_invalidas_responden_400(): void
    {
        $bad = [[], ['student_code' => ''], ['student_code' => ['x']], ['identity_number' => str_repeat('1', 21)],
            ['student_code' => 'abc', 'identity_number' => '123'], ['email' => 'a@b.co']];
        foreach ($bad as $body) {
            $this->lookup($body)->assertStatus(400);
        }
    }

    public function test_sin_clave_o_con_clave_equivocada_responde_401(): void
    {
        foreach ([null, '', 'otra-clave-de-prueba-000'] as $key) {
            $this->lookup(['student_code' => 'UTP-2026-0001'], $key)->assertUnauthorized();
        }
    }
}
