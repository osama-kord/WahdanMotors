<?php

namespace App\Models;

use App\Support\ImageUpload;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BookingPhoto extends Model
{
    protected $fillable = ['booking_id', 'path'];

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function toApi(): array
    {
        return ['id' => $this->id, 'url' => ImageUpload::url($this->path), 'thumb_url' => ImageUpload::thumbUrl($this->path)];
    }
}
