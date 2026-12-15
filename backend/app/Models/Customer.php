<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Customer extends Model
{
    protected $fillable = [
        'name', 'phone', 'car_type', 'car_model', 'plate_number',
        'notes', 'next_maintenance_date',
    ];

    protected $casts = [
        'next_maintenance_date' => 'date:Y-m-d',
    ];
}
