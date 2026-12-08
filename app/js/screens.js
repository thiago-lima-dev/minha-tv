/*
 * The screens: login, home, live TV, films and series (catalogue, details, search), the players and the settings.
 */
'use strict';

var KIND_LABEL = {live: 'Ao Vivo', movie: 'Filmes', series: 'Séries'};

function screen(cls) {
  var root = el('div', 'screen ' + cls);
  return {root: root, focused: null};
}

function zone(parent, name, cls, links) {
  var z = el('div', 'zone ' + (cls || ''), parent);
  z.dataset.zone = name;
  Object.keys(links || {}).forEach(function (k) { z.dataset[k] = links[k]; });
  return z;
}

function button(parent, label, act, cls, ico) {
  var b = el('div', 'btn ' + (cls || ''), parent);
  if (ico) el('span', 'ico', b).innerHTML = icon(ico);
  el('span', 'lbl', b, label);
  return Nav.item(b, act);
}

function spinner(parent, text) {
  var s = el('div', 'loading', parent);
  el('div', 'spin', s);
  if (text) el('div', 'txt', s, text);
  return s;
}

function message(parent, text, cls) { return el('div', 'empty ' + (cls || ''), parent, text); }

function progressKey(kind, id) { return kind + ':' + id; }

// MARK: - Login

function LoginScreen(onDone) {
  var s = screen('login');
  var acc = Store.account || {};
  var box = el('div', 'login-box', s.root);
  el('div', 'brand', box, 'Minha TV');
  el('div', 'hint', box, 'Digite os dados da sua lista. Você pode colar o link completo (get.php?username=…) no campo do servidor.');
  var z = zone(box, 'form', 'start');
  function field(label, value, type) {
    var row = el('label', 'field f', z);
    el('span', 'flabel', row, label);
    var input = el('input', '', row);
    input.type = type || 'text';
    input.value = value || '';
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('autocapitalize', 'off');
    input.spellcheck = false;
    Nav.item(row, function () { input.focus(); }, function () { /* focus ring only; OK opens the keyboard */ });
    input.addEventListener('keydown', function (ev) {
      if (ev.keyCode === 13 || ev.keyCode === 65376) { input.blur(); Nav.move('down'); ev.stopPropagation(); ev.preventDefault(); }
      else if (ev.keyCode === 38 || ev.keyCode === 40 || ev.keyCode === 10009 || ev.keyCode === 65385) {
        input.blur();
        if (ev.keyCode === 38 || ev.keyCode === 40) Nav.move(ev.keyCode === 38 ? 'up' : 'down');
        ev.stopPropagation(); ev.preventDefault();
      }
    });
    return input;
  }
  var server = field('Servidor', acc.server || 'http://');
  var user = field('Usuário', acc.user);
  var pass = field('Senha', acc.pass, 'password');
  var status = el('div', 'status', box);
  button(z, 'Entrar', function () {
    var a = Api.parseLogin(server.value, user.value, pass.value);
    if (!/^https?:\/\/[^\/]+/.test(a.server) || !a.user || !a.pass) { status.textContent = 'Preencha o servidor, o usuário e a senha.'; return; }
    status.textContent = 'Conectando…';
    Api.login(a, function (err, info) {
      if (err) { status.textContent = 'Não deu certo: ' + err.message + '.'; return; }
      Store.account = a;
      Api.reset();
      status.textContent = '';
      onDone(info);
    });
  }, 'primary wide');
  s.onBack = function () { if (Store.account) { Nav.pop(); return true; } Nav.exitApp(); return true; };
  return s;
}

// MARK: - Home

function HomeScreen() {
  var s = screen('home');
  var head = el('div', 'head', s.root);
  el('div', 'brand', head, 'Minha TV');
  var right = el('div', 'head-right', head);
  var exp = el('div', 'expiry', right);
  var time = el('div', 'time', right);

  var tiles = zone(s.root, 'tiles', 'tiles start', {down: 'cont'});
  [['live', 'Ao Vivo', 'Canais e esportes'], ['movie', 'Filmes', 'Lançamentos e catálogo'],
    ['series', 'Séries', 'Temporadas e episódios']].forEach(function (t) {
    var tile = el('div', 'tile tile-' + t[0], tiles);
    el('div', 'tile-ico', tile).innerHTML = icon(t[0], 120);
    el('div', 'tile-name', tile, t[1]);
    el('div', 'tile-sub', tile, t[2]);
    Nav.item(tile, function () { Nav.push(t[0] === 'live' ? LiveScreen() : CatalogScreen(t[0])); });
  });

  var contWrap = el('div', 'row-wrap', s.root);
  var contTitle = el('div', 'row-title', contWrap, 'Continuar assistindo');
  var cont = zone(contWrap, 'cont', 'row', {up: 'tiles', down: 'tools'});
  cont.dataset.margin = '60';

  var tools = zone(s.root, 'tools', 'tools', {up: 'cont'});
  button(tools, 'Buscar', function () { Nav.push(SearchScreen('movie')); }, '', 'search');
  button(tools, 'Favoritos', function () { Nav.push(CatalogScreen('movie', 'fav')); }, '', 'star');
  button(tools, 'Ajustes', function () { Nav.push(SettingsScreen()); }, '', 'gear');

  function renderContinue() {
    clear(cont);
    var list = Store.continueList();
    contWrap.classList.toggle('hidden', !list.length);
    list.forEach(function (p) {
      var card = el('div', 'wide-card', cont);
      var pic = el('div', 'pic', card);
      img(p.image, '', pic);
      var bar = el('div', 'bar', pic);
      el('div', 'fill', bar).style.width = Math.min(100, p.dur ? p.pos / p.dur * 100 : 0) + '%';
      el('div', 'name', card, p.series ? p.series.name : p.title);
      var left = p.dur ? 'faltam ' + duration((p.dur - p.pos) / 1000) : '';
      el('div', 'sub', card, p.series ? 'T' + p.series.season + ' · E' + p.series.episode + (left ? ' · ' + left : '') : left.charAt(0).toUpperCase() + left.slice(1));
      Nav.item(card, function () {
        if (p.series) Nav.push(SeriesDetails({kind: 'series', id: p.series.id, name: p.series.name, image: p.series.cover}));
        else Nav.push(MovieDetails({kind: 'movie', id: p.id, name: p.title, image: p.image, ext: p.ext}));
      });
    });
    contTitle.textContent = 'Continuar assistindo';
  }

  function tick() { time.textContent = hhmm(new Date()); }
  tick();
  var timer = setInterval(tick, 10000);

  s.showExpiry = function (info) {
    if (info && info.expires) {
      var d = info.expires, days = Math.ceil((d - Date.now()) / 86400000);
      exp.textContent = 'Assinatura até ' + pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() + (days <= 7 ? ' · ' + days + ' dias' : '');
      exp.classList.toggle('warn', days <= 7);
    }
  };
  s.onShow = function () { Player.stop(); setBackdrop(null); renderContinue(); };
  s.onDestroy = function () { clearInterval(timer); };
  return s;
}

// The video's hole in the page: a rectangle in stage pixels, or null (all painted), or 'full' (nothing painted).
function setBackdrop(r) {
  var b = $('backdrop');
  b.classList.toggle('full', r === 'full');
  b.classList.toggle('none', !r);
  if (r && r !== 'full') {
    b.style.left = r.x + 'px'; b.style.top = r.y + 'px'; b.style.width = r.w + 'px'; b.style.height = r.h + 'px';
  }
}

// MARK: - Live TV

var PREVIEW = {x: 1196, y: 132, w: 652, h: 367};

function LiveScreen() {
  var s = screen('live');
  var cats = zone(s.root, 'cats', 'cats', {right: 'chans'});
  cats.dataset.margin = '120';
  var chans = zone(s.root, 'chans', 'chans start', {left: 'cats', right: 'side'});
  chans.dataset.margin = '160';
  var side = el('div', 'live-side', s.root);
  var frame = el('div', 'preview-frame', side);
  var previewMsg = el('div', 'preview-msg', frame);
  var info = el('div', 'live-info', side);
  var sideZone = zone(side, 'side', 'side-btns', {left: 'chans'});
  var list = [], category = null, focusedChannel = null, playingId = null;

  function selectCategory(c, btn) {
    if (category && category.id === c.id) return;
    category = c;
    Array.prototype.forEach.call(cats.querySelectorAll('.cat'), function (e) { e.classList.toggle('on', e === btn); });
    clear(chans);
    if (c.id === 'fav') { renderChannels(Store.favourites('live')); return; }
    var sp = spinner(chans, 'Carregando canais…');
    Api.items('live', c.id === 'all' ? null : c.id, function (err, items) {
      sp.remove();
      if (category !== c) return;
      if (err) { message(chans, 'Não foi possível carregar: ' + err.message); return; }
      renderChannels(items);
    });
  }

  function renderChannels(items) {
    list = items;
    clear(chans);
    if (!items.length) { message(chans, category.id === 'fav' ? 'Nenhum favorito ainda. Em um canal, vá para a direita e escolha Favoritar.' : 'Nenhum canal aqui.'); return; }
    var n = 0, CHUNK = 80;
    function more() {
      items.slice(n, n + CHUNK).forEach(function (c, i) {
        var row = el('div', 'chan', chans);
        el('div', 'num', row, String(n + i + 1));
        var logo = el('div', 'logo', row);
        img(c.image, '', logo);
        el('div', 'cname', row, c.name);
        if (Store.isFavourite('live', c.id)) el('div', 'star', row, 'star');
        row._channel = c;
        Nav.item(row, function () { watch(c); }, function () {
          focusedChannel = c;
          showInfo(c);
          if (n < items.length && chans.lastChild === row) more();
        });
      });
      n += CHUNK;
    }
    more();
    if (Nav.top === s && s.focused && s.focused.closest('[data-zone="chans"]') === null && s.focused.closest('[data-zone="cats"]') === null) Nav.focus(chans.querySelector('.chan'));
  }

  var loadEpg = debounce(function (c) {
    if (focusedChannel !== c) return;
    Api.epg(c.id, function (err, progs) {
      if (focusedChannel !== c) return;
      renderEpg(c, err ? [] : progs);
    });
  }, 350);

  var startPreview = debounce(function (c) {
    if (focusedChannel !== c || Nav.top !== s || !Store.setting('preview')) return;
    play(c, PREVIEW);
  }, 900);

  function play(c, rect) {
    if (playingId === c.id && Player.url) { Player.setRect(rect); return; }
    playingId = c.id;
    previewMsg.textContent = '';
    Player.open(Api.streamUrl(c), {
      rect: rect, live: true,
      onBuffering: function (b) { frame.classList.toggle('buffering', b); },
      onError: function (m) { previewMsg.textContent = 'Sem sinal: ' + m; playingId = null; }
    });
  }

  function showInfo(c) {
    clear(info);
    el('div', 'iname', info, c.name);
    el('div', 'epg-now muted', info, 'Carregando programação…');
    clear(sideZone);
    button(sideZone, 'Assistir', function () { watch(c); }, 'primary', 'play');
    var fav = button(sideZone, Store.isFavourite('live', c.id) ? 'Favorito' : 'Favoritar', function () {
      var on = Store.toggleFavourite('live', c.id, c);
      fav.querySelector('.lbl').textContent = on ? 'Favorito' : 'Favoritar';
      fav.classList.toggle('on', on);
      var row = Array.prototype.filter.call(chans.querySelectorAll('.chan'), function (r) { return r._channel === c; })[0];
      if (row) { var st = row.querySelector('.star'); if (on && !st) el('div', 'star', row, 'star'); if (!on && st) st.remove(); }
      toast(on ? 'Adicionado aos favoritos' : 'Removido dos favoritos');
    }, Store.isFavourite('live', c.id) ? 'on' : '', 'star');
    loadEpg(c);
    if (Store.setting('preview')) startPreview(c);
  }

  function renderEpg(c, progs) {
    clear(info);
    el('div', 'iname', info, c.name);
    if (!progs.length) { el('div', 'epg-now muted', info, 'Sem programação disponível para este canal.'); return; }
    var now = progs[0], pct = Math.max(0, Math.min(100, (Date.now() - now.start) / (now.end - now.start) * 100));
    var n = el('div', 'epg-now', info);
    el('span', 'tag', n, 'AGORA');
    el('span', 'ptitle', n, now.title);
    el('div', 'ptime', info, hhmm(now.start) + ' – ' + hhmm(now.end));
    el('div', 'fill', el('div', 'bar', info)).style.width = pct + '%';
    if (now.desc) el('div', 'pdesc', info, now.desc);
    if (progs[1]) {
      var nx = el('div', 'epg-next', info);
      el('span', 'tag dim', nx, hhmm(progs[1].start));
      el('span', 'ptitle', nx, progs[1].title);
    }
  }

  function watch(c) {
    Store.lastChannel = {id: c.id, category: category && category.id};
    var idx = list.indexOf(c);
    Nav.push(LivePlayer(list, idx < 0 ? 0 : idx, function (now) {
      // Back from full screen: that channel focused, in the preview.
      var row = Array.prototype.filter.call(chans.querySelectorAll('.chan'), function (r) { return r._channel === now; })[0];
      if (row) { if (s.focused) s.focused.classList.remove('focus'); s.focused = row; }
      playingId = now.id;
    }));
  }

  s.onShow = function () {
    setBackdrop(Store.setting('preview') ? PREVIEW : null);
    frame.classList.toggle('off', !Store.setting('preview'));
    if (!Store.setting('preview')) { Player.stop(); playingId = null; }
    else if (playingId && Player.url) Player.setRect(PREVIEW);
  };
  s.onPause = function () { Player.stop(); playingId = null; };
  s.onResume = function () { if (focusedChannel && Store.setting('preview')) startPreview(focusedChannel); };
  s.onDestroy = function () { Player.stop(); };
  s.onKey = function (k) {
    if ((k === 'chup' || k === 'chdown') && list.length) {
      var rows = chans.querySelectorAll('.chan'), i = Array.prototype.indexOf.call(rows, s.focused);
      if (i >= 0) Nav.focus(rows[Math.max(0, Math.min(rows.length - 1, i + (k === 'chup' ? -1 : 1)))]);
      return true;
    }
    return false;
  };

  // Categories: favourites and everything first.
  var sp = spinner(cats);
  Api.categories('live', function (err, list_) {
    sp.remove();
    if (err) { message(cats, 'Erro: ' + err.message); return; }
    var all = [{id: 'fav', name: '★ Favoritos'}, {id: 'all', name: 'Todos os canais'}].concat(list_);
    var last = Store.lastChannel, start = null;
    all.forEach(function (c) {
      var b = el('div', 'cat', cats, c.name);
      Nav.item(b, function () { selectCategory(c, b); Nav.move('right'); }, function () { selectCategory(c, b); });
      if (last && last.category === c.id) start = b;
    });
    var first = start || cats.querySelectorAll('.cat')[Store.favourites('live').length ? 0 : 1];
    cats._last = first;
    Nav.focus(first);
  });
  return s;
}

function LivePlayer(list, index, onLeave) {
  var s = screen('player live-player');
  var banner = el('div', 'banner hidden', s.root);
  var spin = el('div', 'center-spin hidden', s.root);
  el('div', 'spin', spin);
  var err = el('div', 'center-msg hidden', s.root);
  var hideTimer = null, digits = '', digitTimer = null;

  function current() { return list[index]; }

  function start() {
    var c = current();
    err.classList.add('hidden');
    Store.lastChannel = {id: c.id, category: Store.lastChannel && Store.lastChannel.category};
    Player.open(Api.streamUrl(c), {
      rect: Player.FULL, live: true,
      onBuffering: function (b) { spin.classList.toggle('hidden', !b); },
      onError: function (m) { spin.classList.add('hidden'); err.textContent = 'Sem sinal neste canal (' + m + ').'; err.classList.remove('hidden'); }
    });
    showBanner();
  }

  function showBanner() {
    var c = current();
    clear(banner);
    var l = el('div', 'blogo', banner);
    img(c.image, '', l);
    var t = el('div', 'btext', banner);
    el('div', 'bname', t, (index + 1) + '  ' + c.name);
    var now = el('div', 'bnow muted', t, '');
    var bar = el('div', 'bar', t);
    var fill = el('div', 'fill', bar);
    bar.style.visibility = 'hidden';
    el('div', 'bclock', banner, hhmm(new Date()));
    banner.classList.remove('hidden');
    Api.epg(c.id, function (e, progs) {
      if (current() !== c || e || !progs.length) return;
      now.textContent = progs[0].title + '  ·  ' + hhmm(progs[0].start) + '–' + hhmm(progs[0].end) + (progs[1] ? '   ›  ' + hhmm(progs[1].start) + ' ' + progs[1].title : '');
      now.classList.remove('muted');
      fill.style.width = Math.max(0, Math.min(100, (Date.now() - progs[0].start) / (progs[0].end - progs[0].start) * 100)) + '%';
      bar.style.visibility = '';
    });
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () { banner.classList.add('hidden'); }, 5000);
  }

  function zap(d) { index = (index + d + list.length) % list.length; start(); }

  s.onShow = function () { setBackdrop('full'); start(); };
  s.onPause = function () { Player.stop(); };
  s.onResume = function () { start(); };
  s.onKey = function (k, ev) {
    if (k === 'up' || k === 'chup') { zap(-1); return true; }
    if (k === 'down' || k === 'chdown') { zap(1); return true; }
    if (k === 'ok' || k === 'info' || k === 'left' || k === 'right') { showBanner(); return true; }
    if (k === 'digit') {
      digits += String(ev.keyCode - 48);
      clearTimeout(digitTimer);
      toast('Canal ' + digits, 1500);
      digitTimer = setTimeout(function () {
        var n = parseInt(digits, 10) - 1;
        digits = '';
        if (n >= 0 && n < list.length) { index = n; start(); }
      }, 1300);
      return true;
    }
    return false;
  };
  s.onBack = function () { clearTimeout(hideTimer); onLeave(current()); Nav.pop(); return true; };
  return s;
}

// MARK: - Films and series: the catalogue

function CatalogScreen(kind, startCategory) {
  var s = screen('catalog');
  var side = el('div', 'cat-side', s.root);
  el('div', 'side-title', side, KIND_LABEL[kind]);
  var tabs = zone(side, 'kinds', 'kinds', {down: 'cats', right: 'grid'});
  var cats = zone(side, 'cats', 'cats', {right: 'grid', up: 'kinds'});
  cats.dataset.margin = '120';
  var main = el('div', 'cat-main', s.root);
  var title = el('div', 'grid-title', main);
  var grid = zone(main, 'grid', 'grid start', {left: 'cats'});
  grid.dataset.margin = '80';
  var category = null;

  button(tabs, 'Buscar', function () { Nav.push(SearchScreen(kind)); }, 'small', 'search');
  button(tabs, kind === 'movie' ? 'Séries' : 'Filmes', function () { Nav.replace(CatalogScreen(kind === 'movie' ? 'series' : 'movie')); }, 'small', kind === 'movie' ? 'series' : 'movie');

  function selectCategory(c, b) {
    if (category && category.id === c.id && grid.childNodes.length) return;
    category = c;
    Array.prototype.forEach.call(cats.querySelectorAll('.cat'), function (e) { e.classList.toggle('on', e === b); });
    title.textContent = c.name;
    clear(grid);
    grid.scrollTop = 0;
    if (c.id === 'fav') { renderGrid(Store.favourites(kind)); return; }
    if (c.id === 'cont') {
      renderGrid(Store.continueList().filter(function (p) { return kind === 'series' ? !!p.series : !p.series; }).map(function (p) {
        return p.series ? {kind: 'series', id: p.series.id, name: p.series.name, image: p.series.cover} : {kind: 'movie', id: p.id, name: p.title, image: p.image, ext: p.ext};
      }));
      return;
    }
    var sp = spinner(grid, 'Carregando…');
    Api.items(kind, c.id === 'all' ? null : c.id, function (err, items) {
      sp.remove();
      if (category !== c) return;
      if (err) { message(grid, 'Não foi possível carregar: ' + err.message); return; }
      if (c.id === 'all') items = items.slice().sort(function (a, b) { return (b.added || 0) - (a.added || 0); });
      renderGrid(items);
    });
  }

  function renderGrid(items) {
    clear(grid);
    if (!items.length) {
      message(grid, category.id === 'fav' ? 'Nenhum favorito ainda. Na página de um título, escolha Favoritar.'
        : category.id === 'cont' ? 'Nada em andamento. O que você começar a assistir aparece aqui.' : 'Nada por aqui.');
      return;
    }
    gridOf(grid, items, function (it) { openDetails(it); });
  }

  s.onShow = function () { Player.stop(); setBackdrop(null); };

  var sp = spinner(cats);
  Api.categories(kind, function (err, list) {
    sp.remove();
    if (err) { message(cats, 'Erro: ' + err.message); return; }
    var all = [{id: 'cont', name: '▶ Continuar'}, {id: 'fav', name: '★ Favoritos'}, {id: 'all', name: 'Todos (recentes)'}].concat(list);
    var first = null;
    all.forEach(function (c) {
      var b = el('div', 'cat', cats, c.name);
      Nav.item(b, function () { selectCategory(c, b); Nav.move('right'); }, function () { selectCategory(c, b); });
      if ((startCategory || 'all') === c.id) first = b;
    });
    cats._last = first;
    Nav.focus(first);
  });
  return s;
}

/** Poster cards in a grid zone, rendered 60 at a time as focus nears the end. */
function gridOf(grid, items, onOpen) {
  var n = 0, CHUNK = 60;
  function more() {
    items.slice(n, n + CHUNK).forEach(function (it) {
      var card = el('div', 'poster', grid);
      var pic = el('div', 'pic', card);
      el('div', 'ph', pic, it.name.slice(0, 1));
      img(it.image, '', pic);
      if (it.rating) el('div', 'rate', pic, '★ ' + it.rating.toFixed(1).replace('.', ','));
      if (it.kind === 'movie') {
        var p = Store.progress(progressKey('movie', it.id));
        if (p && p.dur) el('div', 'fill', el('div', 'bar', pic)).style.width = Math.min(100, p.pos / p.dur * 100) + '%';
      }
      el('div', 'name', card, it.name);
      Nav.item(card, function () { onOpen(it); }, function () {
        var cards = grid.querySelectorAll('.poster');
        if (n < items.length && Array.prototype.indexOf.call(cards, card) > cards.length - 14) more();
      });
    });
    n += CHUNK;
  }
  more();
}

function openDetails(it) { Nav.push(it.kind === 'series' ? SeriesDetails(it) : MovieDetails(it)); }

// MARK: - Details

function detailsFrame(s, it) {
  var bg = el('div', 'details-bg', s.root);
  var shade = el('div', 'details-shade', s.root);
  var body = el('div', 'details', s.root);
  var poster = el('div', 'dposter', body);
  el('div', 'ph', poster, it.name.slice(0, 1));
  img(it.image, '', poster);
  var col = el('div', 'dcol', body);
  el('div', 'dtitle', col, it.name);
  var meta = el('div', 'dmeta', col);
  var plot = el('div', 'dplot', col);
  var extra = el('div', 'dextra', col);
  var actions = zone(col, 'actions', 'actions start', {down: 'seasons'});
  return {bg: bg, shade: shade, meta: meta, plot: plot, extra: extra, actions: actions, col: col, poster: poster,
    setBackdrop: function (url) { if (url) { var i = new Image(); i.onload = function () { bg.style.backgroundImage = 'url("' + url + '")'; bg.classList.add('on'); }; i.src = url; } }};
}

function metaLine(meta, info) {
  clear(meta);
  if (info.rating) el('span', 'm rate', meta, '★ ' + (+info.rating).toFixed(1).replace('.', ','));
  if (info.year) el('span', 'm', meta, info.year);
  if (info.duration) el('span', 'm', meta, duration(info.duration));
  if (info.genre) el('span', 'm', meta, info.genre);
}

function MovieDetails(it) {
  var s = screen('details-screen');
  var d = detailsFrame(s, it);
  var info = null;
  var key = progressKey('movie', it.id);
  metaLine(d.meta, it);
  d.plot.textContent = 'Carregando…';

  function renderActions() {
    clear(d.actions);
    var p = Store.progress(key);
    if (p && p.pos > 60000 && !(p.dur && p.pos > p.dur * 0.94)) {
      button(d.actions, 'Continuar de ' + clock(p.pos), function () { play(p.pos); }, 'primary', 'play');
      button(d.actions, 'Do início', function () { play(0); }, '', 'restart');
    } else {
      button(d.actions, 'Assistir', function () { play(0); }, 'primary', 'play');
    }
    var on = Store.isFavourite('movie', it.id);
    var fav = button(d.actions, on ? 'Favorito' : 'Favoritar', function () {
      var now = Store.toggleFavourite('movie', it.id, {kind: 'movie', id: it.id, name: it.name, image: it.image, ext: it.ext, rating: it.rating});
      fav.querySelector('.lbl').textContent = now ? 'Favorito' : 'Favoritar';
      fav.classList.toggle('on', now);
    }, on ? 'on' : '', 'star');
  }

  function play(start) {
    var ext = (info && info.ext) || it.ext || 'mp4';
    var item = {kind: 'movie', id: it.id, ext: ext};
    Nav.push(VodPlayer({
      url: Api.streamUrl(item), title: it.name, start: start, key: key,
      entry: {kind: 'movie', id: it.id, title: it.name, image: it.image, ext: ext}
    }));
  }

  s.onShow = function () { Player.stop(); setBackdrop(null); renderActions(); if (s.focused && !document.contains(s.focused)) s.focused = null; };
  Api.movieInfo(it.id, function (err, i) {
    if (err) { d.plot.textContent = 'Sem detalhes (' + err.message + ').'; return; }
    info = i;
    metaLine(d.meta, {rating: i.rating || it.rating, year: i.year, duration: i.duration, genre: i.genre});
    d.plot.textContent = i.plot || 'Sem sinopse.';
    clear(d.extra);
    if (i.director) el('div', '', d.extra, 'Direção: ' + i.director);
    if (i.cast) el('div', '', d.extra, 'Elenco: ' + i.cast);
    d.setBackdrop(i.backdrop || i.image);
  });
  renderActions();
  return s;
}

function SeriesDetails(it) {
  var s = screen('details-screen series');
  var d = detailsFrame(s, it);
  var seasonsZone = zone(d.col, 'seasons', 'seasons', {up: 'actions', down: 'eps'});
  var eps = zone(s.root, 'eps', 'eps', {up: 'seasons'});
  eps.dataset.margin = '80';
  var info = null, season = null;
  metaLine(d.meta, it);
  d.plot.textContent = 'Carregando…';

  function epKey(e) { return progressKey('episode', e.id); }

  /** Where to pick up: the last episode touched (or the one after it, if it was finished). */
  function resumePoint() {
    if (!info) return null;
    var all = [];
    info.seasons.forEach(function (se) { se.episodes.forEach(function (e) { all.push(e); }); });
    var best = null, bestAt = 0;
    all.forEach(function (e, i) { var p = Store.progress(epKey(e)); if (p && p.at > bestAt) { bestAt = p.at; best = {i: i, p: p}; } });
    if (!best) return all.length ? {ep: all[0], pos: 0, fresh: true} : null;
    var done = best.p.dur && best.p.pos > best.p.dur * 0.94;
    if (done) return all[best.i + 1] ? {ep: all[best.i + 1], pos: 0} : null;
    return {ep: all[best.i], pos: best.p.pos};
  }

  function renderActions() {
    clear(d.actions);
    var r = resumePoint();
    if (r) {
      var label = r.fresh ? 'Assistir T' + r.ep.season + 'E' + r.ep.num : (r.pos ? 'Continuar ' : 'Assistir ') + 'T' + r.ep.season + 'E' + r.ep.num + (r.pos ? ' de ' + clock(r.pos) : '');
      button(d.actions, label, function () { play(r.ep, r.pos); }, 'primary', 'play');
    }
    var on = Store.isFavourite('series', it.id);
    var fav = button(d.actions, on ? 'Favorito' : 'Favoritar', function () {
      var now = Store.toggleFavourite('series', it.id, {kind: 'series', id: it.id, name: it.name, image: it.image, rating: it.rating});
      fav.querySelector('.lbl').textContent = now ? 'Favorito' : 'Favoritar';
      fav.classList.toggle('on', now);
    }, on ? 'on' : '', 'star');
  }

  function renderSeasons() {
    clear(seasonsZone);
    info.seasons.forEach(function (se) {
      var b = el('div', 'season', seasonsZone, 'Temporada ' + se.num);
      Nav.item(b, function () { showSeason(se, b); Nav.move('down'); }, function () { showSeason(se, b); });
      if (season === se) b.classList.add('on');
    });
  }

  function showSeason(se, b) {
    if (season === se && eps.childNodes.length) return;
    season = se;
    Array.prototype.forEach.call(seasonsZone.querySelectorAll('.season'), function (e) { e.classList.toggle('on', e === b); });
    clear(eps);
    eps.scrollLeft = 0;
    se.episodes.forEach(function (e) {
      var card = el('div', 'ep', eps);
      var pic = el('div', 'pic', card);
      el('div', 'ph', pic, 'E' + e.num);
      img(e.image || it.image, '', pic);
      var p = Store.progress(epKey(e));
      if (p && p.dur) el('div', 'fill', el('div', 'bar', pic)).style.width = Math.min(100, p.pos / p.dur * 100) + '%';
      if (Store.watched(epKey(e))) el('div', 'seen', pic, '✓ Visto');
      el('div', 'name', card, e.num + '. ' + e.title.replace(new RegExp('^' + it.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[-–:]?\\s*', 'i'), ''));
      el('div', 'sub', card, e.duration ? duration(e.duration) : '');
      Nav.item(card, function () { var pp = Store.progress(epKey(e)); play(e, pp && !Store.watched(epKey(e)) ? pp.pos : 0); });
    });
  }

  function play(e, start) {
    var all = [];
    info.seasons.forEach(function (se) { se.episodes.forEach(function (x) { all.push(x); }); });
    var i = all.indexOf(e);
    Nav.push(VodPlayer({
      url: Api.streamUrl({kind: 'series'}, e), title: it.name, subtitle: 'T' + e.season + ' · E' + e.num + ' · ' + e.title,
      start: start, key: epKey(e),
      entry: {kind: 'episode', id: e.id, title: e.title, image: e.image || it.image, ext: e.ext,
        series: {id: it.id, name: it.name, cover: it.image, season: e.season, episode: e.num}},
      next: all[i + 1] ? function () { play(all[i + 1], 0); return true; } : null,
      nextLabel: all[i + 1] ? 'T' + all[i + 1].season + 'E' + all[i + 1].num + ' · ' + all[i + 1].title : ''
    }), true);
  }

  s.onShow = function () {
    Player.stop(); setBackdrop(null);
    if (info) { renderActions(); var b = seasonsZone.querySelector('.season.on'); var se = season; season = null; if (se) showSeason(se, b); }
    if (s.focused && !document.contains(s.focused)) s.focused = null;
  };

  Api.seriesInfo(it.id, function (err, i) {
    if (err) { d.plot.textContent = 'Sem detalhes (' + err.message + ').'; return; }
    info = i;
    metaLine(d.meta, {rating: i.rating || it.rating, year: i.year || it.year, genre: i.genre});
    d.plot.textContent = i.plot || it.plot || 'Sem sinopse.';
    clear(d.extra);
    if (i.cast) el('div', '', d.extra, 'Elenco: ' + i.cast);
    d.setBackdrop(i.backdrop || i.image || it.backdrop);
    if (!i.seasons.length) { message(eps, 'Nenhum episódio disponível.'); renderActions(); return; }
    var r = resumePoint(), start = (r && i.seasons.filter(function (se) { return se.num === r.ep.season; })[0]) || i.seasons[0];
    season = start;
    renderSeasons();
    showSeason(start, seasonsZone.querySelector('.season.on'));
    renderActions();
    if (Nav.top === s) Nav.focus(d.actions.querySelector('.btn'));
  });
  renderActions();
  return s;
}

// MARK: - Films and episodes: the player

function VodPlayer(o) {
  var s = screen('player vod-player');
  var sub = el('div', 'subtitle-text', s.root);
  var spin = el('div', 'center-spin', s.root);
  el('div', 'spin', spin);
  var err = el('div', 'center-msg hidden', s.root);
  var osd = el('div', 'osd', s.root);
  var t1 = el('div', 'otitle', osd, o.title);
  if (o.subtitle) el('div', 'osub', osd, o.subtitle);
  var row = el('div', 'orow', osd);
  var cur = el('span', 'otime', row, '0:00');
  var bar = el('div', 'obar', row);
  var fill = el('div', 'ofill', bar);
  var knob = el('div', 'oknob', bar);
  var tot = el('span', 'otime', row, '');
  var hint = el('div', 'ohint', osd, 'OK pausa · ◀ ▶ 10 s · ▼ áudio e legenda');
  var state = el('div', 'ostate hidden', s.root, '❚❚');
  var nextBox = el('div', 'next-box hidden', s.root);
  var menu = null, hideTimer = null, lastSave = 0, ended = false, nextTimer = null, pendingSeek = null, seekTimer = null;

  function save(force) {
    var now = Date.now();
    if (!force && now - lastSave < 8000) return;
    if (!Player.duration || Player.time < 5000) return;
    lastSave = now;
    var e = {}; Object.keys(o.entry).forEach(function (k) { e[k] = o.entry[k]; });
    e.pos = Player.time; e.dur = Player.duration; e.next = !!o.next;
    Store.saveProgress(o.key, e);
  }

  function draw(ms, dur) {
    ms = pendingSeek !== null ? pendingSeek : ms;
    cur.textContent = clock(ms);
    tot.textContent = dur ? clock(dur) : '';
    var pct = dur ? Math.min(100, ms / dur * 100) : 0;
    fill.style.width = pct + '%';
    knob.style.left = pct + '%';
  }

  function showOsd(ms) {
    osd.classList.remove('hidden');
    clearTimeout(hideTimer);
    if (Player.state !== 'PAUSED') hideTimer = setTimeout(function () { if (!menu) osd.classList.add('hidden'); }, ms || 4000);
  }

  function start(at) {
    ended = false;
    Player.open(o.url, {
      rect: Player.FULL, start: at,
      onTime: function (ms, dur) { draw(ms, dur); save(false); if (dur && ms > dur - 25000 && o.next && !ended) offerNext(); },
      onBuffering: function (b) { spin.classList.toggle('hidden', !b); },
      onReady: function () { spin.classList.add('hidden'); draw(Player.time, Player.duration); showOsd(); },
      onEnd: function () { ended = true; save(true); Store.saveProgress(o.key, mergeDone()); if (o.next && Store.setting('autoNext')) goNext(); else Nav.pop(); },
      onError: function (m) { spin.classList.add('hidden'); err.textContent = 'Não foi possível reproduzir: ' + m; err.classList.remove('hidden'); },
      onSubtitle: function (text) { sub.textContent = String(text || '').replace(/<[^>]+>/g, ''); }
    });
  }

  function mergeDone() {
    var e = {}; Object.keys(o.entry).forEach(function (k) { e[k] = o.entry[k]; });
    e.dur = Player.duration || 1; e.pos = e.dur; e.next = !!o.next;
    return e;
  }

  var offered = false;
  function offerNext() {
    if (offered || !Store.setting('autoNext')) return;
    offered = true;
    clear(nextBox);
    el('div', 'nlabel', nextBox, 'A seguir');
    el('div', 'ntitle', nextBox, o.nextLabel);
    el('div', 'nhint', nextBox, 'Verde ou ▶▶| pula agora');
    nextBox.classList.remove('hidden');
  }

  function goNext() {
    save(true);
    var n = o.next;
    Nav.pop();
    n();
  }

  /** Seeks gather while the arrows are pressed, then jump once (AVPlay is slow to seek in a row). */
  function seekBy(delta) {
    var base = pendingSeek !== null ? pendingSeek : Player.time;
    pendingSeek = Math.max(0, Player.duration ? Math.min(base + delta, Player.duration - 3000) : base + delta);
    draw(pendingSeek, Player.duration);
    showOsd();
    clearTimeout(seekTimer);
    seekTimer = setTimeout(function () { var to = pendingSeek; pendingSeek = null; Player.seekTo(to); }, 650);
  }

  function openMenu() {
    var audio = Player.tracks('AUDIO'), text = Player.tracks('TEXT');
    menu = el('div', 'track-menu', s.root);
    var z = zone(menu, 'menu', 'start');
    el('div', 'mtitle', z, 'Áudio');
    if (!audio.length) el('div', 'mnone', z, Player.native ? 'Uma faixa só' : 'Disponível na TV');
    audio.forEach(function (a) { button(z, a.label, function () { Player.selectTrack('AUDIO', a.index); closeMenu(); toast('Áudio: ' + a.label); }); });
    el('div', 'mtitle', z, 'Legenda');
    button(z, 'Desligada', function () { Player.subtitlesOff(); closeMenu(); });
    text.forEach(function (t) { button(z, t.label, function () { Player.selectTrack('TEXT', t.index); closeMenu(); toast('Legenda: ' + t.label); }); });
    if (o.next) button(z, 'Próximo episódio', function () { closeMenu(); goNext(); }, 'primary', 'next');
    Nav.focus(z.querySelector('.f'));
    showOsd(60000);
  }

  function closeMenu() { if (menu) { menu.remove(); menu = null; s.focused = null; } showOsd(); }

  var resumeAt = 0;
  s.onShow = function () { setBackdrop('full'); start(o.start || 0); };
  s.onPause = function () { save(true); resumeAt = Player.time; Player.stop(); };
  s.onResume = function () { spin.classList.remove('hidden'); start(resumeAt); };
  s.onDestroy = function () { save(true); clearTimeout(hideTimer); clearTimeout(nextTimer); clearTimeout(seekTimer); Player.stop(); };
  s.onKey = function (k) {
    if (menu) {
      if (k === 'back') { closeMenu(); return true; }
      return false;   // arrows and OK inside the menu
    }
    if (k === 'ok' || k === 'playpause' || k === 'play' || k === 'pause') {
      if (k === 'play' && Player.state !== 'PAUSED') return true;
      if (k === 'pause' && Player.state === 'PAUSED') return true;
      Player.toggle();
      var paused = Player.state === 'PAUSED';
      state.classList.toggle('hidden', !paused);
      showOsd();
      if (paused) clearTimeout(hideTimer);
      save(true);
      return true;
    }
    if (k === 'left' || k === 'rw') { seekBy(k === 'rw' ? -60000 : -10000); return true; }
    if (k === 'right' || k === 'ff') { seekBy(k === 'ff' ? 60000 : 10000); return true; }
    if (k === 'down') { openMenu(); return true; }
    if (k === 'up' || k === 'info') { showOsd(); return true; }
    if ((k === 'green' || k === 'chup') && o.next) { goNext(); return true; }
    if (k === 'stop') { Nav.pop(); return true; }
    return k !== 'back';   // Back goes to onBack; every other key is the player's
  };
  s.onBack = function () { Nav.pop(); return true; };
  return s;
}

// MARK: - Search

function SearchScreen(kind) {
  var s = screen('search');
  var top = el('div', 'search-top', s.root);
  var tabs = zone(top, 'tabs', 'stabs', {down: 'box'});
  var boxZone = zone(top, 'box', 'sbox start', {up: 'tabs', down: 'grid'});
  var field = el('label', 'field f', boxZone);
  el('span', 'flabel', field).innerHTML = icon('search', 34);
  var input = el('input', '', field);
  input.placeholder = 'Digite o nome…';
  var status = el('div', 'search-status', top);
  var grid = zone(s.root, 'grid', 'grid', {up: 'box'});
  grid.dataset.margin = '80';
  var all = null, loadingFor = null;

  function setKind(k) {
    kind = k;
    Array.prototype.forEach.call(tabs.querySelectorAll('.btn'), function (b) { b.classList.toggle('on', b._kind === k); });
    all = null;
    load();
  }

  [['movie', 'Filmes'], ['series', 'Séries'], ['live', 'Canais']].forEach(function (t) {
    var b = button(tabs, t[1], function () { setKind(t[0]); }, 'small');
    b._kind = t[0];
    if (t[0] === kind) b.classList.add('on');
  });

  function load() {
    var k = kind;
    loadingFor = k;
    status.textContent = 'Carregando o catálogo para a busca…';
    Api.items(k, null, function (err, items) {
      if (loadingFor !== k) return;
      if (err) { status.textContent = 'Erro: ' + err.message; return; }
      items.forEach(function (it) { it._f = fold(it.name); });
      all = items;
      run();
    });
  }

  var run = debounce(function () {
    clear(grid);
    if (!all) return;
    var q = fold(input.value).trim();
    if (q.length < 2) { status.textContent = all.length + ' títulos. Digite ao menos 2 letras.'; return; }
    var words = q.split(/\s+/);
    var found = all.filter(function (it) { return words.every(function (w) { return it._f.indexOf(w) >= 0; }); });
    status.textContent = found.length ? found.length + ' resultado' + (found.length > 1 ? 's' : '') : 'Nada encontrado.';
    if (kind === 'live') {
      found.slice(0, 200).forEach(function (c, i) {
        var row = el('div', 'chan wide', grid);
        var logo = el('div', 'logo', row);
        img(c.image, '', logo);
        el('div', 'cname', row, c.name);
        Nav.item(row, function () { Nav.push(LivePlayer(found, i, function () {})); });
      });
    } else gridOf(grid, found.slice(0, 600), openDetails);
  }, 300);

  input.addEventListener('input', run);
  input.addEventListener('keydown', function (ev) {
    if (ev.keyCode === 13 || ev.keyCode === 65376 || ev.keyCode === 40) { input.blur(); Nav.move('down'); ev.preventDefault(); ev.stopPropagation(); }
    else if (ev.keyCode === 38 || ev.keyCode === 10009 || ev.keyCode === 65385) { input.blur(); if (ev.keyCode === 38) Nav.move('up'); ev.preventDefault(); ev.stopPropagation(); }
  });
  Nav.item(field, function () { input.focus(); });
  s.onShow = function () { Player.stop(); setBackdrop(null); };
  load();
  return s;
}

// MARK: - Settings

function SettingsScreen() {
  var s = screen('settings');
  el('div', 'page-title', s.root, 'Ajustes');
  var z = zone(s.root, 'list', 'settings-list start');
  var acc = Store.account || {};

  function toggle(label, key, help, after) {
    var row = el('div', 'setting', z);
    var t = el('div', 'stext', row);
    el('div', 'sname', t, label);
    if (help) el('div', 'shelp', t, help);
    var sw = el('div', 'switch' + (Store.setting(key) ? ' on' : ''), row);
    Nav.item(row, function () {
      Store.setSetting(key, !Store.setting(key));
      sw.classList.toggle('on', Store.setting(key));
      if (after) after();
    });
  }

  function choice(label, key, options, help) {
    var row = el('div', 'setting', z);
    var t = el('div', 'stext', row);
    el('div', 'sname', t, label);
    if (help) el('div', 'shelp', t, help);
    var v = el('div', 'svalue', row);
    function draw() { v.textContent = '‹ ' + options.filter(function (o) { return o[0] === Store.setting(key); })[0][1] + ' ›'; }
    draw();
    Nav.item(row, function () {
      var i = options.map(function (o) { return o[0]; }).indexOf(Store.setting(key));
      Store.setSetting(key, options[(i + 1) % options.length][0]);
      draw();
    });
  }

  var info = el('div', 'setting static', z);
  var it = el('div', 'stext', info);
  el('div', 'sname', it, 'Conta');
  el('div', 'shelp', it, (acc.user || '—') + ' em ' + (acc.server || '—'));
  choice('Formato dos canais ao vivo', 'liveFormat', [['ts', 'MPEG-TS'], ['hls', 'HLS']], 'Se algum canal travar ou não abrir, experimente o outro formato.');
  toggle('Prévia na lista de canais', 'preview', 'Mostra o canal em uma janelinha enquanto você navega.');
  toggle('Próximo episódio automático', 'autoNext', 'Ao terminar um episódio, começa o seguinte.');
  toggle('Ocultar conteúdo adulto', 'hideAdult', 'Esconde categorias e títulos marcados como adultos.', function () { Api.reset(); });
  button(z, 'Trocar de lista / sair da conta', function () {
    Nav.push(LoginScreen(function () { Nav.home(); Nav.top.onShow(); }));
  }, 'wide', 'swap');
  button(z, 'Apagar histórico e favoritos', function () {
    var a = Store.account, st = {};
    ['liveFormat', 'hideAdult', 'autoNext', 'preview'].forEach(function (k) { st[k] = Store.setting(k); });
    Store.forgetEverything();
    Store.account = a;
    Object.keys(st).forEach(function (k) { Store.setSetting(k, st[k]); });
    toast('Histórico e favoritos apagados');
  }, 'wide danger', 'trash');
  el('div', 'version', s.root, 'Minha TV 1.0.1 · player de listas Xtream');
  s.onShow = function () { Player.stop(); setBackdrop(null); };
  return s;
}
