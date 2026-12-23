import os
import re
import json
import zipfile
from collections import deque
import numpy as np
from PIL import Image, ImageFilter
import vtracer

ART = r'D:\Users\81358067\.gemini\antigravity\brain\6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0'
WORK = os.path.join(ART, r'scratch\pilot_pipeline\hair01_work')
OUT_PKG = r'd:\Users\81358067\Desktop\Mad Earth\Mad-Earth\portraits_refs\hair_01_punk'
OUT_SVG = os.path.join(OUT_PKG, 'svg')
OUT_ZIP = r'd:\Users\81358067\Desktop\Mad Earth\Mad-Earth\portraits_refs\hair_01_punk.zip'

FRONT_SRC = os.path.join(ART, 'hair01_front_clean_1798045245688.jpg')
BACK_SRC = os.path.join(ART, 'hair01_back_clean_1798045246427.jpg')
os.makedirs(WORK, exist_ok=True)
os.makedirs(OUT_SVG, exist_ok=True)


def flood_fill_exterior(passable):
    H, W = passable.shape
    ext = np.zeros((H, W), dtype=bool)
    q = deque()
    for x in range(W):
        if passable[0, x]:
            ext[0, x] = True
            q.append((0, x))
        if passable[H - 1, x]:
            ext[H - 1, x] = True
            q.append((H - 1, x))
    for y in range(H):
        if passable[y, 0] and not ext[y, 0]:
            ext[y, 0] = True
            q.append((y, 0))
        if passable[y, W - 1] and not ext[y, W - 1]:
            ext[y, W - 1] = True
            q.append((y, W - 1))
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < H and 0 <= nx < W and passable[ny, nx] and not ext[ny, nx]:
                ext[ny, nx] = True
                q.append((ny, nx))
    return ext


def erode(mask_bool, r=2):
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L').filter(ImageFilter.MinFilter(r * 2 + 1))
    return np.array(im) > 128


def smooth_mask(mask_bool, radius_1x=1.4, thresh=128):
    if not np.any(mask_bool) or radius_1x <= 0:
        return mask_bool
    H, W = mask_bool.shape
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L')
    up = im.resize((W * 2, H * 2), Image.Resampling.BILINEAR)
    blurred = up.filter(ImageFilter.GaussianBlur(radius=radius_1x * 2.0))
    down = blurred.resize((W, H), Image.Resampling.BILINEAR)
    return np.array(down) >= thresh


def bake_translate_into_d(d, tr):
    """
    Aplica transform="translate(tx,ty)" diretamente nas coordenadas absolutas do path `d`,
    garantindo caminho fechado (começa com M e termina com Z) sem precisar de atributo transform.
    """
    tx, ty = 0.0, 0.0
    if tr:
        m = re.search(r'translate\(\s*([-\d.eE+]+)(?:[\s,]+([-\d.eE+]+))?\s*\)', tr)
        if m:
            tx = float(m.group(1))
            ty = float(m.group(2)) if m.group(2) is not None else 0.0

    # VTracer bw spline gera comandos M, L, C, Z (absolutos ou relativos)
    # Faz parse completo de comandos SVG para somar (tx, ty) apenas nas coordenadas absolutas!
    tokens = re.findall(r'[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?', d)
    out = []
    i = 0
    cmd = None
    def fmt(v):
        r = round(v, 1)
        if abs(r - round(r)) < 1e-6:
            return str(int(round(r)))
        return f'{r:.1f}'

    while i < len(tokens):
        tok = tokens[i]
        if re.match(r'^[A-Za-z]$', tok):
            cmd = tok
            out.append(cmd)
            i += 1
            if cmd in ('Z', 'z'):
                continue
        if cmd in ('M', 'L', 'T'):
            x, y = float(tokens[i]), float(tokens[i + 1])
            out.append(f'{fmt(x + tx)} {fmt(y + ty)}')
            i += 2
            if cmd == 'M':
                cmd = 'L'
        elif cmd in ('m', 'l', 't'):
            x, y = float(tokens[i]), float(tokens[i + 1])
            out.append(f'{fmt(x)} {fmt(y)}')
            i += 2
            if cmd == 'm':
                cmd = 'l'
        elif cmd == 'H':
            out.append(fmt(float(tokens[i]) + tx))
            i += 1
        elif cmd == 'h':
            out.append(fmt(float(tokens[i])))
            i += 1
        elif cmd == 'V':
            out.append(fmt(float(tokens[i]) + ty))
            i += 1
        elif cmd == 'v':
            out.append(fmt(float(tokens[i])))
            i += 1
        elif cmd == 'C':
            pts = [float(tokens[i + k]) for k in range(6)]
            out.append(' '.join(fmt(pts[k] + (tx if k % 2 == 0 else ty)) for k in range(6)))
            i += 6
        elif cmd == 'c':
            pts = [float(tokens[i + k]) for k in range(6)]
            out.append(' '.join(fmt(pts[k]) for k in range(6)))
            i += 6
        elif cmd in ('S', 'Q'):
            pts = [float(tokens[i + k]) for k in range(4)]
            out.append(' '.join(fmt(pts[k] + (tx if k % 2 == 0 else ty)) for k in range(4)))
            i += 4
        elif cmd in ('s', 'q'):
            pts = [float(tokens[i + k]) for k in range(4)]
            out.append(' '.join(fmt(pts[k]) for k in range(4)))
            i += 4
        else:
            out.append(tokens[i])
            i += 1

    res = ' '.join(out).strip()
    if not res.endswith(('Z', 'z')):
        res += ' Z'
    return res


def trace_mask(mask_bool, tag, profile='shape'):
    if not np.any(mask_bool):
        return []
    arr = np.where(mask_bool[:, :, None], np.uint8(0), np.uint8(255))
    arr = np.repeat(arr, 3, axis=2)
    png_p = os.path.join(WORK, f'{tag}.png')
    svg_p = os.path.join(WORK, f'{tag}.svg')
    Image.fromarray(arr, 'RGB').save(png_p)

    cfg = vtracer.Config.bw()
    cfg.mode = 'spline'
    cfg.path_precision = 1
    cfg.optimize = 1
    if profile == 'base':
        cfg.filter_speckle = 14
        cfg.corner_threshold = 65
        cfg.length_threshold = 4.5
        cfg.splice_threshold = 50
    elif profile == 'ink':
        cfg.filter_speckle = 3
        cfg.corner_threshold = 48
        cfg.length_threshold = 2.8
        cfg.splice_threshold = 40
    else:
        cfg.filter_speckle = 6
        cfg.corner_threshold = 58
        cfg.length_threshold = 3.6
        cfg.splice_threshold = 45

    vtracer.convert_file(png_p, svg_p, config=cfg)
    with open(svg_p, 'r', encoding='utf-8') as f:
        txt = f.read()

    paths = []
    for m in re.finditer(r'<path\s+([^>]+)/?>', txt):
        attrs = m.group(1)
        fm = re.search(r'fill="([^"]+)"', attrs)
        if fm and fm.group(1).lower() in ('#fff', '#ffffff', 'white', 'rgb(255,255,255)'):
            continue
        dm = re.search(r'd="([^"]+)"', attrs)
        if not dm:
            continue
        d = dm.group(1)
        if d.startswith('M0 0 L1080 0 L1080 1440 L0 1440'):
            continue
        tm = re.search(r'transform="([^"]+)"', attrs)
        baked = bake_translate_into_d(d, tm.group(1) if tm else '')
        # Garante compatibilidade estrita com pilot-svg.js: ^[Mm][...]+[Zz]$
        if re.match(r'^[Mm][MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+[Zz]$', baked):
            paths.append(baked)
    return paths


def make_right_rim_mask(alpha_mask, thickness=18, inset=10):
    rim = np.zeros_like(alpha_mask)
    ys = np.where(alpha_mask.any(axis=1))[0]
    if len(ys) < 10:
        return rim
    y0, y1 = ys.min(), ys.max()
    span = max(1, y1 - y0)
    for y in range(y0 + int(span * 0.06), y1 - int(span * 0.06)):
        xs = np.where(alpha_mask[y])[0]
        if len(xs) < 40:
            continue
        x_right = xs.max()
        if x_right >= 1070:
            continue
        t = (y - y0) / span
        taper = np.sin(np.clip(t, 0.0, 1.0) * np.pi) ** 0.55
        w = max(4, int(round(thickness * taper)))
        x_a = max(0, x_right - inset - w)
        x_b = max(0, x_right - inset)
        if x_b > x_a:
            rim[y, x_a:x_b] = True
    return rim & alpha_mask


def load_placed(src_path, scale=0.95, dx=26, dy=-6):
    im = Image.open(src_path).convert('RGB').resize((1080, 1440), Image.Resampling.LANCZOS)
    nw, nh = int(round(1080 * scale)), int(round(1440 * scale))
    up = im.resize((nw, nh), Image.Resampling.LANCZOS)
    c = Image.new('RGB', (1080, 1440), (255, 255, 255))
    ox = int(round((1080 - nw) / 2.0 + dx))
    oy = int(round((1440 - nh) / 2.0 + dy))
    c.paste(up, (ox, oy))
    return np.array(c, dtype=np.float32)


def get_fg(rgb):
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
    is_w = (r > 236) & (g > 234) & (b > 230) & (sat < 18)
    return ~flood_fill_exterior(is_w)


def build_svg(role_name, layer_dict):
    # Cores sólidas de prévia compatíveis com Affinity/Inkscape/Browser e com pilot-svg.js
    fills = {
        'base': '#653928',
        'shade': '#000000',
        'shine': '#ffffff',
        'rim': '#ff28b6',
        'ink': '#100b13',
    }
    order = ['base', 'shade', 'shine', 'rim', 'ink']
    groups = []
    present = []
    for key in order:
        ps = layer_dict.get(key) or []
        if not ps:
            continue
        present.append(key)
        paths_xml = ''.join(f'<path d="{d}"/>' for d in ps)
        groups.append(f'  <g id="{role_name}_{key}" fill="{fills[key]}">{paths_xml}</g>')
    xml = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440" width="1080" height="1440">\n'
        + '\n'.join(groups)
        + '\n</svg>\n'
    )
    return xml, present


def main():
    f_rgb = load_placed(FRONT_SRC, scale=0.965, dx=22, dy=-40)
    b_rgb = load_placed(BACK_SRC, scale=0.965, dx=22, dy=-40)

    f_fg = smooth_mask(get_fg(f_rgb), radius_1x=1.4)
    b_fg = smooth_mask(get_fg(b_rgb), radius_1x=1.4)

    fy, fx = np.where(f_fg)
    by, bx = np.where(b_fg)
    print(f'Front bbox: x={fx.min()}..{fx.max()}, y={fy.min()}..{fy.max()}')
    print(f'Back  bbox: x={bx.min()}..{bx.max()}, y={by.min()}..{by.max()}')

    # ==================== FRONT LAYERS ====================
    fr, fg_c, fb = f_rgb[:, :, 0], f_rgb[:, :, 1], f_rgb[:, :, 2]
    flum = 0.299 * fr + 0.587 * fg_c + 0.114 * fb
    # Tom médio do cabelo castanho em front
    mid_pix = f_fg & (flum > 65) & (flum < 145)
    hair_lum = float(np.median(flum[mid_pix])) if np.any(mid_pix) else 95.0
    print(f'Front hair mid lum: {hair_lum:.1f}')

    # Base termina sob o centro do traço (erode 3px da borda externa -> zero vazamento além do ink!)
    f_base_m = erode(f_fg, 3)
    f_ink_m = smooth_mask(f_fg & (flum < 52), radius_1x=0.75) & f_fg
    f_in = erode(f_fg, 4)
    f_shade_m = smooth_mask(f_in & (~f_ink_m) & (flum >= 52) & (flum < hair_lum - 14), radius_1x=1.1) & f_in & (~f_ink_m)
    f_shine_m = smooth_mask(f_in & (~f_ink_m) & (flum > hair_lum + 22), radius_1x=1.1) & f_in & (~f_ink_m)
    f_rim_m = smooth_mask(make_right_rim_mask(f_fg, thickness=18, inset=10), radius_1x=1.2) & f_in & (~f_ink_m)

    front_layers = {
        'base': trace_mask(f_base_m, 'front_base', 'base'),
        'shade': trace_mask(f_shade_m, 'front_shade', 'shape'),
        'shine': trace_mask(f_shine_m, 'front_shine', 'shape'),
        'rim': trace_mask(f_rim_m, 'front_rim', 'shape'),
        'ink': trace_mask(f_ink_m, 'front_ink', 'ink'),
    }
    print('Front paths:', {k: len(v) for k, v in front_layers.items()})

    # ==================== BACK LAYERS ====================
    br, bg_c, bb = b_rgb[:, :, 0], b_rgb[:, :, 1], b_rgb[:, :, 2]
    blum = 0.299 * br + 0.587 * bg_c + 0.114 * bb
    b_mid = b_fg & (blum > 55) & (blum < 130)
    b_hair_lum = float(np.median(blum[b_mid])) if np.any(b_mid) else 78.0
    print(f'Back hair mid lum: {b_hair_lum:.1f}')

    # Back mass sólida (erode 3px sob o traço), com sombra escura no interior atrás da cabeça para dar profundidade 2.5D!
    b_base_m = erode(b_fg, 3)
    b_ink_m = smooth_mask(b_fg & (blum < 46), radius_1x=0.75) & b_fg
    b_in = erode(b_fg, 4)
    b_shade_m = smooth_mask(b_in & (~b_ink_m) & (blum < b_hair_lum + 8), radius_1x=1.2) & b_in & (~b_ink_m)
    b_rim_m = smooth_mask(make_right_rim_mask(b_fg, thickness=16, inset=10), radius_1x=1.2) & b_in & (~b_ink_m)

    back_layers = {
        'base': trace_mask(b_base_m, 'back_base', 'base'),
        'shade': trace_mask(b_shade_m, 'back_shade', 'shape'),
        'rim': trace_mask(b_rim_m, 'back_rim', 'shape'),
        'ink': trace_mask(b_ink_m, 'back_ink', 'ink'),
    }
    print('Back paths: ', {k: len(v) for k, v in back_layers.items()})

    front_xml, front_present = build_svg('front', front_layers)
    back_xml, back_present = build_svg('back', back_layers)

    front_path = os.path.join(OUT_SVG, 'front.svg')
    back_path = os.path.join(OUT_SVG, 'back.svg')
    with open(front_path, 'w', encoding='utf-8') as f:
        f.write(front_xml)
    with open(back_path, 'w', encoding='utf-8') as f:
        f.write(back_xml)
    print(f'Saved {front_path} ({os.path.getsize(front_path)//1024} KB) | layers={front_present}')
    print(f'Saved {back_path} ({os.path.getsize(back_path)//1024} KB) | layers={back_present}')

    # ==================== MANIFEST.JSON (v1 compatível com pilot-package.js + pilot-svg.js) ====================
    manifest = {
        'version': 1,
        'id': 'hair_01_punk',
        'category': 'hair',
        'viewBox': [0, 0, 1080, 1440],
        'preview': 'preview.png',
        'tags': ['punk', 'spiky', 'assimetrico'],
        'frequency': 1,
        'files': [
            {
                'path': 'svg/front.svg',
                'pose': 'front',
                'anchor': [540, 349],
                'layers': front_present,
                'qa': 'revisar',
                'notes': 'Cabelo #1 (Linha 1, Coluna 1) — franja e topo espetado frontal. Aguardando revisão do autor.',
            },
            {
                'path': 'svg/back.svg',
                'pose': 'back',
                'anchor': [540, 560],
                'layers': back_present,
                'qa': 'revisar',
                'notes': 'Volume traseiro sólido atrás do crânio e nuca para giro 2.5D sem fresta.',
            },
        ],
    }
    manifest_path = os.path.join(OUT_PKG, 'manifest.json')
    with open(manifest_path, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print('Saved:', manifest_path)


if __name__ == '__main__':
    main()
