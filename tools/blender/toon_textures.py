"""Textures et signalétique stylisées de la clinique Quérix (couleurs chaudes, formes arrondies)."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import random, math, sys
OUT = sys.argv[1]; FD = sys.argv[2]
F = lambda s, w='800ExtraBold/Nunito_800ExtraBold': ImageFont.truetype(f'{FD}/{w}.ttf', s)
random.seed(7)
def noise(img, amt, scale=1):
    w, h = img.size; n = Image.effect_noise((w // scale, h // scale), amt).resize((w, h), Image.BICUBIC).convert('L')
    return Image.composite(img, Image.new('RGB', img.size, (0, 0, 0)), Image.eval(n, lambda v: 255 - max(0, 128 - v) // 3))
# --- sol : grandes dalles chaudes et polies, joints fins
S = 1024; img = Image.new('RGB', (S, S)); d = ImageDraw.Draw(img); T = S // 4
cols = [(201, 192, 186), (189, 181, 178), (206, 198, 190), (194, 186, 182)]
for i in range(4):
    for j in range(4):
        c = random.choice(cols); d.rectangle([i * T, j * T, (i + 1) * T, (j + 1) * T], fill=c)
        for k in range(14):  # légères marbrures
            x, y = random.randint(i * T, (i + 1) * T), random.randint(j * T, (j + 1) * T)
            d.ellipse([x - 40, y - 12, x + 40, y + 12], fill=tuple(max(0, v - random.randint(4, 10)) for v in c))
img = img.filter(ImageFilter.GaussianBlur(6)); d = ImageDraw.Draw(img)
for i in range(5): d.line([(i * T, 0), (i * T, S)], fill=(150, 142, 140), width=5); d.line([(0, i * T), (S, i * T)], fill=(150, 142, 140), width=5)
img.save(f'{OUT}/floor.png')
# --- bois chaud stylisé
img = Image.new('RGB', (512, 512), (176, 112, 62)); d = ImageDraw.Draw(img)
for y in range(0, 512, 3):
    t = math.sin(y * 0.09) * 0.5 + math.sin(y * 0.031 + 1) * 0.5
    d.line([(0, y), (512, y)], fill=(int(180 + 16 * t), int(116 + 12 * t), int(64 + 8 * t)), width=3)
for k in range(9):
    y = random.randint(0, 512); d.line([(0, y), (512, y + random.randint(-6, 6))], fill=(150, 92, 48), width=2)
img.filter(ImageFilter.GaussianBlur(1.2)).save(f'{OUT}/wood.png')
# --- enduit crème
img = Image.new('RGB', (512, 512), (240, 228, 210)); img = Image.blend(img, Image.effect_noise((512, 512), 18).convert('RGB').filter(ImageFilter.GaussianBlur(2)), 0.06)
img.save(f'{OUT}/plaster.png')
# --- icônes
NAVY, TEAL, WHITE = (24, 52, 92), (22, 92, 112), (255, 255, 255)
def icon(d, kind, cx, cy, r, col=WHITE):
    w = max(6, r // 7)
    if kind == 'cal':
        d.rounded_rectangle([cx - r, cy - r * .8, cx + r, cy + r], r // 4, outline=col, width=w)
        d.rectangle([cx - r, cy - r * .8, cx + r, cy - r * .3], fill=col)
        for k in (-1, 1): d.rounded_rectangle([cx + k * r * .5 - w, cy - r * 1.05, cx + k * r * .5 + w, cy - r * .6], w, fill=col)
        for i in range(4):
            for j in range(3): d.rounded_rectangle([cx - r * .75 + i * r * .42, cy - r * .1 + j * r * .35, cx - r * .5 + i * r * .42, cy + r * .12 + j * r * .35], 3, fill=col)
    elif kind == 'shield':
        pts = [(cx, cy - r), (cx + r * .85, cy - r * .65), (cx + r * .75, cy + r * .2), (cx, cy + r), (cx - r * .75, cy + r * .2), (cx - r * .85, cy - r * .65)]
        d.line(pts + [pts[0]], fill=col, width=w, joint='curve'); d.line([(cx - r * .38, cy), (cx - r * .08, cy + r * .3), (cx + r * .42, cy - r * .3)], fill=col, width=w + 2, joint='curve')
    elif kind == 'globe':
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=col, width=w); d.ellipse([cx - r * .45, cy - r, cx + r * .45, cy + r], outline=col, width=w - 2)
        d.line([(cx - r, cy), (cx + r, cy)], fill=col, width=w - 2); d.arc([cx - r * .9, cy - r * 1.3, cx + r * .9, cy - r * .2], 20, 160, fill=col, width=w - 2); d.arc([cx - r * .9, cy + r * .2, cx + r * .9, cy + r * 1.3], 200, 340, fill=col, width=w - 2)
    elif kind == 'card':
        d.rounded_rectangle([cx - r * 1.1, cy - r * .75, cx + r * 1.1, cy + r * .75], r // 5, outline=col, width=w)
        d.ellipse([cx - r * .8, cy - r * .45, cx - r * .25, cy + r * .1], fill=col); d.pieslice([cx - r * .95, cy + r * .05, cx - r * .1, cy + r * .9], 180, 360, fill=col)
        for k in range(3): d.rounded_rectangle([cx + r * .05, cy - r * .35 + k * r * .3, cx + r * .85, cy - r * .22 + k * r * .3], 4, fill=col)
    elif kind == 'steth':
        d.arc([cx - r * .8, cy - r, cx + r * .2, cy + r * .2], 0, 180, fill=col, width=w); 
        for x in (cx - r * .8, cx + r * .2): d.line([(x, cy - r * .4), (x, cy - r)], fill=col, width=w)
        d.arc([cx - r * .3, cy - r * .2, cx + r * .9, cy + r * .9], 90, 180, fill=col, width=w); d.line([(cx + r * .3, cy + r * .9), (cx + r * .6, cy + r * .9)], fill=col, width=w)
        d.ellipse([cx + r * .55, cy + r * .2, cx + r * 1.05, cy + r * .7], outline=col, width=w)
    elif kind == 'cross':
        a = r * .36; d.rounded_rectangle([cx - a, cy - r, cx + a, cy + r], a // 2, fill=col); d.rounded_rectangle([cx - r, cy - a, cx + r, cy + a], a // 2, fill=col)
STATIONS = [('1', 'Année de', 'naissance', 'cal'), ('2', 'Preuves', "d'immunité", 'shield'), ('3', 'Vaccins', 'hors pays', 'globe'), ('4', 'Profil', 'Panorama', 'card'), ('5', 'Symptômes', '', 'steth')]
for num, l1, l2, ic in STATIONS:
    W, H = 1024, 640; img = Image.new('RGB', (W, H), NAVY); d = ImageDraw.Draw(img)
    for y in range(H): d.line([(0, y), (W, y)], fill=tuple(int(a + (b - a) * y / H) for a, b in zip((34, 74, 118), (20, 44, 80))))
    d.ellipse([W / 2 - 230, 40, W / 2 - 110, 160], outline=WHITE, width=10); d.text((W / 2 - 170, 100), num, font=F(84), fill=WHITE, anchor='mm')
    icon(d, ic, W / 2 + 120, 108, 64)
    if l2: d.text((W / 2, 300), l1, font=F(118), fill=WHITE, anchor='mm'); d.text((W / 2, 440), l2, font=F(118), fill=WHITE, anchor='mm')
    else: d.text((W / 2, 360), l1, font=F(128), fill=WHITE, anchor='mm')
    img.save(f'{OUT}/station_{num}.png')
# --- grande enseigne d'accueil (fictive)
W, H = 1536, 1024; img = Image.new('RGB', (W, H), (247, 241, 232)); d = ImageDraw.Draw(img)
d.rounded_rectangle([90, 120, 330, 360], 50, fill=(29, 78, 160)); icon(d, 'cross', 210, 240, 80)
d.text((380, 250), 'CLSC', font=F(220, '900Black/Nunito_900Black'), fill=(29, 62, 128), anchor='lm')
d.text((390, 410), 'Quérix', font=F(130), fill=(29, 62, 128), anchor='lm')
for i, t in enumerate(['Vaccination', 'Infectiologie', 'Santé publique']): d.text((130, 600 + i * 130), t, font=F(104), fill=(36, 72, 130), anchor='lm')
d.text((130, 960), 'Établissement fictif · formation', font=F(46), fill=(120, 120, 130), anchor='lm')
img.save(f'{OUT}/sign_clsc.png')
# --- écran file d'attente
W, H = 1024, 640; img = Image.new('RGB', (W, H), (14, 30, 66)); d = ImageDraw.Draw(img)
d.rectangle([0, 0, W, 140], fill=(28, 70, 150)); d.text((40, 70), "File d'attente", font=F(84), fill=WHITE, anchor='lm')
for i, (a, b) in enumerate([('A023', 'Poste 3'), ('A022', 'Poste 1'), ('A021', 'Poste 2')]):
    y = 230 + i * 145; d.text((60, y), a, font=F(96), fill=(140, 200, 255), anchor='lm'); d.text((W - 60, y), b, font=F(80), fill=WHITE, anchor='rm')
img.save(f'{OUT}/screen_queue.png')
# --- panneau suspendu
W, H = 1024, 384; img = Image.new('RGB', (W, H), (26, 56, 104)); d = ImageDraw.Draw(img)
d.text((W / 2 - 30, 130), 'Parcours de', font=F(92), fill=WHITE, anchor='mm'); d.text((W / 2 - 30, 250), 'vaccination', font=F(92), fill=WHITE, anchor='mm')
d.polygon([(880, 90), (960, 190), (910, 190), (910, 300), (850, 300), (850, 190), (800, 190)], fill=WHITE)
img.save(f'{OUT}/sign_route.png')
# --- façade d'accueil
W, H = 1024, 320; img = Image.new('RGB', (W, H), (255, 255, 255)); d = ImageDraw.Draw(img)
d.rounded_rectangle([40, 60, 240, 260], 40, fill=(29, 78, 160)); icon(d, 'cross', 140, 160, 66)
d.text((290, 120), 'Accueil', font=F(110), fill=(29, 62, 128), anchor='lm'); d.text((292, 230), 'Vaccination', font=F(80), fill=(36, 72, 130), anchor='lm')
img.save(f'{OUT}/reception_front.png')
# --- écran d'ordinateur
W, H = 512, 320; img = Image.new('RGB', (W, H), (40, 110, 190)); d = ImageDraw.Draw(img)
d.rectangle([0, 0, W, 50], fill=(24, 60, 120))
for k in range(5): d.rounded_rectangle([30, 80 + k * 44, 30 + random.randint(200, 440), 106 + k * 44], 8, fill=(170, 215, 255))
img.save(f'{OUT}/screen_pc.png')
print('ok')
