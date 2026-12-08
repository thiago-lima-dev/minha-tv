/*
 * One player for the whole app. On the TV it is Samsung's AVPlay, which plays MPEG-TS, HLS, MP4 and MKV on the video
 * plane under the page (the page leaves a transparent hole where it shows: #backdrop). In a browser a <video> stands in,
 * so the screens can be tried on a computer.
 */
'use strict';

var Player = (function () {
  var av = null;
  try { av = window.webapis && window.webapis.avplay ? window.webapis.avplay : null; } catch (e) { av = null; }
  var video = null, opts = {}, url = '', rect = null, timeMs = 0, durMs = 0, token = 0, buffering = false;
  var FULL = {x: 0, y: 0, w: 1920, h: 1080};

  function html5() {
    if (!video) {
      video = $('html5player');
      video.addEventListener('timeupdate', function () { timeMs = video.currentTime * 1000; durMs = isFinite(video.duration) ? video.duration * 1000 : 0; fire('onTime', timeMs, durMs); });
      video.addEventListener('waiting', function () { setBuffering(true); });
      video.addEventListener('playing', function () { setBuffering(false); });
      video.addEventListener('ended', function () { fire('onEnd'); });
      video.addEventListener('error', function () { if (video.getAttribute('src')) fire('onError', 'não foi possível reproduzir este vídeo'); });
    }
    return video;
  }

  function fire(name) {
    var args = Array.prototype.slice.call(arguments, 1);
    if (typeof opts[name] === 'function') { try { opts[name].apply(null, args); } catch (e) { console.error(e); } }
  }

  function setBuffering(b) { if (b !== buffering) { buffering = b; fire('onBuffering', b); } }

  function placeHtml5(r) {
    var v = html5();
    v.style.left = r.x + 'px'; v.style.top = r.y + 'px'; v.style.width = r.w + 'px'; v.style.height = r.h + 'px';
  }

  function stop() {
    token++;
    timeMs = 0; durMs = 0; url = '';
    setBuffering(false);
    if (av) {
      try { av.stop(); } catch (e) {}
      try { av.close(); } catch (e2) {}
    } else if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.style.display = 'none';
    }
  }

  /** open(url, {rect, start, live, onTime, onEnd, onError, onBuffering, onReady, onSubtitle}) */
  function open(newUrl, options) {
    stop();
    var mine = ++token;
    opts = options || {};
    url = newUrl;
    rect = opts.rect || FULL;
    setBuffering(true);
    if (!av) {
      var v = html5();
      placeHtml5(rect);
      v.style.display = 'block';
      v.src = newUrl;
      v.onloadedmetadata = function () {
        if (mine !== token) return;
        if (opts.start) v.currentTime = opts.start / 1000;
        fire('onReady');
      };
      v.play().catch(function () {});
      return;
    }
    try {
      av.open(newUrl);
      av.setListener({
        onbufferingstart: function () { if (mine === token) setBuffering(true); },
        onbufferingcomplete: function () { if (mine === token) setBuffering(false); },
        oncurrentplaytime: function (ms) { if (mine !== token) return; timeMs = ms; fire('onTime', ms, durMs); },
        onstreamcompleted: function () { if (mine === token) fire('onEnd'); },
        onerror: function (type) { if (mine === token) fire('onError', 'erro no vídeo (' + type + ')'); },
        onsubtitlechange: function (d, text) { if (mine === token) fire('onSubtitle', text); },
        onevent: function () {}
      });
      av.setDisplayRect(rect.x, rect.y, rect.w, rect.h);
      try { av.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX'); } catch (e) {}
      av.prepareAsync(function () {
        if (mine !== token) return;
        try { durMs = opts.live ? 0 : av.getDuration(); } catch (e) { durMs = 0; }
        av.play();
        if (opts.start && durMs && opts.start < durMs - 5000) {
          try { av.seekTo(opts.start); } catch (e) {}
        }
        setBuffering(false);
        fire('onReady');
      }, function (err) {
        if (mine === token) fire('onError', 'não foi possível abrir o vídeo (' + (err && err.name || err) + ')');
      });
    } catch (e) {
      fire('onError', 'não foi possível abrir o vídeo (' + (e && e.name || e) + ')');
    }
  }

  function setRect(r) {
    rect = r || FULL;
    if (av) { try { av.setDisplayRect(rect.x, rect.y, rect.w, rect.h); } catch (e) {} }
    else if (video) placeHtml5(rect);
  }

  function state() {
    if (av) { try { return av.getState(); } catch (e) { return 'NONE'; } }
    if (!video || !video.getAttribute('src')) return 'NONE';
    return video.paused ? 'PAUSED' : 'PLAYING';
  }

  function pause() { if (av) { try { av.pause(); } catch (e) {} } else if (video) video.pause(); }
  function resume() { if (av) { try { av.play(); } catch (e) {} } else if (video) video.play().catch(function () {}); }

  function seekTo(ms) {
    ms = Math.max(0, durMs ? Math.min(ms, durMs - 3000) : ms);
    timeMs = ms;
    if (av) { try { av.seekTo(ms); } catch (e) {} }
    else if (video) video.currentTime = ms / 1000;
    fire('onTime', ms, durMs);
  }

  /** Audio or subtitle tracks: [{index, label}] (AVPlay only; the browser has none to choose). */
  function tracks(type) {
    if (!av) return [];
    var out = [];
    try {
      av.getTotalTrackInfo().forEach(function (t) {
        if (t.type !== type) return;
        var info = {};
        try { info = JSON.parse(t.extra_info); } catch (e) {}
        var lang = info.language || info.track_lang || '';
        out.push({index: t.index, label: language(lang) || (type === 'AUDIO' ? 'Áudio ' : 'Legenda ') + (out.length + 1)});
      });
    } catch (e) {}
    return out;
  }

  var LANGS = {por: 'Português', pt: 'Português', eng: 'Inglês', en: 'Inglês', spa: 'Espanhol', es: 'Espanhol',
    fre: 'Francês', fra: 'Francês', fr: 'Francês', ita: 'Italiano', it: 'Italiano', ger: 'Alemão', deu: 'Alemão', de: 'Alemão',
    jpn: 'Japonês', ja: 'Japonês', kor: 'Coreano', ko: 'Coreano'};
  function language(code) { code = String(code || '').toLowerCase(); return LANGS[code] || (code && code !== 'und' ? code.toUpperCase() : ''); }

  function selectTrack(type, index) {
    if (!av) return;
    try {
      if (type === 'TEXT') av.setSilentSubtitle(false);
      av.setSelectTrack(type, index);
    } catch (e) { toast('Não foi possível trocar a faixa'); }
  }

  function subtitlesOff() { if (av) { try { av.setSilentSubtitle(true); } catch (e) {} } fire('onSubtitle', ''); }

  return {
    open: open, stop: stop, setRect: setRect, pause: pause, resume: resume, seekTo: seekTo,
    toggle: function () { if (state() === 'PLAYING') pause(); else resume(); },
    seek: function (delta) { seekTo(timeMs + delta); },
    tracks: tracks, selectTrack: selectTrack, subtitlesOff: subtitlesOff,
    get state() { return state(); },
    get time() { return timeMs; },
    get duration() { return durMs; },
    get url() { return url; },
    get buffering() { return buffering; },
    native: !!av,
    FULL: FULL
  };
})();
