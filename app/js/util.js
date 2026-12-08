/* Small helpers shared by every screen. */
'use strict';

var TIZEN = typeof window.tizen !== 'undefined' && !!window.tizen.application;

function $(id) { return document.getElementById(id); }

/** el('div', 'card focusable', parent, 'text') */
function el(tag, cls, parent, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}

function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

function pad2(n) { return (n < 10 ? '0' : '') + n; }

/** 5400 -> "1h 30min"; 600 -> "10min" */
function duration(sec) {
  sec = Math.round(sec || 0);
  var h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  if (m === 60) { h++; m = 0; }
  return h ? h + 'h' + (m ? ' ' + m + 'min' : '') : m + 'min';
}

/** 5400000 ms -> "1:30:00"; 75000 -> "1:15" */
function clock(ms) {
  var s = Math.max(0, Math.floor((ms || 0) / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  s = s % 60;
  return h ? h + ':' + pad2(m) + ':' + pad2(s) : m + ':' + pad2(s);
}

function hhmm(date) { return pad2(date.getHours()) + ':' + pad2(date.getMinutes()); }

/** Xtream sends EPG titles in base64 (UTF-8 inside). */
function b64(s) {
  if (!s) return '';
  try {
    var bin = atob(s), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  } catch (e) { return s; }
}

/** Accent- and case-blind text for searching: "Ação" matches "acao". */
function fold(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** "Netflix | Ação" style prefixes and "[L]" tags some lists put in names, kept as they are but trimmed. */
function cleanName(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

function debounce(fn, ms) {
  var t = null;
  return function () {
    var args = arguments, self = this;
    clearTimeout(t);
    t = setTimeout(function () { fn.apply(self, args); }, ms);
  };
}

function toast(text, ms) {
  var t = $('toast');
  t.textContent = text;
  t.classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(function () { t.classList.add('hidden'); }, ms || 2600);
}

/** An <img> that only shows once it loaded (no broken-image icons from dead poster links). */
function img(src, cls, parent) {
  var i = el('img', cls, parent);
  i.loading = 'lazy';
  i.decoding = 'async';
  i.style.opacity = '0';
  i.onload = function () { i.style.opacity = ''; };
  i.onerror = function () { i.remove(); };
  if (src) i.src = src; else i.remove();
  return i;
}

/* Line icons (24×24, stroke currentColor): no emoji font needed on the TV. */
var ICONS = {
  live: '<path d="M4.9 19.1a10 10 0 0 1 0-14.2M19.1 4.9a10 10 0 0 1 0 14.2M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4"/><circle cx="12" cy="12" r="2"/>',
  movie: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  series: '<rect x="2.5" y="6" width="19" height="13" rx="2"/><path d="M8 2.5l4 3.5 4-3.5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>',
  restart: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  swap: '<path d="M17 3l4 4-4 4M21 7H8M7 21l-4-4 4-4M3 17h13"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  next: '<path d="M5 4.5v15l10-7.5z" fill="currentColor"/><path d="M19 5v14"/>'
};

function icon(name, size) {
  var s = size || 26;
  return '<svg class="svgi" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';
}
