from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

class Server(ThreadingHTTPServer):
    request_queue_size = 128

class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1] / "web"
    Server(("127.0.0.1", 8438), partial(Handler, directory=str(root))).serve_forever()
