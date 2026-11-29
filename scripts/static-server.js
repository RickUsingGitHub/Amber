const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const port = Number(process.env.PORT || 4173);
const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.ico': 'image/x-icon',
    '.json': 'application/json',
    '.map': 'application/json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml'
};

const server = http.createServer((req, res) => {
    let urlPath;
    try {
        urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    } catch (e) {
        res.writeHead(400);
        res.end('Bad request');
        return;
    }
    if (urlPath.includes('\0')) {
        res.writeHead(400);
        res.end('Bad request');
        return;
    }
    const filePath = path.resolve(root, '.' + (urlPath === '/' ? '/index.html' : urlPath));
    const rel = path.relative(root, filePath);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
    }
    fs.readFile(filePath, (err, data) => {
        if (err) {
            const code = err.code === 'ENOENT' ? 404 : (err.code === 'EISDIR' ? 403 : 500);
            res.writeHead(code);
            res.end(code === 404 ? 'Not found' : (code === 403 ? 'Forbidden' : 'Error'));
            return;
        }
        res.writeHead(200, { 'Content-Type': types[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
        res.end(data);
    });
});

server.listen(port, '127.0.0.1', () => {
    console.log(`Static server on http://127.0.0.1:${port}`);
});
