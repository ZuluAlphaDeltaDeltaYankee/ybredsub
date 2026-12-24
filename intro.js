(function () {
  'use strict';
  var style = document.createElement('style');
  style.textContent = "  #loading-screen{position:fixed;inset:0;z-index:10;display:grid;place-items:center;background:#111;transition:opacity 650ms ease,visibility 650ms ease}\n  #loading-screen.is-finished{opacity:0;visibility:hidden;pointer-events:none}\n  #loading-screen[hidden]{display:none}\n  .loading-intro{perspective:700px;text-align:center;animation:intro-enter 1.1s cubic-bezier(.16,1,.3,1) both}\n  #loading-credit{--tilt-x:0deg;--tilt-y:0deg;--glow-x:50%;--glow-y:50%;position:relative;display:inline-block;padding:20px 8px;color:#eee;font-size:clamp(28px,6vw,64px);letter-spacing:-.055em;text-decoration:none;transform:rotateX(var(--tilt-x)) rotateY(var(--tilt-y));transition:transform 180ms ease;isolation:isolate}\n  #loading-credit::before{content:\"\";position:absolute;inset:-45px -60px;z-index:-1;pointer-events:none;background:radial-gradient(ellipse at var(--glow-x) var(--glow-y),#8eafff30,transparent 65%);filter:blur(20px);opacity:.5;transition:opacity 300ms}\n  #loading-credit:hover::before{opacity:1}\n  #loading-credit::after{content:\"\";position:absolute;left:8px;right:8px;bottom:10px;height:2px;background:linear-gradient(90deg,#9dbaff,#fff,#c7adff);transform:scaleX(0);transform-origin:center;transition:transform 300ms cubic-bezier(.16,1,.3,1)}\n  #loading-credit:hover::after,#loading-credit:focus-visible::after{transform:scaleX(1)}\n  #loading-credit:focus-visible{outline:2px solid #b6c9ff;outline-offset:12px;border-radius:4px}\n  .credit-letter{display:inline-block;white-space:pre;animation:letter-drift 3.8s ease-in-out infinite;animation-delay:calc(var(--i) * -140ms)}\n  .credit-ink{display:inline-block;background:linear-gradient(110deg,#a1a7bb 10%,#fff 30%,#b9cdff 45%,#d8bfff 55%,#fff 65%,#a1a7bb 90%);background-size:250% 100%;background-clip:text;-webkit-background-clip:text;color:transparent;animation:credit-shimmer 5s ease-in-out infinite;animation-delay:calc(var(--i) * -140ms)}\n  @keyframes intro-enter{from{opacity:0;transform:translateY(20px);filter:blur(8px)}to{opacity:1;transform:translateY(0);filter:blur(0)}}\n  @keyframes letter-drift{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-5px) rotate(-2deg)}}\n  @keyframes credit-shimmer{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}\n  @media(prefers-reduced-motion:reduce){#loading-screen,#loading-credit,#loading-credit::after{transition:none}.loading-intro,.credit-letter,.credit-ink{animation:none}#loading-credit{transform:none}}\n";
  document.head.appendChild(style);
  var host = document.createElement('div');
  host.innerHTML = "<div id=\"loading-screen\" aria-label=\"Game loading\">\n  <div class=\"loading-intro\">\n  <a id=\"loading-credit\" href=\"https://bio.zaddy.space\" target=\"_blank\" rel=\"noopener noreferrer\">port by zaddy</a>\n  </div>\n</div>\n";
  var screen = host.firstElementChild;
  document.body.appendChild(screen);
  var loadingScreen = document.getElementById('loading-screen');
  var credit = document.getElementById('loading-credit');
  credit.setAttribute('aria-label', credit.textContent);
  Array.from(credit.textContent).forEach(function (letter, i) {
    var outer = document.createElement('span');
    outer.className = 'credit-letter';
    outer.style.setProperty('--i', i);
    outer.setAttribute('aria-hidden', 'true');
    var ink = document.createElement('span');
    ink.className = 'credit-ink';
    ink.textContent = letter;
    outer.appendChild(ink);
    if (i === 0) credit.textContent = '';
    credit.appendChild(outer);
  });
  loadingScreen.addEventListener('pointermove', function (event) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var rect = credit.getBoundingClientRect();
    var x = Math.max(-1, Math.min(1, (event.clientX - rect.left - rect.width / 2) / (rect.width / 2)));
    var y = Math.max(-1, Math.min(1, (event.clientY - rect.top - rect.height / 2) / 160));
    credit.style.setProperty('--tilt-x', (-y * 8) + 'deg');
    credit.style.setProperty('--tilt-y', (x * 12) + 'deg');
    credit.style.setProperty('--glow-x', (50 + x * 40) + '%');
    credit.style.setProperty('--glow-y', (50 + y * 35) + '%');
  });
  loadingScreen.addEventListener('pointerleave', function () {
    credit.style.setProperty('--tilt-x', '0deg');
    credit.style.setProperty('--tilt-y', '0deg');
    credit.style.setProperty('--glow-x', '50%');
    credit.style.setProperty('--glow-y', '50%');
  });
  var introStarted = Date.now(), introFinishing = false;
  function finishIntro() {
    if (introFinishing) return;
    introFinishing = true;
    setTimeout(function () {
      loadingScreen.classList.add('is-finished');
      setTimeout(function () { loadingScreen.remove(); }, 650);
    }, Math.max(0, 1800 - (Date.now() - introStarted)));
  }

  window.addEventListener('game-ready', finishIntro, { once: true });
  window.addEventListener('game-load-error', function () { screen.remove(); }, { once: true });
  var readyPoll = setInterval(function () {
    if (!screen.isConnected) { clearInterval(readyPoll); return; }
    var M = window.Module, frames = 0;
    try {
      if (M && M._unibridge_frames) frames = M._unibridge_frames();
      else if (M && M._arecomp_frame_count) frames = M._arecomp_frame_count();
    } catch (e) { return; }
    if (frames > 60) { clearInterval(readyPoll); finishIntro(); }
  }, 150);
})();
