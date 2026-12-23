import os
import re
import json
from collections import deque
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
import vtracer

ART = r'D:\Users\81358067\.gemini\antigravity\brain\6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0'
WORK = os.path.join(ART, r'scratch\pilot_pipeline\fem_body_work')
OUT_ASSETS = r'd:\Users\81358067\Desktop\Mad Earth\Mad-Earth\game\public\portraits\assets\valkyrie_hq'
os.makedirs(WORK, exist_ok=True)
os.makedirs(OUT_ASSETS, exist_ok=True)

HEAD_SRC = os.path.join(ART, 'fem_01_head_clean_1797950683325.jpg')
NECK_SRC = os.path.join(ART, 'fem_02_neck_expanded_1797950742749.jpg')
TORSO_SRC = os.path.join(ART, 'fem_03_torso_expanded_v2_1797950736315.jpg')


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


def dilate(mask_bool, r=2):
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L').filter(ImageFilter.MaxFilter(r * 2 + 1))
    return np.array(im) > 128


def erode(mask_bool, r=2):
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L').filter(ImageFilter.MinFilter(r * 2 + 1))
    return np.array(im) > 128


def smooth_mask(mask_bool, radius_1x=1.8, thresh=128):
    """
    Suavização em supersampling 2x (GaussianBlur -> limiar) para eliminar
    escadinha pixelada (aliasing) de imagens escaladas de 512px sem borrar detalhes.
    """
    if not np.any(mask_bool) or radius_1x <= 0:
        return mask_bool
    H, W = mask_bool.shape
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L')
    up = im.resize((W * 2, H * 2), Image.Resampling.BILINEAR)
    blurred = up.filter(ImageFilter.GaussianBlur(radius=radius_1x * 2.0))
    down = blurred.resize((W, H), Image.Resampling.BILINEAR)
    return np.array(down) >= thresh


def trace_mask(mask_bool, name, profile='shape'):
    if not np.any(mask_bool):
        return []
    arr = np.where(mask_bool[:, :, None], np.uint8(0), np.uint8(255))
    arr = np.repeat(arr, 3, axis=2)
    png_p = os.path.join(WORK, f'{name}.png')
    svg_p = os.path.join(WORK, f'{name}.svg')
    Image.fromarray(arr, 'RGB').save(png_p)

    cfg = vtracer.Config.bw()
    cfg.mode = 'spline'
    cfg.path_precision = 1
    cfg.optimize = 1
    if profile == 'base':
        cfg.filter_speckle = 16
        cfg.corner_threshold = 70
        cfg.length_threshold = 5.5
        cfg.splice_threshold = 55
    elif profile == 'ink':
        cfg.filter_speckle = 3
        cfg.corner_threshold = 54
        cfg.length_threshold = 3.2
        cfg.splice_threshold = 44
    else:
        cfg.filter_speckle = 8
        cfg.corner_threshold = 64
        cfg.length_threshold = 4.2
        cfg.splice_threshold = 50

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


def make_right_rim_mask(alpha_mask, thickness=22, inset=10, mode='vertical_right'):
    rim = np.zeros_like(alpha_mask)
    if mode == 'shoulder_right':
        for x in range(620, 1078):
            ys = np.where(alpha_mask[:, x])[0]
            if len(ys) < 20:
                continue
            y_top = ys.min()
            t = (x - 620) / (1078 - 620)
            taper = np.sin(np.clip(t, 0.05, 0.95) * np.pi) ** 0.4
            w = max(5, int(round(thickness * taper)))
            y_a = min(1439, y_top + inset)
            y_b = min(1440, y_top + inset + w)
            if y_b > y_a:
                rim[y_a:y_b, x] = True
        return rim & alpha_mask

    ys = np.where(alpha_mask.any(axis=1))[0]
    if len(ys) < 10:
        return rim
    y0, y1 = ys.min(), ys.max()
    span = max(1, y1 - y0)
    for y in range(y0 + int(span * 0.06), y1 - int(span * 0.05)):
        xs = np.where(alpha_mask[y])[0]
        if len(xs) < 40:
            continue
        x_right = xs.max()
        if x_right >= 1074:
            continue
        t = (y - y0) / span
        taper = np.sin(np.clip(t, 0.0, 1.0) * np.pi) ** 0.55
        w = max(4, int(round(thickness * taper)))
        x_a = max(0, x_right - inset - w)
        x_b = max(0, x_right - inset)
        if x_b > x_a:
            rim[y, x_a:x_b] = True
    return rim & alpha_mask


def separate_layers(name, rgb_arr, alpha, skin_lum, include_rim=True, rim_thickness=20, rim_inset=12, rim_mode='vertical_right', extra_ink_exclude=None):
    r, g, b = rgb_arr[:, :, 0], rgb_arr[:, :, 1], rgb_arr[:, :, 2]
    lum = 0.299 * r + 0.587 * g + 0.114 * b

    # 1. Suaviza a silhueta externa em supersampling 2x para matar 100% da escadinha do PNG 512px!
    alpha_smooth = smooth_mask(alpha, radius_1x=2.2, thresh=128)
    fg_in = erode(alpha_smooth, 3)

    # 2. Traço preto: suavização forte na borda externa (contorno grosso) + suave no interior (preservando hachuras finas!)
    ink_raw = alpha & (lum < 80)
    if extra_ink_exclude is not None:
        ink_raw = ink_raw & (~extra_ink_exclude)
    inner_zone = erode(alpha_smooth, 14)
    outer_ink = smooth_mask(ink_raw & (~inner_zone), radius_1x=1.9, thresh=120) & alpha_smooth
    inner_ink = smooth_mask(ink_raw & inner_zone, radius_1x=0.75, thresh=124) & alpha_smooth
    ink_mask = outer_ink | inner_ink
    if extra_ink_exclude is not None:
        ink_mask = ink_mask & (~extra_ink_exclude)

    hi_mask = smooth_mask(fg_in & (~ink_mask) & (lum > skin_lum + 22), radius_1x=1.4) & fg_in & (~ink_mask)
    sh_mask = smooth_mask(fg_in & (~ink_mask) & (lum < skin_lum - 16), radius_1x=1.4) & fg_in & (~ink_mask)
    rim_mask = smooth_mask(make_right_rim_mask(alpha_smooth, rim_thickness, rim_inset, rim_mode), radius_1x=1.4) & alpha_smooth & (~ink_mask) if include_rim else np.zeros_like(alpha_smooth)
    base_mask = alpha_smooth

    print(f'[{name:10s}] px: base={base_mask.sum():6d} sh={sh_mask.sum():6d} hi={hi_mask.sum():5d} rim={rim_mask.sum():5d} ink={ink_mask.sum():5d}')

    p_base = trace_mask(base_mask, f'{name}_01_base', 'base')
    p_shade = trace_mask(sh_mask, f'{name}_02_shade', 'shape')
    p_shine = trace_mask(hi_mask, f'{name}_03_shine', 'shape')
    p_rim = trace_mask(rim_mask, f'{name}_04_rim', 'shape')
    p_ink = trace_mask(ink_mask, f'{name}_05_ink', 'ink')

    svg_body = (
        f'<g id="{name}_base">{rp(p_base, "var(--skin)", "base")}</g>'
        f'<g id="{name}_shade" style="mix-blend-mode:overlay">{rp(p_shade, "#000000", "shade", 0.56)}</g>'
        f'<g id="{name}_shine" style="mix-blend-mode:overlay">{rp(p_shine, "#ffffff", "shine", 0.62)}</g>'
        f'<g id="{name}_rim" style="mix-blend-mode:overlay">{rp(p_rim, "var(--rim)", "edge", 0.85)}</g>'
        f'<g id="{name}_ink">{rp(p_ink, "#100b13", "black")}</g>'
    )
    with open(os.path.join(OUT_ASSETS, f'{name}.svg'), 'w', encoding='utf-8') as f:
        f.write(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440" width="1080" height="1440" style="isolation:isolate">'
            '<style>:root{--skin:#dc925f;--rim:#ff28b6;}</style>'
            f'{svg_body}</svg>'
        )

    return {'base': p_base, 'shade': p_shade, 'shine': p_shine, 'rim': p_rim, 'ink': p_ink}


def load_on_1080(src_path, scale=1.0, dx=0, dy=0):
    im = Image.open(src_path).convert('RGB').resize((1080, 1440), Image.Resampling.LANCZOS)
    if abs(scale - 1.0) > 1e-4 or dx != 0 or dy != 0:
        nw, nh = int(round(1080 * scale)), int(round(1440 * scale))
        up = im.resize((nw, nh), Image.Resampling.LANCZOS)
        c = Image.new('RGB', (1080, 1440), (255, 255, 255))
        ox = int(round((1080 - nw) / 2.0 + dx))
        oy = int(round((1440 - nh) / 2.0 + dy))
        c.paste(up, (ox, oy))
        im = c
    return np.array(im, dtype=np.float32)


def get_fg(rgb):
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
    is_w = (r > 236) & (g > 234) & (b > 230) & (sat < 18)
    return ~flood_fill_exterior(is_w)


def main():
    # ==================== 1. CABEÇA + ORELHAS ====================
    h_raw = load_on_1080(HEAD_SRC)
    h_fg_raw = get_fg(h_raw)
    hy, hx = np.where(h_fg_raw)
    print(f'Raw head+ears bbox: x={hx.min()}..{hx.max()} (mid={(hx.min()+hx.max())/2:.1f}), y={hy.min()}..{hy.max()} (h={hy.max()-hy.min()})')

    # Escala e alinha para cabeça feminina ir de y=176 até queixo y=1066 (mesma grade canônica do Brawler HQ!)
    raw_h = hy.max() - hy.min()
    target_h = 892.0  # y=176..1068
    h_scale = target_h / raw_h
    raw_cx = (hx.min() + hx.max()) / 2.0
    raw_cy = (hy.min() + hy.max()) / 2.0
    target_cy = 176.0 + target_h / 2.0
    dx_h = 540.0 - (540.0 + (raw_cx - 540.0) * h_scale)
    dy_h = target_cy - (720.0 + (raw_cy - 720.0) * h_scale)
    h_rgb = load_on_1080(HEAD_SRC, scale=h_scale, dx=dx_h, dy=dy_h)
    h_fg = get_fg(h_rgb)
    hy2, hx2 = np.where(h_fg)
    print(f'Aligned head+ears: x={hx2.min()}..{hx2.max()} (mid={(hx2.min()+hx2.max())/2:.1f}), y={hy2.min()}..{hy2.max()} (h={hy2.max()-hy2.min()})')

    # Tom médio de pele na zona central limpa da testa/bochechas
    skin_patch = h_rgb[420:760, 400:680]
    skin_rgb = np.median(skin_patch.reshape(-1, 3), axis=0)
    skin_lum = float(0.299 * skin_rgb[0] + 0.587 * skin_rgb[1] + 0.114 * skin_rgb[2])
    print(f'Female reference skin RGB: {skin_rgb.round(1).tolist()} | lum={skin_lum:.1f}')

    # Encontra o contorno lateral real do rosto na faixa das orelhas (y=500..840) para separar head vs ear_left vs ear_right!
    # Acima das orelhas (y=500..550) e abaixo das orelhas (y=800..850), o limite do fg é a lateral limpa do rosto!
    # Dentro de y=550..800, o contorno preto interno da lateral do rosto é o traço escuro entre a orelha e o rosto.
    h_lum = 0.299 * h_rgb[:, :, 0] + 0.587 * h_rgb[:, :, 1] + 0.114 * h_rgb[:, :, 2]
    # Mede x_left e x_right limpos em y=520 (têmpora) e y=810 (mandíbula abaixo da orelha)
    xl_top = int(np.where(h_fg[520])[0].min())
    xr_top = int(np.where(h_fg[520])[0].max())
    xl_bot = int(np.where(h_fg[815])[0].min())
    xr_bot = int(np.where(h_fg[815])[0].max())
    print(f'Face side anchors: top(y=520)=({xl_top}, {xr_top}), bot(y=815)=({xl_bot}, {xr_bot})')

    # Constrói máscara limpa da cabeça (excluindo as orelhas) seguindo a linha de contorno do rosto entre y=520..815
    yy, xx = np.mgrid[0:1440, 0:1080]
    head_mask = h_fg.copy()
    ear_L_mask = np.zeros((1440, 1080), dtype=bool)
    ear_R_mask = np.zeros((1440, 1080), dtype=bool)

    for y in range(520, 825):
        t = (y - 520) / (815 - 520)
        # Curva suave da têmpora (xl_top) até a mandíbula (xl_bot) acompanhando a linha preta do rosto
        est_l = int(round(xl_top + (xl_bot - xl_top) * (t ** 1.15)))
        est_r = int(round(xr_top + (xr_bot - xr_top) * (t ** 1.15)))
        # Procura o traço preto vertical real do contorno facial próximo a est_l / est_r (janela +-18px)
        seg_l = h_lum[y, max(0, est_l - 14):min(1080, est_l + 18)] < 85
        if np.any(seg_l):
            cut_l = max(0, est_l - 14) + int(np.where(seg_l)[0].min())
        else:
            cut_l = est_l
        seg_r = h_lum[y, max(0, est_r - 18):min(1080, est_r + 14)] < 85
        if np.any(seg_r):
            cut_r = max(0, est_r - 18) + int(np.where(seg_r)[0].max())
        else:
            cut_r = est_r

        head_mask[y, :cut_l] = False
        head_mask[y, cut_r + 1:] = False
        # Orelhas sobrepõem +18px para dentro da cabeça (ficam atrás do rosto -> encaixe estanque!)
        ear_L_mask[y, :cut_l + 18] = h_fg[y, :cut_l + 18]
        ear_R_mask[y, cut_r - 18:] = h_fg[y, cut_r - 18:]

    # Garante fechamento limpo na cabeça (remove eventual pixel solto)
    head_mask = dilate(erode(head_mask, 2), 2)
    # Limpa qualquer orelha que não exista fora da faixa y=520..825
    # Se a ponta da orelha passar levemente de y=520 para cima ou 825 para baixo, estende 12px se houver fg fora do head_mask
    for y in list(range(495, 520)) + list(range(825, 850)):
        outside_l = h_fg[y] & (np.arange(1080) < xl_top)
        outside_r = h_fg[y] & (np.arange(1080) > xr_top)
        if np.any(outside_l):
            head_mask[y, :xl_top] = False
            ear_L_mask[y, :xl_top + 14] = h_fg[y, :xl_top + 14]
        if np.any(outside_r):
            head_mask[y, xr_top:] = False
            ear_R_mask[y, xr_top - 14:] = h_fg[y, xr_top - 14:]

    # ==================== 2. PESCOÇO (APENAS CILINDRO + TENDÕES, SEM OMBROS/CLAVÍCULAS) ====================
    n_raw = load_on_1080(NECK_SRC)
    n_fg_raw = get_fg(n_raw)
    ny, nx = np.where(n_fg_raw)
    print(f'Raw neck bbox: x={nx.min()}..{nx.max()} (w={nx.max()-nx.min()}), y={ny.min()}..{ny.max()}')

    # Largura anatômica fiel à referência feminina (~324px no meio do pescoço, ao invés de 250px fino demais!)
    mid_y = int(ny.min() + (ny.max() - ny.min()) * 0.45)
    neck_col_xs = np.where(n_fg_raw[mid_y])[0]
    raw_neck_w = neck_col_xs.max() - neck_col_xs.min()
    n_scale = 324.0 / raw_neck_w
    raw_ncx = (nx.min() + nx.max()) / 2.0
    dx_n = 540.0 - (540.0 + (raw_ncx - 540.0) * n_scale)
    # Posiciona topo estendido do pescoço alto em y=795 (bem atrás da mandíbula y=1068)
    raw_ntop_scaled = 720.0 + (ny.min() - 720.0) * n_scale
    dy_n = 795.0 - raw_ntop_scaled
    n_rgb = load_on_1080(NECK_SRC, scale=n_scale, dx=dx_n, dy=dy_n)
    n_fg_full = get_fg(n_rgb)

    # Recorta as asas laterais de ombro/trapézio e os ossinhos das clavículas da máscara do pescoço!
    # O pescoço mantém APENAS o cilindro vertical + tendões esternocleidomastóideos terminando em U suave
    # na fúrcula esternal (y≈1220), deixando 100% dos ombros, trapézios e clavículas para o Torso!
    yy_n, xx_n = np.mgrid[0:1440, 0:1080]
    # Mede a meia-largura real do cilindro do pescoço em y=1040 (antes da curva dos ombros)
    xs_1040 = np.where(n_fg_full[1040])[0]
    cyl_hw = (xs_1040.max() - xs_1040.min()) / 2.0 if len(xs_1040) else 162.0
    # Até y=1110 segue o cilindro natural; de y=1110..1225 fecha suavemente em U dentro das clavículas (sem pegar ombro!)
    neck_keep = np.zeros((1440, 1080), dtype=bool)
    for y in range(790, 1230):
        if y <= 1115:
            hw = cyl_hw + 6
        else:
            t = (y - 1115) / (1225 - 1115)
            # Curva elíptica suave na base da fúrcula (afunila para dentro das clavículas do torso)
            hw = (cyl_hw + 6) * max(0.0, np.sqrt(max(0.0, 1.0 - (t ** 1.7))))
        if hw >= 8:
            x0_k = int(round(540 - hw))
            x1_k = int(round(540 + hw))
            neck_keep[y, max(0, x0_k):min(1080, x1_k)] = True
    n_fg = n_fg_full & neck_keep
    ny2, nx2 = np.where(n_fg)
    print(f'Aligned neck (cylinder only, no clavicles): x={nx2.min()}..{nx2.max()} (w={nx2.max()-nx2.min()}), y={ny2.min()}..{ny2.max()}')

    # Limpa contorno preto artificial no topo estendido (y < 860) e qualquer traço horizontal de clavícula na base (y > 1165)
    neck_ink_excl = np.zeros((1440, 1080), dtype=bool)
    neck_ink_excl[:860, :] = True
    # Remove os riscos horizontais das clavículas que ficam nas laterais baixas (y > 1150 fora do V central dos tendões)
    neck_ink_excl[1155:, :460] = True
    neck_ink_excl[1155:, 620:] = True
    neck_ink_excl[1195:, :] = True

    # ==================== 3. TORSO / OMBROS CONTÍNUOS (SEM CORTE PLANO + DONO DAS CLAVÍCULAS) ====================
    t_raw = load_on_1080(TORSO_SRC)
    t_fg_raw = get_fg(t_raw)
    ty, tx = np.where(t_fg_raw)
    print(f'Raw torso bbox: x={tx.min()}..{tx.max()} (w={tx.max()-tx.min()}), y={ty.min()}..{ty.max()}')

    # Escala para casar a curva contínua do trapézio/ombros com o pescoço de ~324px e encostar nas bordas 0..1080!
    t_scale = 1.09
    raw_tcx = (tx.min() + tx.max()) / 2.0
    dx_t = 540.0 - (540.0 + (raw_tcx - 540.0) * t_scale)
    raw_tbot_scaled = 720.0 + (ty.max() - 720.0) * t_scale
    dy_t = 1444.0 - raw_tbot_scaled
    t_rgb = load_on_1080(TORSO_SRC, scale=t_scale, dx=dx_t, dy=dy_t)
    t_fg = get_fg(t_rgb)
    ty2, tx2 = np.where(t_fg)
    print(f'Aligned torso (continuous uncut shoulders): x={tx2.min()}..{tx2.max()}, y={ty2.min()}..{ty2.max()}')

    # Regra Single-Owner Hatching + Continuidade dos Ombros:
    # NÃO corta a silhueta (`t_fg`) horizontalmente! Mantém a curva contínua do ombro/trapézio subindo atrás do pescoço!
    # Remove apenas o contorno vertical interno do toco de pescoço do torso na faixa oculta atrás do pescoço (y < 1095)
    # e mantém 100% da curva externa dos ombros/trapézios + 100% das clavículas intactas!
    torso_ink_excl = np.zeros((1440, 1080), dtype=bool)
    torso_ink_excl[:1095, 360:720] = True
    # Remove eventual hachura duplicada bem no miolo central acima das clavículas (x=420..660, y < 1190)
    torso_ink_excl[:1190, 420:660] = True

    # Extrai todas as 5 peças em 5 camadas overlay!
    data = {}
    data['head'] = separate_layers('head_base', h_rgb, head_mask, skin_lum, include_rim=True, rim_thickness=22, rim_inset=13)
    data['ear_left'] = separate_layers('ear_left', h_rgb, ear_L_mask, skin_lum, include_rim=False)
    data['ear_right'] = separate_layers('ear_right', h_rgb, ear_R_mask, skin_lum, include_rim=True, rim_thickness=14, rim_inset=9)
    # Rim do pescoço limitado à parede vertical direita (antes de curvar para o peito), sem risco diagonal no peito!
    n_fg_smooth = smooth_mask(n_fg, radius_1x=2.2, thresh=128)
    neck_for_rim = n_fg_smooth.copy()
    neck_for_rim[1135:, :] = False
    neck_res = separate_layers('neck', n_rgb, n_fg, skin_lum, include_rim=False, extra_ink_exclude=neck_ink_excl)
    n_ink_mask = n_fg_smooth & ((0.299*n_rgb[:,:,0]+0.587*n_rgb[:,:,1]+0.114*n_rgb[:,:,2]) < 80) & (~neck_ink_excl)
    n_rim_mask = smooth_mask(make_right_rim_mask(neck_for_rim, thickness=16, inset=11, mode='vertical_right'), radius_1x=1.4) & n_fg_smooth & (~n_ink_mask)
    neck_res['rim'] = trace_mask(n_rim_mask, 'neck_04_rim', 'shape')
    data['neck'] = neck_res
    data['torso'] = separate_layers('torso', t_rgb, t_fg, skin_lum, include_rim=True, rim_thickness=20, rim_inset=14, rim_mode='shoulder_right', extra_ink_exclude=torso_ink_excl)

    js_path = os.path.join(OUT_ASSETS, 'partsData.js')
    with open(js_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-gerado pelo pipeline VTracer Feminino (Valkyrie HQ — 5 sub-camadas overlay por peça)\n')
        f.write('export const valkyrieData = ')
        json.dump(data, f, separators=(',', ':'))
        f.write(';\n')
    print(f'\nDONE! Saved {js_path} ({os.path.getsize(js_path)//1024} KB)')


if __name__ == '__main__':
    main()
