import http.server,os,sys
S='/tmp';W=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm'}
    def translate_path(s,p):
        p=p.split('?')[0].lstrip('/')
        return os.path.join(S,p) if p.split('/')[0] in('film','media') else os.path.join(W,p)
    def do_PUT(s):
        n=int(s.headers['Content-Length']);open(S+'/'+os.path.basename(s.path),'wb').write(s.rfile.read(n));s.send_response(200);s.end_headers()
    def log_message(*a):pass
http.server.ThreadingHTTPServer(('127.0.0.1',9010),H).serve_forever()
