<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class GalleryItem extends Model
{
    protected $fillable = [
        'kind', 'title_ar', 'title_en', 'image', 'video_url',
        'is_active', 'sort_order',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'sort_order' => 'integer',
    ];

    public function getEmbedUrlAttribute(): string
    {
        if ($this->kind !== 'video') {
            return '';
        }

        return self::videoEmbedUrl((string) $this->video_url);
    }

    public static function videoEmbedUrl(string $url): string
    {
        $url = trim($url);

        if (preg_match('/^[\w-]{11}$/', $url)) {
            return 'https://www.youtube-nocookie.com/embed/'.$url;
        }

        if (preg_match('~(?:youtube(?:-nocookie)?\.com/(?:watch\?[^#]*?v=|shorts/|live/|embed/|v/)|youtu\.be/)([\w-]{11})(?![\w-])~i', $url, $m)) {
            return 'https://www.youtube-nocookie.com/embed/'.$m[1];
        }

        if (str_contains($url, 'facebook.com') || str_contains($url, 'fb.watch')) {
            return 'https://www.facebook.com/plugins/video.php?href='.urlencode($url).'&show_text=false';
        }

        return '';
    }
}
