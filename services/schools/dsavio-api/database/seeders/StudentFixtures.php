<?php

namespace Database\Seeders;

/**
 * 30 estudiantes FICTICIOS: 24 vigentes, 3 retirados (25-27) y 3 con la gestion vencida (28-30).
 * Los multiplos de 9 no tienen documento: no se inventa.
 */
class StudentFixtures
{
    private const FIRST = ['Abril', 'Bautista', 'Constanza', 'Dylan', 'Emma', 'Facundo', 'Guadalupe', 'Ian',
        'Josefina', 'Lautaro', 'Maite', 'Nahuel', 'Paula'];

    private const LAST = ['Arteaga', 'Bruno', 'Castedo', 'Domínguez', 'Elías', 'Foianini', 'Gil', 'Hurtado',
        'Lijerón', 'Moreno', 'Núñez', 'Oliva', 'Paniagua', 'Rivero', 'Sandoval'];

    public static function all(int $year): array
    {
        return array_map(function (int $number) use ($year) {
            $i = $number - 1;
            $first = self::FIRST[$i % count(self::FIRST)];
            $last = self::LAST[$i % count(self::LAST)];
            $second = self::LAST[($i + 5) % count(self::LAST)];

            return [
                'registration_code' => sprintf('DS%06d', $number),
                'document' => $number % 9 === 0 ? null : (string) (95000000 + $number),
                'full_name' => "$first $last $second",
                'grade' => ($i % 6 + 1).'° '.($i % 2 ? 'B' : 'A'),
                'education_level' => $i % 3 === 0 ? 'primary' : 'secondary',
                'school_year' => $number <= 27 ? $year : $year - 1,
                'enrollment_status' => $number <= 24 || $number > 27 ? 'enrolled' : 'withdrawn',
            ];
        }, range(1, 30));
    }
}
