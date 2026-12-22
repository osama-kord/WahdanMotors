<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\File;

abstract class TestCase extends BaseTestCase
{
    protected string $scratchDir;

    protected function setUp(): void
    {
        parent::setUp();

        // ملفات الإعدادات والنسخ الاحتياطية في فولدر مؤقت لكل تيست، بعيد عن storage الحقيقي
        $this->scratchDir = sys_get_temp_dir().'/wahdan-test-'.bin2hex(random_bytes(4));
        config([
            'services.app_settings_path' => $this->scratchDir.'/app-settings.json',
            'services.backups.dir' => $this->scratchDir.'/backups',
            'services.telegram.token' => '',
            'services.callmebot.apikey' => '',
        ]);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->scratchDir);

        parent::tearDown();
    }
}
