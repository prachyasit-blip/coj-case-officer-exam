import http.server
import socketserver
import webbrowser
import os
import sys
from pathlib import Path

PROJECT_DIR = Path(__file__).resolve().parent
os.chdir(PROJECT_DIR)


class UTF8Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        '.js': 'application/javascript; charset=utf-8',
        '.mjs': 'application/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.html': 'text/html; charset=utf-8',
        '.json': 'application/json; charset=utf-8',
        '.svg': 'image/svg+xml',
    }


def find_free_port(preferred=8080):
    for port in range(preferred, preferred + 20):
        try:
            with socketserver.TCPServer(('127.0.0.1', port), None):
                return port
        except OSError:
            continue
    return 0


def main():
    no_open = '--no-open' in sys.argv
    preferred = 8080
    for arg in sys.argv[1:]:
        if arg.isdigit():
            preferred = int(arg)

    port = find_free_port(preferred)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(('127.0.0.1', port), UTF8Handler) as httpd:
        actual_port = httpd.server_address[1]
        url = f'http://127.0.0.1:{actual_port}/'
        print('=' * 60)
        print('  สอบติดเจ้าพนักงานคดี ศาลยุติธรรม — Local Web Server')
        print(f'  เปิดใช้งานที่: {url}')
        print('  กด Ctrl+C เพื่อหยุดการทำงาน')
        print('=' * 60, flush=True)
        if not no_open:
            webbrowser.open(url)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print('\nหยุดการทำงานเรียบร้อยครับ')


if __name__ == '__main__':
    main()
