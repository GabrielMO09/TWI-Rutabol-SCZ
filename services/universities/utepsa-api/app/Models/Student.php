<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Tabla creada por infrastructure/mysql/instituciones/utepsa_db: Eloquent solo la usa. */
class Student extends Model
{
    protected $primaryKey = 'student_code';

    protected $keyType = 'string';

    public $incrementing = false;

    public $timestamps = false;

    protected $guarded = [];

    protected $casts = ['academic_level' => 'integer'];
}
