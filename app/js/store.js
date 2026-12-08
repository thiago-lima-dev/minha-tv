/*
 * What the app keeps on the TV (localStorage): the account, the settings, where each film or episode stopped, the
 * favourites and the last channel. Nothing leaves the TV except the requests to the list's own server.
 */
'use strict';

var Store = (function () {
  var PREFIX = 'mtv.';

  function get(key, fallback) {
    try {
      var v = localStorage.getItem(PREFIX + key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  }

  function set(key, value) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (e) {}
  }

  function remove(key) { try { localStorage.removeItem(PREFIX + key); } catch (e) {} }

  var DEFAULTS = {liveFormat: 'ts', hideAdult: true, autoNext: true, preview: true};

  return {
    /** {server: 'http://host:port', user, pass} or null */
    get account() { return get('account', null); },
    set account(a) { if (a) set('account', a); else remove('account'); },

    setting: function (k) { var s = get('settings', {}); return k in s ? s[k] : DEFAULTS[k]; },
    setSetting: function (k, v) { var s = get('settings', {}); s[k] = v; set('settings', s); },

    // Progress: {key: {pos, dur, at, title, image, kind, id, ext, series: {id, name, cover, season, episode}}}
    progress: function (key) { return get('progress', {})[key] || null; },
    saveProgress: function (key, entry) {
      var all = get('progress', {});
      entry.at = Date.now();
      all[key] = entry;
      // Keep the 200 most recent.
      var keys = Object.keys(all).sort(function (a, b) { return all[b].at - all[a].at; });
      for (var i = 200; i < keys.length; i++) delete all[keys[i]];
      set('progress', all);
    },
    dropProgress: function (key) { var all = get('progress', {}); delete all[key]; set('progress', all); },
    /** What to resume: started (over a minute) and not finished, newest first; one row per series. */
    continueList: function () {
      var all = get('progress', {}), out = [], seenSeries = {};
      Object.keys(all).map(function (k) { all[k].key = k; return all[k]; })
        .sort(function (a, b) { return b.at - a.at; })
        .forEach(function (p) {
          var done = p.dur && p.pos > p.dur * 0.94;
          if (p.series) {
            if (seenSeries[p.series.id]) return;
            seenSeries[p.series.id] = true;
            if (done && !p.next) return;
          } else if (done || p.pos < 60000) return;
          out.push(p);
        });
      return out.slice(0, 30);
    },
    watched: function (key) { var p = get('progress', {})[key]; return !!(p && p.dur && p.pos > p.dur * 0.94); },

    // Favourites: {live: {id: item}, movie: {...}, series: {...}}
    favourites: function (kind) {
      var f = get('fav', {})[kind] || {};
      return Object.keys(f).map(function (k) { return f[k]; }).sort(function (a, b) { return a.favAt - b.favAt; });
    },
    isFavourite: function (kind, id) { var f = get('fav', {}); return !!(f[kind] && f[kind][id]); },
    toggleFavourite: function (kind, id, item) {
      var f = get('fav', {});
      f[kind] = f[kind] || {};
      if (f[kind][id]) delete f[kind][id];
      else { item.favAt = Date.now(); f[kind][id] = item; }
      set('fav', f);
      return !!f[kind][id];
    },

    get lastChannel() { return get('lastChannel', null); },
    set lastChannel(c) { set('lastChannel', c); },

    forgetEverything: function () {
      ['account', 'settings', 'progress', 'fav', 'lastChannel'].forEach(remove);
    }
  };
})();
