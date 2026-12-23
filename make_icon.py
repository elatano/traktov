"""Genera assets/icon.ico (ícono del ejecutable)."""
import os

from PIL import Image, ImageDraw, ImageFont

os.makedirs("assets", exist_ok=True)
img = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle((8, 8, 248, 248), radius=44, fill=(23, 25, 21, 255), outline=(199, 183, 122, 255), width=10)
try:
    font = ImageFont.truetype("arialbd.ttf", 120)
except OSError:
    font = ImageFont.load_default()
d.text((128, 132), "T", fill=(199, 183, 122, 255), font=font, anchor="mm")
img.save("assets/icon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print("assets/icon.ico")
