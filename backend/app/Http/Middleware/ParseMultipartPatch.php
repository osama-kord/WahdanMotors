<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Symfony\Component\HttpFoundation\Response;

class ParseMultipartPatch
{
    public function handle(Request $request, Closure $next): Response
    {
        $method = strtoupper($request->getMethod());
        $contentType = (string) $request->header('Content-Type', '');

        if (in_array($method, ['PATCH', 'PUT', 'DELETE'], true)
            && str_contains($contentType, 'multipart/form-data')) {
            $this->parse($request, $contentType);
        }

        return $next($request);
    }

    private function parse(Request $request, string $contentType): void
    {
        if (! preg_match('/boundary=(?:"([^"]+)"|([^;]+))/', $contentType, $m)) {
            return;
        }

        $boundary = trim($m[1] !== '' ? $m[1] : $m[2]);
        $raw = file_get_contents('php://input');
        if ($raw === false || $raw === '') {
            return;
        }

        $fields = [];
        $parts = explode('--'.$boundary, $raw);

        foreach ($parts as $part) {
            if ($part === '' || $part === "--\r\n" || $part === '--') {
                continue;
            }

            $part = preg_replace('/^\r\n/', '', $part) ?? $part;
            $splitAt = strpos($part, "\r\n\r\n");
            if ($splitAt === false) {
                continue;
            }

            $headers = substr($part, 0, $splitAt);
            $body = substr($part, $splitAt + 4);
            if (str_ends_with($body, "\r\n")) {
                $body = substr($body, 0, -2);
            } elseif (str_ends_with($body, "\n")) {
                $body = substr($body, 0, -1);
            }

            if (! preg_match('/name="([^"]+)"/', $headers, $nm)) {
                continue;
            }

            $name = $nm[1];

            if (preg_match('/filename="([^"]*)"/', $headers, $fm) && $fm[1] !== '') {
                $mime = null;
                if (preg_match('/Content-Type:\s*([^\r\n]+)/i', $headers, $mm)) {
                    $mime = trim($mm[1]);
                }

                $tmpDir = storage_path('app/tmp-uploads');
                if (! is_dir($tmpDir)) {
                    mkdir($tmpDir, 0777, true);
                }
                $tmp = tempnam($tmpDir, 'up');
                if ($tmp !== false) {
                    file_put_contents($tmp, $body);
                    $request->files->set($name, new UploadedFile($tmp, $fm[1], $mime, null, true));
                }
            } else {
                $fields[$name] = $body;
            }
        }

        if ($fields !== []) {
            $request->merge($fields);
        }
    }
}
