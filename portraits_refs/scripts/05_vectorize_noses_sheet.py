import os
import re
import json
from collections import deque
import numpy as np
from PIL import Image, ImageFilter
import vtracer

SRC = r'D:\Users\81358067\.gemini\antigravity\brain\6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0\.user_uploaded\media_1797946955425_a4f403e8.jpg'
WORK = r'D:\Users\81358067\.gemini\antigravity\brain\6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0\scratch\pilot_pipeline\noses_work'
OUT_DIR = r'd:\Users\81358067\Desktop\Mad Earth\Mad-Earth\game\public\portraits\assets\noses_sheet'
os.makedirs(WORK, exist_ok=True)
os.makedirs(OUT_DIR, exist_ok=True)

NOSE_META = [
    ('hq_narrow', 'Fino Reto (HQ)', 'F'),
    ('hq_broad', 'Largo Forte (HQ)', 'M'),
    ('hq_aquiline', 'Aquilino Marcado (HQ)', 'M'),
]


def find_bands(proj_bool, min_gap=20, min_len=25):
    bands = []
    in_b = False
    st = 0
    for i, v in enumerate(proj_bool):
        if v and not in_b:
            st = i
            in_b = True
        elif not v and in_b:
            if i - st >= min_len:
                if bands and st - bands[-1][1] < min_gap:
                    bands[-1] = (bands[-1][0], i)
                else:
                    bands.append((st, i))
            in_b = False
    if in_b and len(proj_bool) - st >= min_len:
        bands.append((st, len(proj_bool)))
    return bands


def flood_fill_exterior(white_mask):
    H, W = white_mask.shape
    ext = np.zeros((H, W), dtype=bool)
    q = deque()
    for x in range(W):
        if white_mask[0, x]:
            ext[0, x] = True
            q.append((0, x))
        if white_mask[H - 1, x]:
            ext[H - 1, x] = True
            q.append((H - 1, x))
    for y in range(H):
        if white_mask[y, 0] and not ext[y, 0]:
            ext[y, 0] = True
            q.append((y, 0))
        if white_mask[y, W - 1] and not ext[y, W - 1]:
            ext[y, W - 1] = True
            q.append((y, W - 1))
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < H and 0 <= nx < W and white_mask[ny, nx] and not ext[ny, nx]:
                ext[ny, nx] = True
                q.append((ny, nx))
    return ext


def erode(mask_bool, r=3):
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L').filter(ImageFilter.MinFilter(r * 2 + 1))
    return np.array(im) > 128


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
    if profile == 'ink':
        cfg.filter_speckle = 2
        cfg.corner_threshold = 42
        cfg.length_threshold = 2.2
        cfg.splice_threshold = 35
    else:
        cfg.filter_speckle = 4
        cfg.corner_threshold = 55
        cfg.length_threshold = 3.0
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
        paths.append((d, tm.group(1) if tm else ''))
    return paths


def main():
    im = Image.open(SRC).convert('RGB')
    W, H = im.size
    arr = np.array(im, dtype=np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    # Detecta as 3 colunas de nariz pelos pixels não-brancos
    non_white = ~((r > 235) & (g > 235) & (b > 235))
    cols = find_bands(non_white.sum(axis=0) > 15, min_gap=30, min_len=40)
    print(f'Nose sheet {W}x{H} -> {len(cols)} cols:', cols)
    assert len(cols) == 3, f'Expected 3 noses, got {len(cols)}'

    # Mede a altura real de cada nariz para definir escala proporcional ao rosto 1080x1440 (nariz 1 -> 236px de altura, ponta em y=848)
    bboxes = []
    for x0, x1 in cols:
        sub = non_white[:, x0:x1]
        ys = np.where(sub.any(axis=1))[0]
        bboxes.append((x0, ys.min(), x1, ys.max()))
    ref_h = bboxes[0][3] - bboxes[0][1]
    base_scale = 236.0 / ref_h
    NOSE_MULT = {'hq_narrow': 1.0, 'hq_broad': 1.04, 'hq_aquiline': 1.0}
    print(f'BBoxes: {bboxes} | ref_h={ref_h} -> base_scale={base_scale:.4f}')

    result = {}
    for idx, ((nose_id, label, gender), (x0, y0, x1, y1)) in enumerate(zip(NOSE_META, bboxes)):
        scale = base_scale * NOSE_MULT.get(nose_id, 1.0)
        pad = 10
        xa, ya = max(0, x0 - pad), max(0, y0 - pad)
        xb, yb = min(W, x1 + pad), min(H, y1 + pad)
        crop = im.crop((xa, ya, xb, yb))
        cw, ch = crop.size
        nw, nh = int(round(cw * scale)), int(round(ch * scale))
        up = crop.resize((nw, nh), Image.Resampling.LANCZOS)
        u = np.array(up, dtype=np.int16)
        ur, ug, ub = u[:, :, 0], u[:, :, 1], u[:, :, 2]
        ulum = 0.299 * ur + 0.587 * ug + 0.114 * ub
        usat = np.maximum(np.maximum(ur, ug), ub) - np.minimum(np.minimum(ur, ug), ub)

        is_bg_white = (ur > 232) & (ug > 228) & (ub > 224) & (usat < 20)
        ext_bg = flood_fill_exterior(is_bg_white)
        fg = ~ext_bg

        # Centraliza pela ponta/base do nariz (terço inferior) em x=540 e alinha a ponta inferior em y=848!
        ys_f, xs_f = np.where(fg)
        y_bot_local = ys_f.max()
        # Centro X ponderado pela metade inferior (narinas/ponta)
        lower_xs = xs_f[ys_f > (ys_f.min() + (y_bot_local - ys_f.min()) * 0.55)]
        cx_local = (lower_xs.min() + lower_xs.max()) / 2.0

        px = int(round(540 - cx_local))
        py = int(round(848 - y_bot_local))

        def to_canvas(mask_local):
            c = np.zeros((1440, 1080), dtype=bool)
            yd0, yd1 = max(0, py), min(1440, py + nh)
            xd0, xd1 = max(0, px), min(1080, px + nw)
            c[yd0:yd1, xd0:xd1] = mask_local[yd0 - py:yd1 - py, xd0 - px:xd1 - px]
            return c

        # Erode 5px para eliminar antialiasing branco nas bordas da silhueta ao extrair luz/sombra!
        fg_inner = to_canvas(erode(fg, 5))

        # Tom médio de pele do nariz
        skin_pix = fg & (ulum > 95) & (ulum < 218) & (ur - ub > 22)
        skin_lum = float(np.median(ulum[skin_pix])) if np.any(skin_pix) else 168.0

        # 3 camadas: Traços/Hachuras (ink), Sombra (shade overlay), Luz (shine overlay) — SEM cor de base!
        ink_c = to_canvas(fg & (ulum < 82))
        shade_c = to_canvas(fg & (ulum >= 82) & (ulum < skin_lum - 14)) & fg_inner & (~ink_c)
        shine_c = to_canvas(fg & (ulum > skin_lum + 22)) & fg_inner & (~ink_c)

        p_ink = trace_mask(ink_c, f'{nose_id}_ink', 'ink')
        p_shade = trace_mask(shade_c, f'{nose_id}_shade', 'shape')
        p_shine = trace_mask(shine_c, f'{nose_id}_shine', 'shape')

        print(f'  [{nose_id}] y={py + ys_f.min()}..842 (w={xs_f.max()-xs_f.min()}px) | ink={len(p_ink)}, shade={len(p_shade)}, shine={len(p_shine)}')

        result[nose_id] = {
            'id': nose_id,
            'label': label,
            'gender': gender,
            'ink': p_ink,
            'shade': p_shade,
            'shine': p_shine,
        }

        # Salva SVG individual inspecionável (3 camadas: shade overlay, shine overlay, ink)
        def rp(ps, fill, cls, op=1, blend=''):
            st = f' style="mix-blend-mode:{blend}"' if blend else ''
            oa = f' opacity="{op}"' if op != 1 else ''
            return ''.join(f'<path d="{d}" fill="{fill}" class="{cls}"{oa}{st}{f" transform=\"{tr}\"" if tr else ""}/>' for d, tr in ps)

        svg_body = (
            f'<g id="{nose_id}_shade" style="mix-blend-mode:overlay">{rp(p_shade, "#000000", "shade", 0.56)}</g>'
            f'<g id="{nose_id}_shine" style="mix-blend-mode:overlay">{rp(p_shine, "#ffffff", "shine", 0.62)}</g>'
            f'<g id="{nose_id}_ink">{rp(p_ink, "#100b13", "black")}</g>'
        )
        with open(os.path.join(OUT_DIR, f'{nose_id}.svg'), 'w', encoding='utf-8') as f:
            f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440" width="1080" height="1440" style="isolation:isolate">{svg_body}</svg>')

    js_path = os.path.join(OUT_DIR, 'nosesData.js')
    with open(js_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-gerado pelo pipeline Noses Sheet (VTracer) — 3 modelos x 3 camadas (traço, sombra overlay, luz overlay)\n')
        f.write('export const noseSheets = ' + json.dumps(result, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'DONE! Saved {js_path} ({os.path.getsize(js_path)//1024} KB)')


if __name__ == '__main__':
    main()
