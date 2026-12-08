/*
 * Minha TV's background service (a Tizen web service, Node.js): fetches the list server's answers for the app.
 *
 * The TV's web engine applies CORS to the app's own requests, and many list servers send no
 * Access-Control-Allow-Origin header, so their answers can't be read from the page. This service runs on the TV,
 * outside the page, and fetches http://127.0.0.1:8095/get?u=<address> for it, adding the header. It listens on the
 * TV's loopback only and fetches http(s) addresses only. ES5, as some TVs run Node 4.
 */
'use strict';

var http = require('http');
var https = require('https');
var urlm = require('url');

var PORT = 8095;
var server = null;

function cors(extra) {
  var h = {'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store'};
  for (var k in extra || {}) if (extra.hasOwnProperty(k)) h[k] = extra[k];
  return h;
}

function fetchUrl(target, res, hops) {
  var u = urlm.parse(target);
  var mod = u.protocol === 'https:' ? https : http;
  var req = mod.request({
    hostname: u.hostname, port: u.port, path: u.path, method: 'GET', rejectUnauthorized: false,
    headers: {'User-Agent': 'Mozilla/5.0 (SMART-TV; LINUX; Tizen) AppleWebKit/537.36 (KHTML, like Gecko) MinhaTV/1.0', 'Accept': '*/*'}
  }, function (up) {
    var loc = up.headers.location;
    if (up.statusCode >= 300 && up.statusCode < 400 && loc && hops < 5) {
      up.resume();
      fetchUrl(urlm.resolve(target, loc), res, hops + 1);
      return;
    }
    res.writeHead(up.statusCode, cors({'Content-Type': up.headers['content-type'] || 'application/octet-stream'}));
    up.pipe(res);
  });
  req.setTimeout(30000, function () { req.abort(); });
  req.on('error', function (e) {
    if (!res.headersSent) res.writeHead(502, cors({'Content-Type': 'text/plain'}));
    res.end('proxy: ' + (e && e.message));
  });
  req.end();
}

module.exports.onStart = function () {
  if (server) return;
  server = http.createServer(function (req, res) {
    var q = urlm.parse(req.url, true);
    if (q.pathname === '/ping') { res.writeHead(200, cors({'Content-Type': 'text/plain'})); res.end('ok'); return; }
    var target = q.query && q.query.u;
    if (q.pathname !== '/get' || !/^https?:\/\/[^\/]+/i.test(target || '')) {
      res.writeHead(400, cors({'Content-Type': 'text/plain'}));
      res.end('bad request');
      return;
    }
    fetchUrl(target, res, 0);
  });
  server.on('error', function () { server = null; });   // the port taken: an older copy still running serves instead
  server.listen(PORT, '127.0.0.1');
};

module.exports.onRequest = function () {};

module.exports.onStop = function () {
  if (server) { try { server.close(); } catch (e) {} }
  server = null;
};

module.exports.onExit = module.exports.onStop;
