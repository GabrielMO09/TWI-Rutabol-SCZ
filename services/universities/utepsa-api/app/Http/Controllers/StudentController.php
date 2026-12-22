<?php

namespace App\Http\Controllers;

use App\Models\Student;
use App\Services\StudentLookup;
use Illuminate\Http\Request;

class StudentController
{
    public function index(StudentLookup $students): array
    {
        return $students->list();
    }

    public function lookup(Request $request, StudentLookup $students): Student
    {
        // Solo el cuerpo JSON: la query string no cuenta.
        return $students->lookup($request->json()->all());
    }
}
