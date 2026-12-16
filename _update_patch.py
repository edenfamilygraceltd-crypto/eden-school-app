from pathlib import Path
f=Path(r"C:\Users\graph\Documents\directeur portaille\_patch_teacher_mobile_nav.py")
s=f.read_text(encoding="utf-8")
s=s.replace("""old = \"\"\"    sidebar.classList.toggle('open');
    const menuButton = document.querySelector('.mobile-school-menu');
    if (menuButton) menuButton.setAttribute('aria-expanded', sidebar.classList.contains('open') ? 'true' : 'false');
    const overlay = document.getElementById('sbOverlay');
\"\"\"
""","""old = \"\"\"    sidebar.classList.toggle('open');
    if (overlay) overlay.classList.toggle('open');
\"\"\"
new = \"\"\"    sidebar.classList.toggle('open');
    const menuButton = document.querySelector('.mobile-school-menu');
    if (menuButton) menuButton.setAttribute('aria-expanded', sidebar.classList.contains('open') ? 'true' : 'false');
    if (overlay) overlay.classList.toggle('open');
\"\"\"
""")
s=s.replace("""old = \"\"\"    if (sidebar) sidebar.classList.remove('open');
    const menuButton = document.querySelector('.mobile-school-menu');
    if (menuButton) menuButton.setAttribute('aria-expanded', 'false');
    if (overlay) overlay.classList.remove('open');
\"\"\"
""","""old = \"\"\"    if (sidebar) sidebar.classList.remove('open');
    if (overlay) overlay.classList.remove('open');
\"\"\"
new = \"\"\"    if (sidebar) sidebar.classList.remove('open');
    const menuButton = document.querySelector('.mobile-school-menu');
    if (menuButton) menuButton.setAttribute('aria-expanded', 'false');
    if (overlay) overlay.classList.remove('open');
\"\"\"
""")
# Insert a click-handler exclusion for the new logo trigger.
s=s.replace("""    const hamburger = document.querySelector('.hamburger');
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
f.write_text(s,encoding="utf-8")
print("SCRIPT_UPDATED")
