<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WorkshopSettings extends Model
{
    protected $attributes = [
        'daily_capacity' => 8,
        'max_per_slot' => 2,
        'slot_minutes' => 60,
        'open_time' => '09:00:00',
        'close_time' => '18:00:00',
        'working_days' => '0,1,2,3,4,6',
        'addon_quotations' => false,
        'addon_inspections' => false,
        'addon_technicians' => false,
        'addon_accounting' => false,
        'addon_warranty' => false,
        'addon_stats' => false,
        'addon_audit' => false,
        'addon_campaigns' => false,
    ];

    protected $fillable = [
        'daily_capacity', 'max_per_slot', 'slot_minutes', 'open_time', 'close_time',
        'working_days', 'hours',
        'addon_quotations', 'addon_inspections', 'addon_technicians', 'addon_accounting',
        'addon_warranty', 'addon_stats', 'addon_audit', 'addon_campaigns',
    ];

    protected $casts = [
        'hours' => 'array',
        'addon_quotations' => 'boolean',
        'addon_inspections' => 'boolean',
        'addon_technicians' => 'boolean',
        'addon_accounting' => 'boolean',
        'addon_warranty' => 'boolean',
        'addon_stats' => 'boolean',
        'addon_audit' => 'boolean',
        'addon_campaigns' => 'boolean',
    ];

    public function save(array $options = []): bool
    {
        $this->id = 1;
        $rows = $this->getHours();
        $this->hours = $rows;
        $openRows = array_values(array_filter($rows, fn ($r) => ! $r['closed']));
        if ($openRows) {
            $this->working_days = implode(',', array_map(fn ($r) => (string) $r['day'], $openRows));
            $this->open_time = min(array_map(fn ($r) => $r['open'], $openRows)).':00';
            $this->close_time = max(array_map(fn ($r) => $r['close'], $openRows)).':00';
        }

        return parent::save($options);
    }

    public static function getSolo(): self
    {
        return static::firstOrCreate(['id' => 1]);
    }

    /**
     * سبعة صفوف {day, closed, open, close} — الأوقات HH:MM. 0=الاثنين ... 6=الأحد.
     */
    public function getHours(): array
    {
        $stored = is_array($this->hours) ? $this->hours : [];
        $byDay = [];
        foreach ($stored as $r) {
            if (is_array($r) && isset($r['day']) && is_int($r['day']) && $r['day'] >= 0 && $r['day'] <= 6) {
                $byDay[$r['day']] = $r;
            }
        }
        if (count($byDay) === 7) {
            $rows = [];
            for ($d = 0; $d < 7; $d++) {
                $rows[] = [
                    'day' => $d,
                    'closed' => (bool) ($byDay[$d]['closed'] ?? false),
                    'open' => substr((string) ($byDay[$d]['open'] ?: '09:00'), 0, 5),
                    'close' => substr((string) ($byDay[$d]['close'] ?: '18:00'), 0, 5),
                ];
            }

            return $rows;
        }

        $legacyDays = [];
        foreach (explode(',', (string) ($this->working_days ?? '')) as $part) {
            $part = trim($part);
            if ($part !== '' && ctype_digit($part)) {
                $legacyDays[] = (int) $part;
            }
        }
        $open = substr((string) ($this->open_time ?: '09:00'), 0, 5);
        $close = substr((string) ($this->close_time ?: '18:00'), 0, 5);
        $rows = [];
        for ($d = 0; $d < 7; $d++) {
            $rows[] = ['day' => $d, 'closed' => ! in_array($d, $legacyDays, true), 'open' => $open, 'close' => $close];
        }

        return $rows;
    }

    /**
     * ['open' => 'HH:MM', 'close' => 'HH:MM'] لليوم (0=الاثنين)، أو null لو إجازة.
     */
    public function hoursFor(int $weekday): ?array
    {
        $row = $this->getHours()[$weekday];
        if ($row['closed']) {
            return null;
        }

        return ['open' => $row['open'], 'close' => $row['close']];
    }

    /** @return string[] أيام العمل كأرقام نصية */
    public function dayList(): array
    {
        return array_map(
            fn ($r) => (string) $r['day'],
            array_values(array_filter($this->getHours(), fn ($r) => ! $r['closed']))
        );
    }
}
