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
                return collect(StudentFixtures::all((int) date('Y')))->map(fn ($row) => new Student($row));
            }

            public function findLatest(string $field, string $value): ?Student
            {
                $row = collect(StudentFixtures::all((int) date('Y')))->firstWhere($field, $value);

                return $row ? new Student($row) : null;
            }
        });
    }

    private function student(int $number): array
    {
        return StudentFixtures::all((int) date('Y'))[$number - 1];
    }

    private function lookup(array $body, ?string $key = self::KEY)
    {
        return $this->postJson('/api/students/lookup', $body, $key === null ? [] : ['X-API-Key' => $key]);
    }

    public function test_el_listado_exige_la_clave_y_no_repite_estudiantes(): void
    {
        $this->getJson('/api/students')->assertUnauthorized();
        $rows = $this->getJson('/api/students', ['X-API-Key' => self::KEY])->assertOk()->json();
        $this->assertCount(30, array_unique(array_column($rows, 'registration_code')));
        $this->assertCount(30, $rows);
    }

    public function test_hay_30_estudiantes_sin_claves_repetidas(): void
    {
        $all = StudentFixtures::all(2026);
        $this->assertCount(30, array_unique(array_column($all, 'registration_code')));
        $documents = array_filter(array_column($all, 'document'));
        $this->assertSame(count($documents), count(array_unique($documents)));
    }

    public function test_registro_valido_por_codigo_documento_o_ambos(): void
    {
        ['registration_code' => $code, 'document' => $document] = $this->student(1);
        foreach ([['registration_code' => strtolower($code)], ['document' => $document],
            ['registration_code' => $code, 'document' => $document]] as $body) {
            $this->lookup($body)->assertOk()->assertExactJson($this->student(1) + ['is_current' => true]);
        }
    }

    public function test_retirado_y_gestion_vencida_no_estan_vigentes(): void
    {
        foreach ([25, 30] as $number) {
            $this->lookup(['registration_code' => $this->student($number)['registration_code']])
                ->assertOk()->assertJson(['is_current' => false]);
        }
    }

    public function test_identidad_discordante_o_sin_documento_responde_409(): void
    {
        foreach ([1, 9] as $number) {
            $this->lookup(['registration_code' => $this->student($number)['registration_code'], 'document' => '11111111'])
                ->assertStatus(409);
        }
    }

    public function test_inexistente_responde_404(): void
    {
        $this->lookup(['registration_code' => 'DS999999'])->assertNotFound();
    }

    public function test_entradas_invalidas_responden_400(): void
    {
        $bad = [[], ['registration_code' => ''], ['registration_code' => ['x']], ['document' => str_repeat('1', 21)],
            ['full_name' => 'Abril'], ['registration_code' => 'DS000001', 'extra' => '1']];
        foreach ($bad as $body) {
            $this->lookup($body)->assertStatus(400);
        }
    }

    public function test_sin_clave_o_con_clave_equivocada_responde_401(): void
    {
        foreach ([null, '', 'otra-clave-de-prueba-000'] as $key) {
            $this->lookup(['registration_code' => 'DS000001'], $key)->assertUnauthorized();
        }
    }
}
