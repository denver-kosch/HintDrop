import express from 'express';
import { join } from 'node:path';

export function servePhonePreview(app, previewDir) {
    const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
    app.get(['/invite/', '/admin/'], (_req, res) => res.sendFile(join(previewDir, 'index.html'), { cacheControl: false, headers }));
    app.use(express.static(previewDir, {
        dotfiles: 'deny',
        setHeaders: res => {
            for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
        },
    }));
}
