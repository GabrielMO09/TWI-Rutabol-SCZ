<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Tabla creada por infrastructure/mysql/instituciones/colegio_dsavio_db: una fila por estudiante y gestion. */
class Student extends Model
{
    // La clave es compuesta y Eloquent no la soporta: solo se lee y se inserta en bloque.
    protected $primaryKey = null;

    public $incrementing = false;

    public $timestamps = false;

    protected $guarded = [];

    protected $casts = ['school_year' => 'integer'];
}
