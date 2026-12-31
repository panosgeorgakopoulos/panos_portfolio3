# Two small pictures made once from the baked plates, so that fireworks can light the scene and pass behind the trees:
#   core_normal.webp  which way each surface faces (from core_depth.webp), rgb = xyz * .5 + .5, black where there is only sky
#   sky.webp          white where the night sky is open (from wide_moon.webp)
# Run from the repo root: python3 xmas/globe/bake/light.py   (needs numpy and Pillow)
import numpy as np
from PIL import Image, ImageFilter

P = 'public/xmas/globe/plates/'
FWD, UP = np.array([0, -.09260, -.99570]), np.array([0, .99570, -.09260])

d2 = np.asarray(Image.open(P + 'core_depth.webp').convert('RGB')).astype(np.float64)
k = (d2[..., 0] * 256 + d2[..., 1]) / 65535
n = k.shape[0]
far = k > .9995
dist = 5.8 + 3.6 * k
u = (np.arange(n) + .5) / n
tx, ty = (u * 2 - 1) * .225, (1 - 2 * u) * .225
TX, TY = np.meshgrid(tx, ty)
pos = dist[..., None] * (FWD + TX[..., None] * np.array([1, 0, 0]) + TY[..., None] * UP)

def slope(a, axis):
    """the smaller of the two one-sided differences, so that edges do not smear"""
    f = np.roll(a, -2, axis) - a; b = a - np.roll(a, 2, axis)
    pick = np.linalg.norm(f, axis=-1) < np.linalg.norm(b, axis=-1)
    return np.where(pick[..., None], f, b)
N = np.cross(slope(pos, 1), -slope(pos, 0))
N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
N[np.isnan(N)] = 0
# a light blur within the surface
w = (~far).astype(np.float64)
def blur(a, r):
    return sum(np.roll(a, (i, j), (0, 1)) for i in range(-r, r + 1) for j in range(-r, r + 1)) / (2 * r + 1) ** 2
W = blur(w[..., None], 1)
S = blur(N * w[..., None], 1) / np.maximum(W, 1e-3)
S /= np.maximum(np.linalg.norm(S, axis=-1, keepdims=True), 1e-9)
out = np.where(far[..., None], 0, np.clip((S * .5 + .5) * 254 + 1, 1, 255)).astype(np.uint8)
Image.fromarray(out).save(P + 'core_normal.webp', quality=88, method=6)

m = np.asarray(Image.open(P + 'wide_moon.webp').convert('RGB')).astype(np.float64)
h = m.shape[0]
# the sky has one colour per row, which most of the row still shows down to y = .40; below that it hardly changes.
# Trees are darker or whiter than it, and whatever lies below the top of a tree is tree
rows = np.arange(h)
last = int(h * .403)
ref = np.median(m, 1); ref[last:] = ref[last]
diff = np.abs(m - ref[:, None]).max(-1)
floor = np.full(h, 5.); floor[int(h * .392):int(h * .61)] = 14 # the haze over the hills behind the village is no tree
tree = np.clip((diff - floor) / 9, 0, 1)
tree[:int(h * .30)] = 0
# what stands in the globe hides nothing here (the engine knows its depth): only what is behind it counts
near = Image.fromarray(((dist < 8.4) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))
side = round(h * .225 / .62)
globe = Image.new('L', (h, h)); globe.paste(near.resize((side, side)), ((h - side) // 2, (h - side) // 2))
tree[np.asarray(globe.filter(ImageFilter.MaxFilter(9))) > 40] = 0
tree = np.maximum.accumulate(tree, 0)
ground = np.clip((rows[:, None] - h * .425) / (h * .018), 0, 1)
sky = 1 - np.maximum(tree, ground)
img = Image.fromarray((sky * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)).resize((768, 768), Image.LANCZOS)
img.save(P + 'sky.webp', quality=80, method=6)
