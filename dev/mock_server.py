"""A pretend Xtream Codes server, to try the app in a browser without a real list.

    python3 dev/mock_server.py [port] [video.mp4]

Login on the app with server http://127.0.0.1:8765, user demo, password demo. Every stream plays the same video
(an MP4 a browser can play), and the posters are drawn on the fly.
"""
import http.server
import json
import random
import sys
import time
import base64
import urllib.parse
import os

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
VIDEO = sys.argv[2] if len(sys.argv) > 2 else ''
HOST = 'http://127.0.0.1:%d' % PORT
rnd = random.Random(7)

WORDS_A = ['Noite', 'Cidade', 'Rio', 'Sombra', 'Horizonte', 'Ponte', 'Estrada', 'Mar', 'Fronteira', 'Ilha', 'Segredo', 'Tempestade',
           'Vento', 'Caminho', 'Jardim', 'Labirinto', 'Farol', 'Deserto', 'Montanha', 'Ecos']
WORDS_B = ['Perdida', 'do Norte', 'Silenciosa', 'de Vidro', 'Final', 'sem Fim', 'Proibida', 'Distante', 'de Fogo', 'Azul', 'Antiga',
           'Esquecida', 'Dourada', 'Invisível', 'do Sul']
LIVE_CATS = ['Abertos', 'Notícias', 'Esportes', 'Filmes e Séries', 'Infantil', 'Documentários', 'Música', 'Adultos']
VOD_CATS = ['Lançamentos', 'Ação', 'Comédia', 'Drama', 'Terror', 'Ficção Científica', 'Animação', 'Nacionais', 'Adultos']
SERIES_CATS = ['Em Alta', 'Drama', 'Comédia', 'Policial', 'Animes', 'Documentais']
COLORS = ['#e8505b', '#4f8cff', '#20c997', '#f9a826', '#9b5de5', '#00bbf9', '#f15bb5', '#43aa8b', '#577590', '#ff7f51']


def title(i):
    r = random.Random(i)
    return r.choice(WORDS_A) + ' ' + r.choice(WORDS_B)


def build():
    live, vod, series = [], [], []
    n = 1
    for ci, cat in enumerate(LIVE_CATS):
        for k in range(14 if ci < 7 else 3):
            name = ('Canal %s %d' % (cat.split()[0], k + 1)) + (' HD' if k % 3 == 0 else '')
            live.append({'num': n, 'name': name, 'stream_type': 'live', 'stream_id': 1000 + n, 'stream_icon': HOST + '/img/logo/%d.svg' % n,
                         'epg_channel_id': 'ch%d' % n, 'added': '1700000000', 'category_id': str(ci + 1), 'tv_archive': 0})
            n += 1
    m = 1
    for ci, cat in enumerate(VOD_CATS):
        for k in range(26 if ci < 8 else 4):
            vod.append({'num': m, 'name': title(m * 13) + ('' if m % 4 else ' (%d)' % (2010 + m % 15)), 'stream_type': 'movie',
                        'stream_id': 5000 + m, 'stream_icon': HOST + '/img/poster/%d.svg' % m, 'rating': str(round(5 + rnd.random() * 4.5, 1)),
                        'rating_5based': 0, 'added': str(1700000000 + m * 3600), 'category_id': str(ci + 1), 'container_extension': 'mp4'})
            m += 1
    s = 1
    for ci, cat in enumerate(SERIES_CATS):
        for k in range(18):
            series.append({'num': s, 'name': 'A ' + title(s * 31), 'series_id': 9000 + s, 'cover': HOST + '/img/poster/s%d.svg' % s,
                           'plot': 'Uma história sobre escolhas, amizades e um mistério que atravessa gerações.',
                           'genre': cat, 'releaseDate': '%d-03-01' % (2012 + s % 12), 'rating': str(round(6 + rnd.random() * 3.5, 1)),
                           'rating_5based': 0, 'category_id': str(ci + 1), 'backdrop_path': [HOST + '/img/back/%d.svg' % s]})
            s += 1
    return live, vod, series


LIVE, VOD, SERIES = build()


def svg(kind, key):
    r = random.Random(key)
    c1, c2 = r.choice(COLORS), r.choice(COLORS)
    if kind == 'logo':
        return ('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect rx="14" width="160" height="90" fill="%s"/>'
                '<text x="80" y="58" font-size="34" font-family="Arial" font-weight="bold" fill="#fff" text-anchor="middle">%s</text></svg>'
                % (c1, 'TV' + key[-2:]))
    w, h = (1280, 720) if kind == 'back' else (400, 600)
    shapes = ''.join('<circle cx="%d" cy="%d" r="%d" fill="#fff" opacity="%.2f"/>' % (r.randint(0, w), r.randint(0, h), r.randint(40, 220), r.random() * 0.18)
                     for _ in range(7))
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
            '<stop offset="0" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient></defs>'
            '<rect width="%d" height="%d" fill="url(#g)"/>%s</svg>' % (w, h, c1, c2, w, h, shapes))


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, body, ctype='application/json'):
        if isinstance(body, str):
            body = body.encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        if not os.environ.get('NOCORS') or ctype != 'application/json':   # NOCORS=1: like servers with no CORS header
            self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
        if u.path.startswith('/img/'):
            _, _, kind, key = u.path.split('/', 3)
            return self.send(200, svg(kind, key), 'image/svg+xml')
        if u.path.startswith(('/live/', '/movie/', '/series/')):
            if not VIDEO or not os.path.exists(VIDEO):
                return self.send(404, '{}')
            data = open(VIDEO, 'rb').read()
            rng = self.headers.get('Range', '')
            if rng.startswith('bytes='):
                a, _, b = rng[6:].partition('-')
                a = int(a or 0)
                b = int(b) if b else len(data) - 1
                part = data[a:b + 1]
                self.send_response(206)
                self.send_header('Content-Type', 'video/mp4')
                self.send_header('Accept-Ranges', 'bytes')
                self.send_header('Content-Range', 'bytes %d-%d/%d' % (a, a + len(part) - 1, len(data)))
                self.send_header('Content-Length', str(len(part)))
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(part)
                return
            return self.send(200, data, 'video/mp4')
        if u.path != '/player_api.php':
            return self.send(404, '{}')
        if q.get('username') != 'demo' or q.get('password') != 'demo':
            return self.send(200, json.dumps({'user_info': {'auth': 0}}))
        a = q.get('action')
        cat = q.get('category_id')
        if not a:
            return self.send(200, json.dumps({'user_info': {'auth': 1, 'status': 'Active', 'exp_date': str(int(time.time()) + 40 * 86400),
                                                            'max_connections': '1'}, 'server_info': {'url': '127.0.0.1'}}))
        if a == 'get_live_categories':
            return self.send(200, json.dumps([{'category_id': str(i + 1), 'category_name': c} for i, c in enumerate(LIVE_CATS)]))
        if a == 'get_vod_categories':
            return self.send(200, json.dumps([{'category_id': str(i + 1), 'category_name': c} for i, c in enumerate(VOD_CATS)]))
        if a == 'get_series_categories':
            return self.send(200, json.dumps([{'category_id': str(i + 1), 'category_name': c} for i, c in enumerate(SERIES_CATS)]))
        pick = lambda lst: [x for x in lst if not cat or x['category_id'] == cat]
        if a == 'get_live_streams':
            return self.send(200, json.dumps(pick(LIVE)))
        if a == 'get_vod_streams':
            return self.send(200, json.dumps(pick(VOD)))
        if a == 'get_series':
            return self.send(200, json.dumps(pick(SERIES)))
        if a == 'get_vod_info':
            i = int(q.get('vod_id', 5001)) - 5000
            return self.send(200, json.dumps({'info': {
                'plot': 'Quando um segredo antigo vem à tona, uma família precisa decidir até onde irá para proteger quem ama. '
                        'Uma jornada intensa por cidades, estradas e memórias.',
                'genre': 'Drama, Suspense', 'director': 'Ana Ribeiro', 'cast': 'João Lima, Marta Souza, Pedro Alves, Clara Nunes',
                'releasedate': '%d-05-10' % (2010 + i % 15), 'duration_secs': 5400 + i * 60, 'rating': '7.%d' % (i % 10),
                'backdrop_path': [HOST + '/img/back/m%d.svg' % i], 'movie_image': HOST + '/img/poster/%d.svg' % i},
                'movie_data': {'stream_id': 5000 + i, 'container_extension': 'mp4'}}))
        if a == 'get_series_info':
            i = int(q.get('series_id', 9001)) - 9000
            eps = {}
            for season in range(1, 2 + i % 3):
                eps[str(season)] = [{'id': str(70000 + i * 100 + season * 20 + e), 'episode_num': e, 'title': 'Capítulo %d' % e,
                                     'container_extension': 'mp4', 'info': {'duration_secs': 2700, 'plot': 'Episódio %d.' % e,
                                                                             'movie_image': HOST + '/img/back/e%d-%d-%d.svg' % (i, season, e)}}
                                    for e in range(1, 9)]
            return self.send(200, json.dumps({'info': {'name': 'Série', 'plot': 'Uma história sobre escolhas, amizades e um mistério '
                                                       'que atravessa gerações, contada ao longo de temporadas cheias de reviravoltas.',
                                                       'genre': 'Drama', 'cast': 'Elenco A, Elenco B, Elenco C', 'releaseDate': '2019-01-01',
                                                       'rating': '8.4', 'backdrop_path': [HOST + '/img/back/%d.svg' % i]},
                                              'episodes': eps}))
        if a == 'get_short_epg':
            now = int(time.time())
            start = now - now % 3600 - 1200
            def prog(t, s, e):
                return {'title': base64.b64encode(t.encode()).decode(), 'description': base64.b64encode(('Programa ao vivo: ' + t).encode()).decode(),
                        'start_timestamp': str(s), 'stop_timestamp': str(e)}
            return self.send(200, json.dumps({'epg_listings': [prog('Jornal da Tarde', start, start + 3600),
                                                               prog('Futebol: Rodada Final', start + 3600, start + 7200)]}))
        return self.send(200, '[]')


if __name__ == '__main__':
    print('Mock Xtream on', HOST)
    http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
