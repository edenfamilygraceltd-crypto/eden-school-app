from pathlib import Path
import re
html=Path(r"C:\Users\graph\Documents\directeur portaille\teacher_clean.html").read_text(encoding="utf-8")
blocks=re.findall(r'<script([^>]*)>(.*?)</script>',html,re.I|re.S)
js=[body for attrs,body in blocks if "src=" not in attrs.lower() and "application/ld+json" not in attrs.lower()]
Path(r"C:\Users\graph\Documents\directeur portaille\_teacher_inline_check.js").write_text("\\n;\\n".join(js),encoding="utf-8")
print("INLINE_JS_BLOCKS",len(js))
