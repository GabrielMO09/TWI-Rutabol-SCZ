<?php

namespace Database\Seeders;

/** 30 estudiantes FICTICIOS: 24 active, 3 inactive y 3 graduated. */
class StudentFixtures
{
    private const FIRST = ['Adriana', 'Boris', 'Carla', 'Daniel', 'Erika', 'Fernando', 'Giselle', 'Henry',
        'Isabel', 'Joaquin', 'Katherine', 'Leonardo', 'Micaela', 'Nelson', 'Olivia'];

    private const LAST = ['Antelo', 'Banegas', 'Chavez', 'Duran', 'Escalante', 'Franco', 'Guzman', 'Herrera',
        'Ibanez', 'Landivar', 'Mercado', 'Nogales', 'Pinto', 'Roca', 'Saucedo', 'Vargas'];

    public static function all(): array
    {
        return array_map(function (int $number) {
            $first = self::FIRST[($number - 1) % count(self::FIRST)];
            $last = self::LAST[($number - 1) % count(self::LAST)];
            $second = self::LAST[($number * 3 + 4) % count(self::LAST)];

            return [
                'student_code' => sprintf('UTP-2026-%04d', $number),
                'identity_number' => (string) (98000000 + $number),
                'first_name' => $first,
                'last_name' => "$last $second",
                'academic_level' => ($number - 1) % 10 + 1,
                'institutional_email' => strtolower("$first.$last.$number@utepsa.edu"),
                'academic_status' => $number <= 24 ? 'active' : ($number <= 27 ? 'inactive' : 'graduated'),
            ];
        }, range(1, 30));
    }
}
