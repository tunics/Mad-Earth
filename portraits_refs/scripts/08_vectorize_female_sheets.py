import os
import re
import json
from collections import deque
import numpy as np
from PIL import Image, ImageFilter
import vtracer

ART = r'D:\Users\81358067\.gemini\antigravity\brain\6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0'
WORK = os.path.join(ART, r'scratch\pilot_pipeline\fem_sheets_work')
ASSETS = r'd:\Users\81358067\Desktop\Mad Earth\Mad-Earth\game\public\portraits\assets'
os.makedirs(WORK, exist_ok=True)


def find_bands(proj_bool, min_gap=15, min_len=15):
    bands, in_b, st = [], False, 0
    for i, v in enumerate(proj_bool):
        if v and not in_b:
            st, in_b = i, True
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


def smooth_mask(mask_bool, radius_1x=1.2, thresh=128):
    if not np.any(mask_bool) or radius_1x <= 0:
        return mask_bool
    H, W = mask_bool.shape
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L')
    up = im.resize((W * 2, H * 2), Image.Resampling.BILINEAR)
    blurred = up.filter(ImageFilter.GaussianBlur(radius=radius_1x * 2.0))
    down = blurred.resize((W, H), Image.Resampling.BILINEAR)
    return np.array(down) >= thresh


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
        cfg.filter_speckle = 3
        cfg.corner_threshold = 52
        cfg.length_threshold = 3.0
        cfg.splice_threshold = 42
    else:
        cfg.filter_speckle = 6
        cfg.corner_threshold = 62
        cfg.length_threshold = 3.8
        cfg.splice_threshold = 48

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


def rp(ps, fill, cls, op=1, blend=''):
    st = f' style="mix-blend-mode:{blend}"' if blend else ''
    oa = f' opacity="{op}"' if op != 1 else ''
    return ''.join(
        f'<path d="{d}" fill="{fill}" class="{cls}"{oa}{st}{f" transform=\"{tr}\"" if tr else ""}/>'
        for d, tr in ps
    )


def vectorize_fem_noses():
    src = os.path.join(ART, r'.user_uploaded\media_1797950302726_ce0342a1.png')
    out_dir = os.path.join(ASSETS, 'noses_sheet')
    os.makedirs(out_dir, exist_ok=True)

    meta = [
        ('hq_fem_delicate', 'Delicado Fino (Fem HQ)', 'F'),
        ('hq_fem_soft', 'Arredondado Suave (Fem HQ)', 'F'),
        ('hq_fem_sculpted', 'Esculpido Reto (Fem HQ)', 'F'),
    ]
    im = Image.open(src).convert('RGB')
    W, H = im.size
    arr = np.array(im, dtype=np.int16)
    non_w = ~((arr[:, :, 0] > 235) & (arr[:, :, 1] > 235) & (arr[:, :, 2] > 235))
    cols = find_bands(non_w.sum(axis=0) > 10, min_gap=20, min_len=25)
    print(f'[Fem Noses] {W}x{H} -> {len(cols)} cols:', cols)
    assert len(cols) == 3

    bboxes = []
    for x0, x1 in cols:
        ys = np.where(non_w[:, x0:x1].any(axis=1))[0]
        bboxes.append((x0, int(ys.min()), x1, int(ys.max())))
    ref_h = bboxes[0][3] - bboxes[0][1]
    # Escala delicada feminina: altura ~214px (ponta em y=836, compatível com rosto feminino e masculino)
    base_scale = 214.0 / ref_h
    result = {}
    for (nid, label, gender), (x0, y0, x1, y1) in zip(meta, bboxes):
        pad = 6
        xa, ya = max(0, x0 - pad), max(0, y0 - pad)
        xb, yb = min(W, x1 + pad), min(H, y1 + pad)
        crop = im.crop((xa, ya, xb, yb))
        nw, nh = int(round(crop.width * base_scale)), int(round(crop.height * base_scale))
        up = crop.resize((nw, nh), Image.Resampling.LANCZOS)
        u = np.array(up, dtype=np.int16)
        ur, ug, ub = u[:, :, 0], u[:, :, 1], u[:, :, 2]
        ulum = 0.299 * ur + 0.587 * ug + 0.114 * ub
        usat = np.maximum(np.maximum(ur, ug), ub) - np.minimum(np.minimum(ur, ug), ub)

        is_bg = (ur > 232) & (ug > 228) & (ub > 224) & (usat < 20)
        fg = ~flood_fill_exterior(is_bg)
        ys_f, xs_f = np.where(fg)
        y_bot = ys_f.max()
        lower_xs = xs_f[ys_f > (ys_f.min() + (y_bot - ys_f.min()) * 0.55)]
        cx_loc = (lower_xs.min() + lower_xs.max()) / 2.0
        px = int(round(540 - cx_loc))
        py = int(round(836 - y_bot))

        def to_c(m):
            c = np.zeros((1440, 1080), dtype=bool)
            yd0, yd1 = max(0, py), min(1440, py + nh)
            xd0, xd1 = max(0, px), min(1080, px + nw)
            c[yd0:yd1, xd0:xd1] = m[yd0 - py:yd1 - py, xd0 - px:xd1 - px]
            return c

        fg_in = to_c(erode(fg, 5))
        skin_pix = fg & (ulum > 95) & (ulum < 218) & ((ur - ub) > 22)
        skin_lum = float(np.median(ulum[skin_pix])) if np.any(skin_pix) else 168.0

        ink_c = smooth_mask(to_c(fg & (ulum < 85)), radius_1x=0.85)
        shade_c = smooth_mask(to_c(fg & (ulum >= 85) & (ulum < skin_lum - 14)) & fg_in & (~ink_c), radius_1x=1.2) & (~ink_c)
        shine_c = smooth_mask(to_c(fg & (ulum > skin_lum + 22)) & fg_in & (~ink_c), radius_1x=1.2) & (~ink_c)

        p_ink = trace_mask(ink_c, f'{nid}_ink', 'ink')
        p_shade = trace_mask(shade_c, f'{nid}_shade', 'shape')
        p_shine = trace_mask(shine_c, f'{nid}_shine', 'shape')
        print(f'  [{nid}] y={py+ys_f.min()}..836 (w={xs_f.max()-xs_f.min()}px) | ink={len(p_ink)} shade={len(p_shade)} shine={len(p_shine)}')

        result[nid] = {'id': nid, 'label': label, 'gender': gender, 'ink': p_ink, 'shade': p_shade, 'shine': p_shine}
        svg_body = (
            f'<g id="{nid}_shade" style="mix-blend-mode:overlay">{rp(p_shade, "#000000", "shade", 0.56)}</g>'
            f'<g id="{nid}_shine" style="mix-blend-mode:overlay">{rp(p_shine, "#ffffff", "shine", 0.62)}</g>'
            f'<g id="{nid}_ink">{rp(p_ink, "#100b13", "black")}</g>'
        )
        with open(os.path.join(out_dir, f'{nid}.svg'), 'w', encoding='utf-8') as f:
            f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440" width="1080" height="1440" style="isolation:isolate">{svg_body}</svg>')

    js_path = os.path.join(out_dir, 'femNosesData.js')
    with open(js_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-gerado pelo pipeline Noses Sheet Feminino (VTracer) — 3 modelos x 3 camadas\n')
        f.write('export const femNoseSheets = ' + json.dumps(result, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'Saved {js_path} ({os.path.getsize(js_path)//1024} KB)')


def vectorize_fem_mouths():
    src = os.path.join(ART, r'.user_uploaded\media_1797950302752_8c4d506d.jpg')
    out_dir = os.path.join(ASSETS, 'mouths_sheet', 'hq_fem_expressive')
    os.makedirs(out_dir, exist_ok=True)

    names = [
        'Fechada',
        'Sorriso_aberto',
        'Tristeza',
        'Medo',
        'Dentes_cerrados',
        'Debochado',
        'Surpresa',
        'Mordida_tensao',
    ]
    im = Image.open(src).convert('RGB')
    W, H = im.size
    arr = np.array(im, dtype=np.int16)
    non_w = ~((arr[:, :, 0] > 235) & (arr[:, :, 1] > 235) & (arr[:, :, 2] > 235))
    rows = find_bands(non_w.sum(axis=1) > 15, min_gap=20, min_len=25)
    cols = find_bands(non_w.sum(axis=0) > 15, min_gap=12, min_len=30)
    print(f'\n[Fem Mouths] {W}x{H} -> {len(rows)} rows x {len(cols)} cols')
    assert len(rows) == 2 and len(cols) == 4

    # Calibra escala pela largura da boca 0 (Fechada) -> ~212px (proporção feminina elegante na cabeça 1080x1440)
    y0_0, y1_0 = rows[0]
    x0_0, x1_0 = cols[0]
    m0_w = x1_0 - x0_0
    scale = 212.0 / m0_w
    print(f'  Fechada raw w={m0_w}px -> scale={scale:.4f}')

    poses = []
    idx = 0
    for ri, (y0, y1) in enumerate(rows):
        for ci, (x0, x1) in enumerate(cols):
            name = names[idx]
            pad = 8
            ya, yb = max(0, y0 - pad), min(H, y1 + pad)
            xa, xb = max(0, x0 - pad), min(W, x1 + pad)
            crop = im.crop((xa, ya, xb, yb))
            nw, nh = int(round(crop.width * scale)), int(round(crop.height * scale))
            up = crop.resize((nw, nh), Image.Resampling.LANCZOS)
            u = np.array(up, dtype=np.int16)
            ur, ug, ub = u[:, :, 0], u[:, :, 1], u[:, :, 2]
            ulum = 0.299 * ur + 0.587 * ug + 0.114 * ub
            usat = np.maximum(np.maximum(ur, ug), ub) - np.minimum(np.minimum(ur, ug), ub)

            is_bg = (ur > 234) & (ug > 230) & (ub > 226) & (usat < 18)
            fg = ~flood_fill_exterior(is_bg)
            ys_f, xs_f = np.where(fg)
            cx_loc = (xs_f.min() + xs_f.max()) / 2.0
            y_top_fg = ys_f.min()
            # Alinha o topo do arco do cupido (borda superior dos lábios) em y≈856..866 (bem próximo ao nariz y=836!)
            y_target_lip_top = [864, 858, 864, 858, 856, 864, 850, 858][idx]
            px = int(round(540 - cx_loc))
            py = int(round(y_target_lip_top - y_top_fg))

            def to_c(m):
                c = np.zeros((1440, 1080), dtype=bool)
                yd0, yd1 = max(0, py), min(1440, py + nh)
                xd0, xd1 = max(0, px), min(1080, px + nw)
                c[yd0:yd1, xd0:xd1] = m[yd0 - py:yd1 - py, xd0 - px:xd1 - px]
                return c

            fg_in = to_c(erode(fg, 4))
            ink_local = fg & (ulum < 76)
            ink_c = to_c(ink_local)

            # Dentes (creme/branco claro com baixa saturação dentro da boca)
            has_teeth = idx in (1, 3, 4, 6, 7)
            if has_teeth:
                teeth_loc = fg & (~ink_local) & (ur > 212) & (ug > 200) & (ub > 175) & ((ur - ub) < 55)
                teeth_c = to_c(teeth_loc) & fg_in
            else:
                teeth_c = np.zeros((1440, 1080), dtype=bool)

            # Língua (pose 6: Surpresa oval aberta)
            has_tongue = idx in (6,)
            if has_tongue:
                # Língua tem tom vermelho/marrom mais escuro na metade inferior interna cercada pelo preto da cavidade
                h_loc = ys_f.max() - ys_f.min()
                yy_grid = np.arange(nh)[:, None]
                tongue_loc = fg & (~ink_local) & (ulum > 76) & (ulum < 145) & ((ur - ug) > 35) & (yy_grid > y_top_fg + h_loc * 0.52) & (yy_grid < y_top_fg + h_loc * 0.80)
                tongue_c = to_c(tongue_loc) & fg_in
            else:
                tongue_c = np.zeros((1440, 1080), dtype=bool)

            # Camada de cor labial suavizada (lábios inteiros sem dentes/língua/contorno -> suporta Batom dinâmico!)
            ink_c = smooth_mask(ink_c, radius_1x=0.95)
            teeth_c = smooth_mask(teeth_c, radius_1x=0.9) & (~ink_c)
            tongue_c = smooth_mask(tongue_c, radius_1x=0.9) & (~ink_c)
            lip_c = smooth_mask(fg_in, radius_1x=1.3) & (~ink_c) & (~teeth_c) & (~tongue_c)

            # Luminância média dos lábios para separar sombra e brilho overlay
            lip_pix_loc = fg & (~ink_local) & (ulum > 80) & (ulum < 215) & ((ur - ub) > 25)
            lip_lum = float(np.median(ulum[lip_pix_loc])) if np.any(lip_pix_loc) else 155.0

            shade_c = smooth_mask(to_c(fg & (ulum >= 76) & (ulum < lip_lum - 16)) & lip_c, radius_1x=1.1) & lip_c
            shine_c = smooth_mask(to_c(fg & (ulum > lip_lum + 26)) & lip_c, radius_1x=1.1) & lip_c

            ink_ys, ink_xs = np.where(ink_c)
            if len(ink_xs):
                lx_c, rx_c = int(ink_xs.min()), int(ink_xs.max())
                ly_c = int(np.median(ink_ys[ink_xs <= lx_c + 8]))
                ry_c = int(np.median(ink_ys[ink_xs >= rx_c - 8]))
            else:
                lx_c, ly_c, rx_c, ry_c = 434, 882, 646, 882

            tag = f'fem_m{idx}'
            p_lip = trace_mask(lip_c, f'{tag}_lip', 'shape')
            p_teeth = trace_mask(teeth_c, f'{tag}_teeth', 'shape')
            p_tongue = trace_mask(tongue_c, f'{tag}_tongue', 'shape')
            p_shade = trace_mask(shade_c, f'{tag}_shade', 'shape')
            p_shine = trace_mask(shine_c, f'{tag}_shine', 'shape')
            p_ink = trace_mask(ink_c, f'{tag}_ink', 'ink')

            print(
                f'  mouth {idx} ({name:15s}): top={y_target_lip_top} | '
                f'lip={len(p_lip)} teeth={len(p_teeth)} tongue={len(p_tongue)} shade={len(p_shade)} shine={len(p_shine)} ink={len(p_ink)}'
            )
            poses.append({
                'name': name,
                'top': y_target_lip_top,
                'leftCorner': [lx_c, ly_c],
                'rightCorner': [rx_c, ry_c],
                'lip': p_lip,
                'teeth': p_teeth,
                'tongue': p_tongue,
                'shade': p_shade,
                'shine': p_shine,
                'ink': p_ink,
            })

            svg_body = (
                rp(p_lip, '#b85c4a', 'base', 0.42, 'multiply') +
                rp(p_shade, '#000000', 'shade', 0.56, 'overlay') +
                rp(p_shine, '#ffffff', 'shine', 0.68, 'overlay') +
                rp(p_teeth, '#fff2d6', 'base') +
                rp(p_tongue, '#b5483d', 'base') +
                rp(p_ink, '#100b13', 'black')
            )
            with open(os.path.join(out_dir, f'mouth_{idx}_{name.lower()}.svg'), 'w', encoding='utf-8') as f:
                f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440" width="1080" height="1440" style="isolation:isolate">{svg_body}</svg>')
            idx += 1

    payload = {
        'id': 'hq_fem_expressive',
        'label': 'Bocas Femininas HQ (8 expr)',
        'gender': 'F',
        'labMap': [
            ['closed', 0],
            ['teeth', 4],
            ['gasp', 6],
            ['grin', 1],
            ['smirk', 5],
            ['fear', 3],
            ['sad', 2],
            ['pain', 4],
            ['mania', 7],
        ],
        'poses': poses,
    }
    js_path = os.path.join(out_dir, 'mouthsData.js')
    with open(js_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-gerado pelo pipeline Mouth Expression Sheet Feminino (VTracer) — 8 expressões + camada labial\n')
        f.write('export const femMouthSheetData = ' + json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'Saved {js_path} ({os.path.getsize(js_path)//1024} KB)')


def vectorize_fem_brows():
    src = os.path.join(ART, r'.user_uploaded\media_1797950302799_c81358aa.jpg')
    out_dir = os.path.join(ASSETS, 'brows_sheet')
    os.makedirs(out_dir, exist_ok=True)

    style_meta = [
        ('fem_arched', 'Arqueada Marcada (Fem · 7 expr)', 'F'),
        ('fem_thin', 'Fina Elegante (Fem · 7 expr)', 'F'),
        ('fem_soft_curve', 'Curva Suave (Fem · 7 expr)', 'F'),
    ]
    pose_names = ['Neutra', 'Preocupada', 'Medo', 'Furioso', 'Assimétrica', 'Surpreso', 'Dor']

    im = Image.open(src).convert('L')
    W, H = im.size
    arr = np.array(im)
    ink = arr < 140
    row_bands = find_bands(ink.sum(axis=1) > 12, min_gap=20, min_len=12)
    sub_cols = find_bands(ink.sum(axis=0) > 12, min_gap=6, min_len=15)
    print(f'\n[Fem Brows] {W}x{H} -> {len(row_bands)} rows, {len(sub_cols)} sub-cols')
    assert len(row_bands) == 7 and len(sub_cols) == 6

    col_pairs = [(sub_cols[0][0], sub_cols[1][1]), (sub_cols[2][0], sub_cols[3][1]), (sub_cols[4][0], sub_cols[5][1])]
    col_mids = [(sub_cols[0][1] + sub_cols[1][0]) // 2, (sub_cols[2][1] + sub_cols[3][0]) // 2, (sub_cols[4][1] + sub_cols[5][0]) // 2]

    style_span_x = {'fem_arched': 474.0, 'fem_thin': 462.0, 'fem_soft_curve': 478.0}
    y_flatten = 0.78
    # Mesma faixa rente aos olhos sem colidir (compatível tanto com olhos femininos quanto masculinos!)
    target_mid_bot = [586, 586, 574, 592, 590, 568, 590]

    result = {}
    for c_idx, (sid, label, gender) in enumerate(style_meta):
        x0, x1 = col_pairs[c_idx]
        x_mid = col_mids[c_idx]
        col_w = x1 - x0
        sx = style_span_x[sid] / col_w
        sy = sx * y_flatten
        print(f'  [{sid}] col_w={col_w} sx={sx:.3f} sy={sy:.3f}')

        poses = []
        for r_idx, (y0, y1) in enumerate(row_bands):
            cell = im.crop((x0, y0, x1, y1))
            local_mid = x_mid - x0
            la = np.array(cell); la[:, local_mid:] = 255
            ra = np.array(cell); ra[:, :local_mid] = 255
            l_im, r_im = Image.fromarray(la, 'L'), Image.fromarray(ra, 'L')

            nw = int(round(col_w * sx))
            nh = int(round((y1 - y0) * sy))
            px = int(round(540 - local_mid * sx))

            up_L = l_im.resize((nw, nh), Image.Resampling.LANCZOS)
            arr_L = np.array(up_L) < 135
            bx0, bx1 = max(0, 340 - px), min(nw, 465 - px)
            by_L, _ = np.where(arr_L[:, bx0:bx1])
            loc_bot = int(by_L.max()) if len(by_L) else int(np.where(arr_L)[0].max())
            py = int(round(target_mid_bot[r_idx] - loc_bot))

            def place_trace(sub_im, tag):
                up = sub_im.resize((nw, nh), Image.Resampling.LANCZOS)
                c = Image.new('L', (1080, 1440), 255)
                c.paste(up, (px, py))
                return trace_mask(np.array(c) < 135, f'{sid}_r{r_idx}_{tag}', 'ink')

            pL = place_trace(l_im, 'L')
            pR = place_trace(r_im, 'R')
            poses.append({'name': pose_names[r_idx], 'left': pL, 'right': pR})

        result[sid] = {'id': sid, 'label': label, 'gender': gender, 'poses': poses}
        svg_layers = []
        for idx_p, pose in enumerate(poses):
            vis = '' if idx_p == 0 else ' display="none"'
            ps = ''.join(f'<path d="{d}" fill="#100b13"{f" transform=\"{tr}\"" if tr else ""}/>' for d, tr in (pose['left'] + pose['right']))
            svg_layers.append(f'<g id="pose_{idx_p}_{pose["name"]}"{vis}>{ps}</g>')
        with open(os.path.join(out_dir, f'{sid}.svg'), 'w', encoding='utf-8') as f:
            f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440" width="1080" height="1440">{"".join(svg_layers)}</svg>')

    js_path = os.path.join(out_dir, 'femBrowsData.js')
    with open(js_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-gerado pelo pipeline Brows Sheet Feminino (VTracer) — 3 estilos x 7 expressões\n')
        f.write('export const femBrowSheets = ' + json.dumps(result, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'Saved {js_path} ({os.path.getsize(js_path)//1024} KB)')


if __name__ == '__main__':
    vectorize_fem_noses()
    vectorize_fem_mouths()
    vectorize_fem_brows()
