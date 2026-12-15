<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Favorite extends Model
{
    protected $fillable = [
        'name', 'phone', 'car_type', 'car_model', 'plate_number', 'notes',
    ];
}
