from pathlib import Path
from datetime import datetime
import shutil

p=Path(r"C:\Users\graph\Documents\directeur portaille\teacher_clean.html")
s=p.read_text(encoding="utf-8")
backup=p.with_name("teacher_clean.html.before-mobile-right-nav-"+datetime.now().strftime("%Y%m%d-%H%M%S")+".bak")
shutil.copy2(p,backup)

pairs=[
("""  .sb-overlay {
    display:none;
    position:fixed;
    inset:0;
    background:rgba(0,0,0,.5);
    z-index:299;
  }
""","""  .sb-overlay {
    display:none;
    position:fixed;
    inset:0;
    background:rgba(0,0,0,.5);
    z-index:299;
  }

  .mobile-school-menu {
    display:none;
    align-items:center;
    justify-content:center;
    width:44px;
    height:44px;
    flex:0 0 44px;
    padding:4px;
    border:1px solid rgba(20,70,120,.16);
    border-radius:12px;
    background:#fff;
    box-shadow:0 3px 12px rgba(15,45,80,.12);
    cursor:pointer;
  }
  .mobile-school-menu img { width:34px; height:34px; object-fit:contain; }
  .mobile-school-menu:focus-visible { outline:3px solid rgba(45,125,210,.45); outline-offset:2px; }
"""),
("""    .sidebar {
      transform:translateX(-100%);
      width:260px;
      z-index:400;
      transition:transform .25s ease;
    }
    .sidebar.open { transform:translateX(0); }
    .sb-overlay.open { display:block; }
""","""    .sidebar {
      left:auto;
      right:0;
      top:0;
      bottom:0;
      width:min(300px, 88vw);
      height:100vh;
      height:100dvh;
      min-height:100dvh;
      transform:translateX(105%);
      z-index:400;
      transition:transform .28s ease;
      box-shadow:-12px 0 34px rgba(0,0,0,.20);
      overflow:hidden;
    }
    .sidebar.open { transform:translateX(0); }
    .sidebar .sb-nav {
      min-height:0;
      overflow-y:auto;
      overscroll-behavior:contain;
      -webkit-overflow-scrolling:touch;
      padding-bottom:18px;
    }
    .sb-overlay.open { display:block; }
    .mobile-school-menu { display:inline-flex; }
"""),
("""      <div class="topbar-right">
        <div class="search-bar">
""","""      <div class="topbar-right">
        <button class="mobile-school-menu" type="button" onclick="toggleSidebar()" aria-label="Ouvrir le menu des fonctionnalités" aria-controls="sidebar" aria-expanded="false" title="Menu Eden Family School">
          <img src="asset/img/logo_eden.png" alt="Menu Eden Family School">
        </button>
        <div class="search-bar">
"""),
("""    sidebar.classList.toggle('open');
    if (overlay) overlay.classList.toggle('open');
""","""    sidebar.classList.toggle('open');
    const menuButton = document.querySelector('.mobile-school-menu');
    if (menuButton) menuButton.setAttribute('aria-expanded', sidebar.classList.contains('open') ? 'true' : 'false');
    if (overlay) overlay.classList.toggle('open');
"""),
("""    if (sidebar) sidebar.classList.remove('open');
    if (overlay) overlay.classList.remove('open');
""","""    if (sidebar) sidebar.classList.remove('open');
    const menuButton = document.querySelector('.mobile-school-menu');
    if (menuButton) menuButton.setAttribute('aria-expanded', 'false');
    if (overlay) overlay.classList.remove('open');
"""),
("""    const hamburger = document.querySelector('.hamburger');
    if (
      sidebar &&
      sidebar.classList.contains('open') &&
      !sidebar.contains(e.target) &&
      !hamburger?.contains(e.target)
""","""    const hamburger = document.querySelector('.hamburger');
    const mobileMenuButton = document.querySelector('.mobile-school-menu');
    if (
      sidebar &&
      sidebar.classList.contains('open') &&
      !sidebar.contains(e.target) &&
      !hamburger?.contains(e.target) &&
      !mobileMenuButton?.contains(e.target)
""")
]
for old,new in pairs:
    if old not in s:
        raise SystemExit("ANCHOR_NOT_FOUND: "+old[:90].replace("\\n"," "))
    s=s.replace(old,new,1)
p.write_text(s,encoding="utf-8")
print("PATCH_OK")
print("BACKUP="+str(backup))
print("FILE="+str(p))
