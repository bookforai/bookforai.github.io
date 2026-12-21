/* 왼쪽 폴딩 메뉴.
   - 데스크톱(901px 이상): 토글 버튼으로 접기/펼치기, 상태를 localStorage(aiwiki:side)에 기억
   - 모바일(900px 이하): 기본은 닫힘, 토글을 누르면 왼쪽 드로어로 열리고
     바깥(백드롭) 클릭·메뉴 항목 선택·Esc 로 닫힘 */
(function () {
  var root = document.documentElement;
  var KEY = "aiwiki:side";
  var mq = window.matchMedia ? window.matchMedia("(max-width:900px)") : { matches: false };
  var toggles = document.querySelectorAll("[data-side-toggle]");
  var backdrop = document.getElementById("sideBackdrop");
  var nav = document.getElementById("sideNav");

  function isMobile() { return !!mq.matches; }
  function isOpen() { return root.classList.contains("side-open"); }
  function store(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  function sync() {
    var open = isOpen();
    for (var i = 0; i < toggles.length; i++) {
      var t = toggles[i];
      t.setAttribute("aria-expanded", open ? "true" : "false");
      var lbl = t.getAttribute(open ? "data-side-label-close" : "data-side-label-open");
      if (lbl) { t.setAttribute("aria-label", lbl); t.setAttribute("title", lbl); }
    }
  }
  function open() { root.classList.add("side-open"); sync(); }
  function close() { root.classList.remove("side-open"); sync(); }

  function toggle() {
    if (isOpen()) {
      close();
      if (!isMobile()) store("0");
    } else {
      open();
      if (!isMobile()) store("1");
    }
  }

  for (var i = 0; i < toggles.length; i++) toggles[i].addEventListener("click", toggle);

  if (backdrop) backdrop.addEventListener("click", function () { if (isMobile()) close(); });

  if (nav) nav.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (a && isMobile()) close();
  });

  document.addEventListener("keydown", function (e) {
    if ((e.key === "Escape" || e.keyCode === 27) && isMobile() && isOpen()) close();
  });

  function onChange() {
    if (isMobile()) {
      root.classList.remove("side-open");
    } else {
      var v = null;
      try { v = localStorage.getItem(KEY); } catch (e) {}
      if (v === "0") root.classList.remove("side-open"); else root.classList.add("side-open");
    }
    sync();
  }
  if (mq.addEventListener) mq.addEventListener("change", onChange);
  else if (mq.addListener) mq.addListener(onChange);

  sync();
})();
