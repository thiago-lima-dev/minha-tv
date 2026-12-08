/*
 * Remote-control navigation. A screen is a stack entry with a DOM root; inside it, zones ([data-zone]) hold focusable
 * items (.f). The arrows move to the nearest item that way inside the zone, and past its edge to the zone named in
 * data-left / data-right / data-up / data-down (where focus goes back to the item it last had).
 */
'use strict';

var Nav = (function () {
  var stack = [], current = null;

  var KEYS = {
    37: 'left', 38: 'up', 39: 'right', 40: 'down', 13: 'ok', 10009: 'back', 8: 'back', 27: 'back',
    10252: 'playpause', 415: 'play', 19: 'pause', 413: 'stop', 417: 'ff', 412: 'rw', 427: 'chup', 428: 'chdown',
    33: 'chup', 34: 'chdown', 457: 'info', 73: 'info', 403: 'red', 404: 'green', 405: 'yellow', 406: 'blue', 32: 'playpause'
  };

  function registerTvKeys() {
    if (!TIZEN || !window.tizen.tvinputdevice) return;
    ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop', 'MediaFastForward', 'MediaRewind', 'ChannelUp', 'ChannelDown',
      'Info', 'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'
    ].forEach(function (k) { try { window.tizen.tvinputdevice.registerKey(k); } catch (e) {} });
  }

  function top() { return stack[stack.length - 1] || null; }

  function push(screen) {
    var prev = top();
    if (prev) { prev.root.classList.add('hidden'); if (prev.onHide) prev.onHide(); }
    stack.push(screen);
    $('screens').appendChild(screen.root);
    show(screen);
  }

  function pop() {
    if (stack.length <= 1) return false;
    var s = stack.pop();
    if (s.onHide) s.onHide();
    if (s.onDestroy) s.onDestroy();
    s.root.remove();
    show(top());
    return true;
  }

  function replace(screen) {
    var s = stack.pop();
    if (s) { if (s.onHide) s.onHide(); if (s.onDestroy) s.onDestroy(); s.root.remove(); }
    push(screen);
  }

  /** Back to the first screen (the home menu). */
  function home() { while (stack.length > 1) pop(); }

  function show(screen) {
    screen.root.classList.remove('hidden');
    if (screen.onShow) screen.onShow();
    var f = screen.focused && document.contains(screen.focused) ? screen.focused : null;
    focus(f || first(screen.root));
  }

  function items(zone) {
    return Array.prototype.filter.call(zone.querySelectorAll('.f'), function (e) {
      return e.offsetParent !== null && !e.classList.contains('disabled');
    });
  }

  function first(root) {
    var z = root.querySelector('[data-zone].start') || root.querySelector('[data-zone]') || root;
    var last = z._last && document.contains(z._last) && z._last.offsetParent !== null ? z._last : null;
    return last || items(z)[0] || null;
  }

  function focus(e) {
    var s = top();
    if (!e || !s) return;
    if (s.focused && s.focused !== e) s.focused.classList.remove('focus');
    s.focused = e;
    e.classList.add('focus');
    var zone = e.closest('[data-zone]');
    if (zone) zone._last = e;
    reveal(e);
    if (e._focus) e._focus(e);
  }

  /** Scrolls the nearest scrolling ancestor so the item shows with a margin. */
  function reveal(e) {
    var box = e.parentElement;
    while (box && box !== document.body) {
      var st = getComputedStyle(box);
      if (/(auto|scroll|hidden)/.test(st.overflowY + st.overflowX) && (box.scrollHeight > box.clientHeight + 2 || box.scrollWidth > box.clientWidth + 2)) break;
      box = box.parentElement;
    }
    if (!box || box === document.body) return;
    var m = +box.dataset.margin || 40;
    var top_ = offset(e, box, 'Top'), left = offset(e, box, 'Left');
    if (box.scrollHeight > box.clientHeight + 2) {
      if (top_ - m < box.scrollTop) box.scrollTop = Math.max(0, top_ - m);
      else if (top_ + e.offsetHeight + m > box.scrollTop + box.clientHeight) box.scrollTop = top_ + e.offsetHeight + m - box.clientHeight;
    }
    if (box.scrollWidth > box.clientWidth + 2) {
      if (left - m < box.scrollLeft) box.scrollLeft = Math.max(0, left - m);
      else if (left + e.offsetWidth + m > box.scrollLeft + box.clientWidth) box.scrollLeft = left + e.offsetWidth + m - box.clientWidth;
    }
  }

  function offset(e, box, side) {
    var v = 0;
    while (e && e !== box) { v += e['offset' + side]; e = e.offsetParent; if (e && !box.contains(e) && e !== box) break; }
    return v;
  }

  function move(dir) {
    var s = top();
    if (!s) return;
    var cur = s.focused;
    if (!cur || !document.contains(cur)) { focus(first(s.root)); return; }
    var zone = cur.closest('[data-zone]') || s.root;
    var next = nearest(cur, items(zone), dir);
    if (next) { focus(next); return; }
    // Past the zone's edge: the zone named on that side (skipping hidden or empty ones).
    var hops = 0;
    while (zone && zone.dataset[dir] && hops++ < 4) {
      var target = s.root.querySelector('[data-zone="' + zone.dataset[dir] + '"]');
      if (!target) break;
      var list = items(target);
      if (list.length) {
        var last = target._last && list.indexOf(target._last) >= 0 ? target._last : nearest(cur, list, dir, true) || list[0];
        focus(last);
        return;
      }
      zone = target;
    }
    if (s.onEdge) s.onEdge(dir);
  }

  /** The item closest to `from` in that direction (loose: any item, for entering another zone). */
  function nearest(from, list, dir, loose) {
    var a = from.getBoundingClientRect(), best = null, bestScore = Infinity;
    var ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    list.forEach(function (e) {
      if (e === from) return;
      var b = e.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2, main, cross;
      if (dir === 'right') { main = b.left - a.right + 1; cross = Math.abs(by - ay); if (!loose && bx <= ax + 2) return; }
      else if (dir === 'left') { main = a.left - b.right + 1; cross = Math.abs(by - ay); if (!loose && bx >= ax - 2) return; }
      else if (dir === 'down') { main = b.top - a.bottom + 1; cross = Math.abs(bx - ax); if (!loose && by <= ay + 2) return; }
      else { main = a.top - b.bottom + 1; cross = Math.abs(bx - ax); if (!loose && by >= ay - 2) return; }
      var score = loose ? cross : Math.max(main, 0) + cross * 2.5;
      if (score < bestScore) { bestScore = score; best = e; }
    });
    return best;
  }

  function onKey(ev) {
    var key = KEYS[ev.keyCode];
    if (!key && ev.keyCode >= 48 && ev.keyCode <= 57) key = 'digit';
    if (!key) return;
    // Typing in a text field: the arrows and Enter belong to it, except up/down and Back to leave it.
    var t = document.activeElement;
    if (t && t.tagName === 'INPUT' && (key === 'left' || key === 'right' || key === 'digit' || ev.keyCode === 8 || ev.keyCode === 32)) return;
    if (key !== 'back' || ev.keyCode !== 8 || !t || t.tagName !== 'INPUT') ev.preventDefault();
    var s = top();
    if (!s) return;
    if (s.onKey && s.onKey(key, ev) === true) return;
    if (key === 'left' || key === 'right' || key === 'up' || key === 'down') move(key);
    else if (key === 'ok') { if (s.focused && s.focused._act) s.focused._act(s.focused); }
    else if (key === 'back') {
      if (s.onBack && s.onBack() === true) return;
      if (!pop()) exitApp();
    }
  }

  function exitApp() {
    Player.stop();
    if (TIZEN) { try { window.tizen.application.getCurrentApplication().exit(); } catch (e) {} }
  }

  document.addEventListener('keydown', onKey);
  registerTvKeys();

  /** item(el, {act, focus}): makes el focusable with an OK action. */
  function item(e, act, onFocus) {
    e.classList.add('f');
    if (act) e._act = act;
    if (onFocus) e._focus = onFocus;
    e.addEventListener('click', function () { focus(e); if (e._act) e._act(e); });
    return e;
  }

  return {
    push: push, pop: pop, replace: replace, home: home, focus: focus, item: item, move: move, reveal: reveal,
    get top() { return top(); }, get depth() { return stack.length; }, exitApp: exitApp
  };
})();
