/* Start-up: the 1920×1080 stage fitted to the screen, the home screen, and the login the first time. */
'use strict';

(function () {
  function fit() {
    var st = $('stage'), k = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    st.style.transform = 'scale(' + k + ')';
  }
  window.addEventListener('resize', fit);
  // In a browser the page's own canvas is under the video's hole: black, like the TV's empty video plane.
  if (!Player.native) { document.documentElement.style.background = '#000'; $('avplayer').style.display = 'none'; }
  fit();

  var home = HomeScreen();
  Nav.push(home);

  function checkAccount() {
    Api.login(Store.account, function (err, info) {
      if (err) { toast('Não foi possível falar com o servidor: ' + err.message, 5000); return; }
      home.showExpiry(info);
    });
  }

  if (!Store.account) {
    Nav.push(LoginScreen(function (info) { Nav.pop(); home.showExpiry(info); }));
  } else {
    checkAccount();
  }

  // Leaving for another app (Home, an input, the TV's menu): the video stops, and picks up on return.
  document.addEventListener('visibilitychange', function () {
    var s = Nav.top;
    if (!s) return;
    if (document.hidden) { if (s.onPause) s.onPause(); }
    else if (s.onResume) s.onResume();
  });
  window.addEventListener('unload', function () { var s = Nav.top; if (s && s.onPause) s.onPause(); });
})();
