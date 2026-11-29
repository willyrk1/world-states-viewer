"""Assemble index.html from head.html + data.js + app.js (single self-contained page)."""
from pathlib import Path

here = Path(__file__).parent
head = (here / "head.html").read_text(encoding="utf-8")
data = (here / "data.js").read_text(encoding="utf-8")
app = (here / "app.js").read_text(encoding="utf-8")
(here / "index.html").write_text(
    f"{head}<script>\n{data}\n</script>\n<script>\n{app}\n</script>\n</body>\n</html>\n",
    encoding="utf-8",
)
print("wrote index.html")
