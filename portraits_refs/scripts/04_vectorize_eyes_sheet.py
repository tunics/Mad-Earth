import os
import re
import sys
import json
from collections import deque
import numpy as np
from PIL import Image, ImageFilter
import vtracer

DEFAULT_SRC = r'D:\Users\81358067\.gemini\antigravity\brain\6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0\eyes_model1_clean_1797945176290.jpg'
WORK = r'D:\Users\81358067\.gemini\antigravity\brain\6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0\scratch\pilot_pipeline\eyes_work'
OUT_ROOT = r'd:\Users\81358067\Desktop\Mad Earth\Mad-Earth\game\public\portraits\assets\eyes_sheet'

POSE_NAMES = [
    'Neutro',
    'Alegria',
    'Tristeza',
    'Medo',
    'Raiva',
    'Deboche',
    'Surpresa',
    'Nojo',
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
    """Marca pixels brancos conectados às bordas externas da célula (fundo externo, NÃO esclera)."""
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


def dilate(mask_bool, r=2):
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L').filter(ImageFilter.MaxFilter(r * 2 + 1))
    return np.array(im) > 128


def erode(mask_bool, r=2):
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
    if profile == 'sclera':
        cfg.filter_speckle = 12
        cfg.corner_threshold = 60
        cfg.length_threshold = 3.5
        cfg.splice_threshold = 45
    elif profile == 'ink':
        cfg.filter_speckle = 2
        cfg.corner_threshold = 42
        cfg.length_threshold = 2.2
        cfg.splice_threshold = 35
    else:  # shade / shine
        cfg.filter_speckle = 6
        cfg.corner_threshold = 55
        cfg.length_threshold = 3.2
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


def keep_largest_component(mask_bool):
    """Mantém apenas o maior componente conectado da máscara (ideal para sclera única de cada olho)."""
    H, W = mask_bool.shape
    visited = np.zeros((H, W), dtype=bool)
    best = None
    best_cnt = 0
    ys, xs = np.where(mask_bool)
    for y0, x0 in zip(ys, xs):
        if visited[y0, x0]:
            continue
        comp = []
        q = deque([(y0, x0)])
        visited[y0, x0] = True
        while q:
            y, x = q.popleft()
            comp.append((y, x))
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < H and 0 <= nx < W and mask_bool[ny, nx] and not visited[ny, nx]:
                    visited[ny, nx] = True
                    q.append((ny, nx))
        if len(comp) > best_cnt:
            best_cnt = len(comp)
            best = comp
    out = np.zeros((H, W), dtype=bool)
    if best:
        for y, x in best:
            out[y, x] = True
    return out


def make_orbital_upper_shadow(sclera_mask, fg_mask, thickness=22):
    """
    Cria a sombra limpa entre o olho (acima da borda superior da esclera) e a área superior das hachuras,
    garantindo volume profundo mesmo sem copiar a cor de pele base.
    """
    H, W = sclera_mask.shape
    out = np.zeros((H, W), dtype=bool)
    xs = np.where(sclera_mask.any(axis=0))[0]
    if len(xs) < 10:
        return out
    x0, x1 = xs.min(), xs.max()
    span = max(1, x1 - x0)
    for x in range(max(0, x0 - 12), min(W, x1 + 12)):
        ys = np.where(sclera_mask[:, x])[0]
        if len(ys) == 0:
            # usa o topo mais próximo nas bordas
            cx = min(max(x, x0), x1)
            ys = np.where(sclera_mask[:, cx])[0]
            if len(ys) == 0:
                continue
        y_top = ys.min()
        t = (x - (x0 - 12)) / (span + 24)
        taper = np.sin(np.clip(t, 0.0, 1.0) * np.pi) ** 0.65
        h = max(4, int(round(thickness * taper)))
        ya = max(0, y_top - h - 6)
        yb = max(0, y_top - 4)
        if yb > ya:
            out[ya:yb, x] = True
    return out & fg_mask & (~sclera_mask)


def make_eyeball_cast_shadow(sclera_mask, depth=13):
    """Faixa de sombra projetada pela pálpebra superior DENTRO do globo ocular (sobre esclera + íris)."""
    H, W = sclera_mask.shape
    out = np.zeros((H, W), dtype=bool)
    xs = np.where(sclera_mask.any(axis=0))[0]
    if len(xs) < 6:
        return out
    for x in xs:
        ys = np.where(sclera_mask[:, x])[0]
        if len(ys) < 4:
            continue
        y_top = ys.min()
        out[y_top:min(H, y_top + depth), x] = True
    return out & sclera_mask


def run(src_path, model_id='hq_expressive', label='Olhos HQ Expressivos (8 expr)', gender='M'):
    out_dir = os.path.join(OUT_ROOT, model_id)
    os.makedirs(WORK, exist_ok=True)
    os.makedirs(out_dir, exist_ok=True)

    im = Image.open(src_path).convert('RGB')
    W, H = im.size
    arr = np.array(im, dtype=np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    # Detecta as 8 máscaras (2x4) pelos pixels de pele
    skin = (r - b > 20) & (r > 80)
    rows = find_bands(skin.sum(axis=1) > 30, min_gap=20, min_len=25)
    cols = find_bands(skin.sum(axis=0) > 20, min_gap=6, min_len=30)
    print(f'[{model_id}] Image {W}x{H} -> {len(rows)} rows x {len(cols)} cols')
    assert len(rows) == 2 and len(cols) == 4, f'Expected 2x4 grid, got {len(rows)}x{len(cols)}'

    # Primeiro calcula a escala global usando a célula 0 (Neutro) para que os olhos alinhem em x=402 e x=678 (dist=276px), y=626!
    y0_n, y1_n = rows[0]
    x0_n, x1_n = cols[0]
    p0 = arr[y0_n - 8:y1_n + 8, x0_n - 8:x1_n + 8]
    p0_white = (p0[:, :, 0] > 225) & (p0[:, :, 1] > 220) & (p0[:, :, 2] > 215)
    p0_ext = flood_fill_exterior(p0_white)
    p0_sclera = p0_white & (~p0_ext)
    sy0, sx0 = np.where(p0_sclera)
    mid0 = p0.shape[1] / 2.0
    lx0 = sx0[sx0 < mid0].mean()
    rx0 = sx0[sx0 > mid0].mean()
    eye_dist_px = rx0 - lx0
    scale = 276.0 / eye_dist_px
    print(f'Calibration from Neutro: eye_dist={eye_dist_px:.1f}px -> global scale={scale:.3f}')

    poses = []
    idx = 0
    for ri, (y0, y1) in enumerate(rows):
        for ci, (x0, x1) in enumerate(cols):
            pose_name = POSE_NAMES[idx]
            pad = 10
            ya, yb = max(0, y0 - pad), min(H, y1 + pad)
            xa, xb = max(0, x0 - pad), min(W, x1 + pad)
            crop = im.crop((xa, ya, xb, yb))
            cw, ch = crop.size
            nw, nh = int(round(cw * scale)), int(round(ch * scale))
            up = crop.resize((nw, nh), Image.Resampling.LANCZOS)
            u_arr = np.array(up, dtype=np.int16)
            ur, ug, ub = u_arr[:, :, 0], u_arr[:, :, 1], u_arr[:, :, 2]
            ulum = 0.299 * ur + 0.587 * ug + 0.114 * ub
            usat = np.maximum(np.maximum(ur, ug), ub) - np.minimum(np.minimum(ur, ug), ub)

            # Fundo branco externo vs máscara interna (foreground)
            is_white = (ur > 222) & (ug > 218) & (ub > 212) & (usat < 26)
            ext_bg = flood_fill_exterior(is_white)
            fg = ~ext_bg

            # Esclera pura (branco interno)
            sclera_all = is_white & fg
            # Mede centros reais da esclera esquerda/direita
            mid_x = nw // 2
            sc_l_raw = keep_largest_component(sclera_all & (np.arange(nw)[None, :] < mid_x))
            sc_r_raw = keep_largest_component(sclera_all & (np.arange(nw)[None, :] >= mid_x))

            yl, xl = np.where(sc_l_raw)
            yr, xr = np.where(sc_r_raw)
            l_cx, l_cy = xl.mean(), yl.mean()
            r_cx, r_cy = xr.mean(), yr.mean()
            pair_cx = (l_cx + r_cx) / 2.0
            pair_cy = (l_cy + r_cy) / 2.0

            # Posiciona no canvas 1080x1440 com pair_cx -> 540 e pair_cy -> 626
            px = int(round(540 - pair_cx))
            py = int(round(626 - pair_cy))

            def to_canvas(mask_local):
                c = np.zeros((1440, 1080), dtype=bool)
                y_dst0, y_dst1 = max(0, py), min(1440, py + nh)
                x_dst0, x_dst1 = max(0, px), min(1080, px + nw)
                c[y_dst0:y_dst1, x_dst0:x_dst1] = mask_local[y_dst0 - py:y_dst1 - py, x_dst0 - px:x_dst1 - px]
                return c

            fg_c = to_canvas(fg)
            sc_l = dilate(to_canvas(sc_l_raw), 2)
            sc_r = dilate(to_canvas(sc_r_raw), 2)

            # Mede tom médio de pele na célula (para separar sombra e brilho sem precisar da cor de pele!)
            skin_only = fg & (~is_white) & (ulum > 95) & (ulum < 215)
            skin_lum = float(np.median(ulum[skin_only])) if np.any(skin_only) else 165.0

            # Erode 9px da borda externa da máscara de pele para eliminar 100% do antialiasing branco ("halo de óculos")!
            fg_inner = to_canvas(erode(fg, 9))

            # Separa: ink (contorno + hachuras), shade (sombras + cavidade superior), shine (brilhos reais internos)
            ink_c = to_canvas(fg & (ulum < 85)) & (~sc_l) & (~sc_r)
            shade_raw = to_canvas(fg & (ulum >= 85) & (ulum < skin_lum - 14)) & fg_inner & (~sc_l) & (~sc_r) & (~ink_c)
            shine_raw = to_canvas(fg & (ulum > skin_lum + 24) & (~is_white)) & fg_inner & (~sc_l) & (~sc_r) & (~ink_c)

            # Sombra orbital extra entre o olho e a parte de cima das hachuras (dentro de fg_inner)
            orb_sh_l = make_orbital_upper_shadow(sc_l, fg_inner, thickness=20) & (~ink_c)
            orb_sh_r = make_orbital_upper_shadow(sc_r, fg_inner, thickness=20) & (~ink_c)

            # Sombra projetada dentro do olho (sob a pálpebra superior)
            cast_l = make_eyeball_cast_shadow(sc_l, depth=13)
            cast_r = make_eyeball_cast_shadow(sc_r, depth=13)

            xs_grid = np.arange(1080)[None, :]
            left_half = xs_grid < 540
            right_half = xs_grid >= 540

            tag_base = f'{model_id}_p{idx}'
            left_data = {
                'cx': round(float(px + l_cx), 1),
                'cy': round(float(py + l_cy), 1),
                'sclera': trace_mask(sc_l, f'{tag_base}_L_sclera', 'sclera'),
                'upperShadow': trace_mask(cast_l, f'{tag_base}_L_cast', 'shape'),
                'shade': trace_mask((shade_raw & left_half) | orb_sh_l, f'{tag_base}_L_shade', 'shape'),
                'shine': trace_mask(shine_raw & left_half, f'{tag_base}_L_shine', 'shape'),
                'ink': trace_mask(ink_c & left_half, f'{tag_base}_L_ink', 'ink'),
            }
            right_data = {
                'cx': round(float(px + r_cx), 1),
                'cy': round(float(py + r_cy), 1),
                'sclera': trace_mask(sc_r, f'{tag_base}_R_sclera', 'sclera'),
                'upperShadow': trace_mask(cast_r, f'{tag_base}_R_cast', 'shape'),
                'shade': trace_mask((shade_raw & right_half) | orb_sh_r, f'{tag_base}_R_shade', 'shape'),
                'shine': trace_mask(shine_raw & right_half, f'{tag_base}_R_shine', 'shape'),
                'ink': trace_mask(ink_c & right_half, f'{tag_base}_R_ink', 'ink'),
            }
            print(
                f'  pose {idx} ({pose_name}): L=({left_data["cx"]},{left_data["cy"]}) sc={len(left_data["sclera"])} sh={len(left_data["shade"])} ink={len(left_data["ink"])} | '
                f'R=({right_data["cx"]},{right_data["cy"]}) sc={len(right_data["sclera"])} sh={len(right_data["shade"])} ink={len(right_data["ink"])}'
            )
            poses.append({'name': pose_name, 'left': left_data, 'right': right_data})

            # Salva SVG individual inspecionável por expressão (sem pele, só camadas overlay + sclera + traço!)
            def rp(ps, fill, cls, op=1, blend=''):
                st = f' style="mix-blend-mode:{blend}"' if blend else ''
                oa = f' opacity="{op}"' if op != 1 else ''
                return ''.join(f'<path d="{d}" fill="{fill}" class="{cls}"{oa}{st}{f" transform=\"{tr}\"" if tr else ""}/>' for d, tr in ps)

            svg_body = (
                rp(left_data['sclera'] + right_data['sclera'], '#fcf6ea', 'base') +
                rp(left_data['upperShadow'] + right_data['upperShadow'], '#100b13', 'shade', 0.28) +
                rp(left_data['shade'] + right_data['shade'], '#000000', 'shade', 0.56, 'overlay') +
                rp(left_data['shine'] + right_data['shine'], '#ffffff', 'shine', 0.62, 'overlay') +
                rp(left_data['ink'] + right_data['ink'], '#100b13', 'black')
            )
            with open(os.path.join(out_dir, f'pose_{idx}_{pose_name.lower()}.svg'), 'w', encoding='utf-8') as f:
                f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440" width="1080" height="1440" style="isolation:isolate">{svg_body}</svg>')

            idx += 1

    payload = {
        'id': model_id,
        'label': label,
        'gender': gender,
        'poseLabels': POSE_NAMES,
        'poses': poses,
    }
    js_path = os.path.join(out_dir, 'eyesData.js')
    with open(js_path, 'w', encoding='utf-8') as f:
        f.write(f'// Auto-gerado pelo pipeline Eye Expression Sheet (VTracer) — {model_id} (8 expressões)\n')
        f.write('export const eyeSheetData = ' + json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'DONE! Saved {js_path} ({os.path.getsize(js_path)//1024} KB)')


if __name__ == '__main__':
    src = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SRC
    mid = sys.argv[2] if len(sys.argv) > 2 else 'hq_expressive'
    lbl = sys.argv[3] if len(sys.argv) > 3 else 'Olhos HQ Expressivos (8 expr)'
    gnd = sys.argv[4] if len(sys.argv) > 4 else 'M'
    run(src, mid, lbl, gnd)
