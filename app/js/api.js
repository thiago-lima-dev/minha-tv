/*
 * The list's server, Xtream Codes style: player_api.php answers in JSON with the categories, the channels, films and
 * series (with posters, plots, seasons) and the programme guide; the videos come from /live, /movie and /series.
 * Answers are kept in memory for the session, so going back and forth costs nothing.
 */
'use strict';

var Api = (function () {
  var cache = {};

  /**
   * What was typed at login, tidied: "8yca8t.live" -> "http://8yca8t.live". A full list link
   * (http://host/get.php?username=U&password=P&...) gives the server, the user and the password at once.
   */
  function parseLogin(server, user, pass) {
    server = String(server || '').trim();
    var m = server.match(/^(https?:\/\/[^\/?#]+)\/get\.php\?(.*)$/i);
    if (m) {
      var q = {};
      m[2].split('&').forEach(function (kv) {
        var i = kv.indexOf('=');
        if (i > 0) q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
      });
      return {server: m[1], user: q.username || user, pass: q.password || pass};
    }
    // "http://" is already in the field: "http://http://host" (typed again) becomes "http://host"; spaces go.
    server = server.replace(/\s+/g, '').replace(/^(https?:\/\/)+(https?:\/\/)/i, '$2');
    if (!/^https?:\/\//i.test(server)) server = 'http://' + server;
    return {server: server.replace(/\/+$/, ''), user: String(user || '').trim(), pass: String(pass || '').trim()};
  }

  function account() { return Store.account; }

  function host(url) { var m = String(url).match(/^(https?:\/\/[^\/?#]+)/i); return m ? m[1] : url; }

  function base() {
    var a = account();
    return a.server + '/player_api.php?username=' + encodeURIComponent(a.user) + '&password=' + encodeURIComponent(a.pass);
  }

  /**
   * GET url as JSON. Straight from the page first; where the TV refuses the answer (status 0: the server sends no CORS
   * header, which many list servers don't), through the app's own background service (service/proxy.js), which
   * fetches it outside the page. Once the service was needed it is used straight away.
   */
  var PROXY = 'http://127.0.0.1:8095';
  var viaService = Store.setting('viaService') === true;

  function request(url, done, timeout) {
    if (viaService) { proxied(url, done, timeout); return; }
    raw(url, function (err, body, status) {
      if (status === 0) {
        proxied(url, function (err2, body2) {
          if (!err2) { viaService = true; Store.setSetting('viaService', true); }
          done(err2 ? new Error('sem resposta de ' + host(url) + ' (' + err2.message + ')') : null, body2);
        }, timeout);
        return;
      }
      done(err, body);
    }, timeout);
  }

  function raw(url, done, timeout) {
    var x = new XMLHttpRequest(), over = false;
    x.open('GET', url, true);
    x.timeout = timeout || 30000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4 || over) return;
      over = true;
      if (x.status === 0) { done(new Error('sem resposta'), null, 0); return; }
      if (x.status < 200 || x.status >= 300) { done(new Error('HTTP ' + x.status + ' de ' + host(url)), null, x.status); return; }
      var body;
      try { body = JSON.parse(x.responseText); } catch (e) { done(new Error('resposta inválida de ' + host(url)), null, x.status); return; }
      done(null, body, x.status);
    };
    x.ontimeout = function () { if (!over) { over = true; done(new Error('o servidor demorou demais'), null, -1); } };
    x.onerror = function () { if (!over) { over = true; done(new Error('sem resposta'), null, 0); } };
    x.send();
  }

  function proxied(url, done, timeout) {
    startService(function (ok) {
      if (!ok) { done(new Error('o serviço do app não iniciou')); return; }
      raw(PROXY + '/get?u=' + encodeURIComponent(url), function (err, body, status) {
        if (status === 502) err = new Error('servidor ' + host(url) + ' não respondeu');
        done(err, body);
      }, timeout);
    });
  }

  /** Makes sure the background service answers on 127.0.0.1:8095, launching it if needed (TV only). */
  var serviceUp = false, starting = null;
  function startService(done) {
    if (serviceUp) { done(true); return; }
    if (starting) { starting.push(done); return; }
    starting = [done];
    function finish(ok) { serviceUp = ok; var w = starting; starting = null; w.forEach(function (cb) { cb(ok); }); }
    var tries = 0;
    function ping() {
      var x = new XMLHttpRequest();
      x.open('GET', PROXY + '/ping', true);
      x.timeout = 1500;
      x.onreadystatechange = function () {
        if (x.readyState !== 4) return;
        if (x.status === 200) { finish(true); return; }
        if (++tries > 25) { finish(false); return; }
        if (tries === 1) launch();
        setTimeout(ping, 400);
      };
      x.send();
    }
    function launch() {
      if (!TIZEN) return;
      try {
        var pkg = window.tizen.application.getCurrentApplication().appInfo.packageId;
        window.tizen.application.launchAppControl(
          new window.tizen.ApplicationControl('http://tizen.org/appcontrol/operation/service'),
          pkg + '.Proxy', function () {}, function (e) { console.error('service', e && e.message); });
      } catch (e) { console.error('service', e && e.message); }
    }
    ping();
  }

  /** call('get_live_categories', {}, cb): memoised per action and parameters. */
  function call(action, params, done) {
    var url = base() + (action ? '&action=' + action : '');
    Object.keys(params || {}).forEach(function (k) { url += '&' + k + '=' + encodeURIComponent(params[k]); });
    if (cache[url]) {
      if (cache[url].body) { var b = cache[url].body; setTimeout(function () { done(null, b); }, 0); }
      else cache[url].waiting.push(done);
      return;
    }
    var entry = cache[url] = {waiting: [done]};
    request(url, function (err, body) {
      var waiting = entry.waiting;
      if (err || body === null) delete cache[url]; else entry.body = body;
      waiting.forEach(function (cb) { cb(err, body); });
    });
  }

  var ADULT = /(adult|adulto|xxx|\+ ?18|18 ?\+|porn|sexy|hot ?club|erotic)/i;

  function categories(kind, done) {
    var action = {live: 'get_live_categories', movie: 'get_vod_categories', series: 'get_series_categories'}[kind];
    call(action, {}, function (err, list) {
      if (err) return done(err);
      list = (Array.isArray(list) ? list : []).map(function (c) {
        return {id: String(c.category_id), name: cleanName(c.category_name)};
      });
      if (Store.setting('hideAdult')) list = list.filter(function (c) { return !ADULT.test(c.name); });
      done(null, list);
    });
  }

  /** The items of one category (or of all, categoryId null), in one shape for the three kinds. */
  function items(kind, categoryId, done) {
    var action = {live: 'get_live_streams', movie: 'get_vod_streams', series: 'get_series'}[kind];
    call(action, categoryId ? {category_id: categoryId} : {}, function (err, list) {
      if (err) return done(err);
      done(null, (Array.isArray(list) ? list : []).map(function (s) { return shape(kind, s); })
        .filter(function (s) { return !(Store.setting('hideAdult') && ADULT.test(s.name + ' ' + (s.categoryName || ''))); }));
    });
  }

  function shape(kind, s) {
    if (kind === 'series') {
      return {kind: kind, id: String(s.series_id), name: cleanName(s.name), image: s.cover || '', rating: num(s.rating_5based) * 2 || num(s.rating),
        year: year(s.releaseDate || s.release_date), plot: s.plot || '', genre: s.genre || '', categoryId: String(s.category_id),
        backdrop: (s.backdrop_path && s.backdrop_path[0]) || ''};
    }
    return {kind: kind, id: String(s.stream_id), name: cleanName(s.name), image: s.stream_icon || '', num: s.num,
      rating: kind === 'movie' ? (num(s.rating_5based) * 2 || num(s.rating)) : 0, ext: s.container_extension || 'mp4',
      categoryId: String(s.category_id), epgId: s.epg_channel_id || '', archive: !!+s.tv_archive, added: +s.added || 0};
  }

  function num(v) { v = parseFloat(v); return isNaN(v) ? 0 : v; }
  function year(d) { var m = String(d || '').match(/(19|20)\d\d/); return m ? m[0] : ''; }

  function movieInfo(id, done) {
    call('get_vod_info', {vod_id: id}, function (err, body) {
      if (err) return done(err);
      var i = (body && body.info) || {}, d = (body && body.movie_data) || {};
      done(null, {
        plot: i.plot || i.description || '', genre: i.genre || '', director: i.director || '', cast: i.cast || i.actors || '',
        year: year(i.releasedate || i.release_date), duration: +i.duration_secs || 0, rating: num(i.rating),
        backdrop: (i.backdrop_path && i.backdrop_path[0]) || '', image: i.movie_image || i.cover_big || '',
        ext: d.container_extension || ''
      });
    });
  }

  function seriesInfo(id, done) {
    call('get_series_info', {series_id: id}, function (err, body) {
      if (err) return done(err);
      var i = (body && body.info) || {}, eps = (body && body.episodes) || {}, seasons = [];
      Object.keys(eps).sort(function (a, b) { return a - b; }).forEach(function (n) {
        var list = (eps[n] || []).map(function (e) {
          var ei = e.info || {};
          return {id: String(e.id), num: +e.episode_num || 0, season: +n, title: cleanName(e.title), ext: e.container_extension || 'mp4',
            plot: ei.plot || '', duration: +ei.duration_secs || 0, image: ei.movie_image || ''};
        }).sort(function (a, b) { return a.num - b.num; });
        if (list.length) seasons.push({num: +n, episodes: list});
      });
      done(null, {
        plot: i.plot || '', genre: i.genre || '', cast: i.cast || '', year: year(i.releaseDate || i.release_date),
        rating: num(i.rating_5based) * 2 || num(i.rating), backdrop: (i.backdrop_path && i.backdrop_path[0]) || '',
        image: i.cover || '', seasons: seasons
      });
    });
  }

  /** Now and next on a channel: [{title, start: Date, end: Date}] (not memoised: it moves on). */
  function epg(streamId, done) {
    request(base() + '&action=get_short_epg&stream_id=' + encodeURIComponent(streamId) + '&limit=3', function (err, body) {
      if (err) return done(err);
      var now = Date.now();
      var list = ((body && body.epg_listings) || []).map(function (p) {
        return {title: b64(p.title), desc: b64(p.description), start: new Date(+p.start_timestamp * 1000), end: new Date(+p.stop_timestamp * 1000)};
      }).filter(function (p) { return p.end.getTime() > now; });
      done(null, list);
    }, 12000);
  }

  function streamUrl(item, episode) {
    var a = account(), root = a.server + '/';
    var up = encodeURIComponent(a.user) + '/' + encodeURIComponent(a.pass) + '/';
    if (item.kind === 'live') return root + 'live/' + up + item.id + '.' + (Store.setting('liveFormat') === 'hls' ? 'm3u8' : 'ts');
    if (item.kind === 'movie') return root + 'movie/' + up + item.id + '.' + (item.ext || 'mp4');
    return root + 'series/' + up + episode.id + '.' + (episode.ext || 'mp4');
  }

  /** Checks the account: done(null, {expires: Date|null, maxConnections, status}) or done(Error). */
  function login(acc, done) {
    var url = acc.server + '/player_api.php?username=' + encodeURIComponent(acc.user) + '&password=' + encodeURIComponent(acc.pass);
    request(url, function (err, body) {
      if (err) return done(err);
      var u = body && body.user_info;
      if (!u || String(u.auth) === '0') return done(new Error('usuário ou senha não aceitos pelo servidor'));
      done(null, {status: u.status || '', expires: +u.exp_date ? new Date(+u.exp_date * 1000) : null,
        maxConnections: +u.max_connections || 0});
    }, 20000);
  }

  return {
    parseLogin: parseLogin, login: login, categories: categories, items: items, movieInfo: movieInfo,
    seriesInfo: seriesInfo, epg: epg, streamUrl: streamUrl,
    reset: function () { cache = {}; }
  };
})();
