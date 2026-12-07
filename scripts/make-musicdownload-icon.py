"""Icono de CoffeeMusicDownload: una corchea blanca con una flecha de descarga, sobre un cuadrado
redondeado frambuesa. Escribe CoffeeWorks_Icon/CoffeeMusicDownload.{ico,png} y lo copia al Launcher
y a la app.

Uso: python3 scripts/make-musicdownload-icon.py
"""

import shutil
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
S = 4
SIZE = 256 * S
SIZES = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
NAME = "CoffeeMusicDownload"


def box(x0, y0, x1, y1):
    return [x0 * S, y0 * S, x1 * S, y1 * S]


def pts(*xy):
    return [(x * S, y * S) for x, y in xy]


img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))

# Fondo: degradado frambuesa (#e64980 → #c2255c → #8f1a45)
fondo = Image.new("RGBA", (SIZE, SIZE))
fd = ImageDraw.Draw(fondo)
for y in range(SIZE):
    t = y / SIZE
    a, b = ((0xE6, 0x49, 0x80), (0xC2, 0x25, 0x5C)) if t < 0.5 else ((0xC2, 0x25, 0x5C), (0x8F, 0x1A, 0x45))
    u = t * 2 if t < 0.5 else (t - 0.5) * 2
    fd.line([(0, y), (SIZE, y)], fill=tuple(int(a[i] + (b[i] - a[i]) * u) for i in range(3)) + (255,))
mascara = Image.new("L", (SIZE, SIZE), 0)
ImageDraw.Draw(mascara).rounded_rectangle(box(8, 8, 248, 248), radius=52 * S, fill=255)
img.paste(fondo, (0, 0), mascara)

BLANCO = (255, 255, 255, 255)
SOMBRA = (70, 8, 30, 90)

def nota(d, color, dx=0, dy=0):
    # Dos cabezas de nota unidas por una barra (semicorcheas)
    d.ellipse(box(52 + dx, 150 + dy, 102 + dx, 188 + dy), fill=color)
    d.ellipse(box(122 + dx, 132 + dy, 172 + dx, 170 + dy), fill=color)
    d.rectangle(box(90 + dx, 64 + dy, 102 + dx, 170 + dy), fill=color)
    d.rectangle(box(160 + dx, 46 + dy, 172 + dx, 152 + dy), fill=color)
    d.polygon(pts((90 + dx, 64 + dy), (172 + dx, 46 + dy), (172 + dx, 74 + dy), (90 + dx, 92 + dy)), fill=color)


capa = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
nota(ImageDraw.Draw(capa), SOMBRA, 3, 6)
img.alpha_composite(capa)
d = ImageDraw.Draw(img)
nota(d, BLANCO)

# Insignia de descarga: círculo blanco con flecha frambuesa (abajo a la derecha)
cx, cy, r = 186, 188, 40
sombra = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
ImageDraw.Draw(sombra).ellipse(box(cx - r + 3, cy - r + 6, cx + r + 3, cy + r + 6), fill=SOMBRA)
img.alpha_composite(sombra)
d = ImageDraw.Draw(img)
d.ellipse(box(cx - r, cy - r, cx + r, cy + r), fill=BLANCO)
F = (194, 37, 92, 255)
d.rectangle(box(cx - 7, cy - 24, cx + 7, cy + 4), fill=F)
d.polygon(pts((cx - 20, cy), (cx + 20, cy), (cx, cy + 20)), fill=F)
d.rounded_rectangle(box(cx - 22, cy + 22, cx + 22, cy + 28), radius=3 * S, fill=F)

icon = img.resize((256, 256), Image.LANCZOS)
out = ROOT / "CoffeeWorks_Icon"
icon.save(out / f"{NAME}.ico", sizes=SIZES)
icon.save(out / f"{NAME}.png")
shutil.copy(out / f"{NAME}.ico", ROOT / "public" / "icons" / f"{NAME}.ico")
app = ROOT / NAME
shutil.copy(out / f"{NAME}.ico", app / "public" / "app-icon.ico")
icon.save(app / "public" / "app-icon.png")
shutil.copy(out / f"{NAME}.ico", app / "src-tauri" / "icons" / "icon.ico")
icon.save(app / "src-tauri" / "icons" / "icon.png")
print(f"Icono creado: {NAME}")
