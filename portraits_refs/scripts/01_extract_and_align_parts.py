import os
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

BASE = r'D:\Users\81358067\.gemini\antigravity\brain\6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0'
WORK = os.path.join(BASE, 'scratch', 'pilot_pipeline')
PARTS_DIR = os.path.join(WORK, 'parts_png')
os.makedirs(PARTS_DIR, exist_ok=True)


def chroma_to_rgba(path, target_size=(1080, 1440)):
    im = Image.open(path).convert('RGB')
    if im.size != target_size:
        im = im.resize(target_size, Image.Resampling.LANCZOS)
    arr = np.array(im, dtype=np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    # Remove #00FF88 chroma green cleanly
    green_excess = g - np.maximum(r, b)
    bg = (g > 135) & (green_excess > 38)
    rgba = np.zeros((target_size[1], target_size[0], 4), dtype=np.uint8)
    rgba[:, :, :3] = arr.astype(np.uint8)
    rgba[:, :, 3] = np.where(bg, 0, 255).astype(np.uint8)
    # Despill residual green fringe on border pixels
    spill = (rgba[:, :, 3] > 0) & (green_excess > 12)
    rgba[spill, 1] = np.minimum(rgba[spill, 1], np.maximum(rgba[spill, 0], rgba[spill, 2]))
    return Image.fromarray(rgba, 'RGBA')


def align_by_bbox(part_im, ref_im, mode='head'):
    """Alinha a imagem extraída pelo Nano Banana para cravar exatamente no registro do master."""
    p = np.array(part_im)
    r = np.array(ref_im)
    pa = p[:, :, 3] > 128
    ra = r[:, :, 3] > 128

    if mode == 'head':
        # Alinha topo do crânio (y_min) e centro horizontal + largura do crânio (y=260..500)
        py_top = np.where(pa)[0].min()
        ry_top = np.where(ra)[0].min()
        # Largura em y=420 (têmporas)
        pxs = np.where(pa[420, :])[0]
        rxs = np.where(ra[420, :])[0]
        pw = pxs.max() - pxs.min()
        rw = rxs.max() - rxs.min()
        scale = rw / pw
        # Checa altura até o queixo
        py_bot = np.where(pa)[0].max()
        # No master, o queixo (y onde o pescoço começa em x=540: procura linha preta horizontal em y=1040..1130)
        rc = r[1030:1130, 520:560, :3].mean(axis=(1, 2))
        ry_chin = 1030 + np.argmin(rc) + 8
        ph = py_bot - py_top
        rh = ry_chin - ry_top
        scale_y = rh / ph
        # Usa escala média uniforme se muito próximas, senão ajusta x/y ligeiramente para registro perfeito
        nw = int(round(1080 * scale))
        nh = int(round(1440 * scale_y))
        resized = part_im.resize((nw, nh), Image.Resampling.LANCZOS)
        rp = np.array(resized)
        rpa = rp[:, :, 3] > 128
        ry_t = np.where(rpa)[0].min()
        rx_c = (np.where(rpa[min(nh - 1, int(420 * scale_y)), :])[0].min() +
                np.where(rpa[min(nh - 1, int(420 * scale_y)), :])[0].max()) / 2.0
        canvas = Image.new('RGBA', (1080, 1440), (0, 0, 0, 0))
        dx = int(round(540 - rx_c))
        dy = int(round(ry_top - ry_t))
        canvas.paste(resized, (dx, dy), resized)
        print(f'[head] scale_x={scale:.4f}, scale_y={scale_y:.4f}, shift=({dx},{dy}), ry_top={ry_top}, ry_chin={ry_chin}')
        return canvas, ry_chin

    elif mode == 'torso':
        # Alinha pela borda inferior dos ombros (y=1200..1439) comparando com o master
        # O torso do Nano Banana já foi gerado sobre 01_master_locked_chroma.png (1080x1440)
        # Verificamos o deslocamento vertical comparando a linha preta do ombro esquerdo em x=120
        py_sh = np.where(pa[:, 120])[0].min()
        ry_sh = np.where(ra[:, 120])[0].min()
        dy = int(ry_sh - py_sh)
        canvas = Image.new('RGBA', (1080, 1440), (0, 0, 0, 0))
        canvas.paste(part_im, (0, dy), part_im)
        arr_c = np.array(canvas)
        if dy < 0:
            arr_c[1440 + dy:, :] = arr_c[1440 + dy - 1:1440 + dy, :]
        print(f'[torso] shoulder y: part={py_sh}, ref={ry_sh}, dy={dy}')
        return Image.fromarray(arr_c, 'RGBA')

    elif mode == 'neck':
        # Mantém escala 1:1 com o master (já gerado sobre 01_master_locked_chroma.png) e alinha centro X=540
        p_xs = np.where(pa[1050, :])[0]
        p_cx = (p_xs.min() + p_xs.max()) / 2.0 if len(p_xs) else 540
        dx = int(round(540 - p_cx))
        # Alinha o V da sombra sob o queixo com o master (y ≈ 1110)
        dy = 0
        canvas = Image.new('RGBA', (1080, 1440), (0, 0, 0, 0))
        canvas.paste(part_im, (dx, dy), part_im)
        print(f'[neck] 1:1 align shift=({dx},{dy})')
        return canvas

    return part_im


def dilate_mask(mask_bool, radius=5):
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L')
    im = im.filter(ImageFilter.MaxFilter(radius * 2 + 1))
    return np.array(im) > 128


def erode_mask(mask_bool, radius=2):
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L')
    im = im.filter(ImageFilter.MinFilter(radius * 2 + 1))
    return np.array(im) > 128


def main():
    master = Image.open(os.path.join(WORK, '01_master_rgba.png')).convert('RGBA')
    head_raw = chroma_to_rgba(os.path.join(BASE, '02_head_clean_1797940910380.jpg'))
    neck_raw = chroma_to_rgba(os.path.join(BASE, '03_neck_expanded_1797940957045.jpg'))
    torso_raw = chroma_to_rgba(os.path.join(BASE, '04_torso_expanded_1797940923997.jpg'))

    head_im, chin_y = align_by_bbox(head_raw, master, 'head')
    torso_im = align_by_bbox(torso_raw, master, 'torso')
    neck_im = align_by_bbox(neck_raw, master, 'neck')

    # Limpa a elipse superior falsa do pescoço (acima de y=990, que fica sempre atrás do queixo):
    # substitui pixels escuros acima de y=980 pela cor base média de pele para nunca vazar linha preta se olhar p/ cima
    neck_arr = np.array(neck_im)
    head_arr = np.array(head_im)
    master_arr = np.array(master)

    # Estima cor base da pele a partir da testa limpa da cabeça
    skin_patch = head_arr[260:420, 460:620, :3]
    skin_base_rgb = np.median(skin_patch.reshape(-1, 3), axis=0).astype(np.uint8)
    print('Detected skin base RGB:', skin_base_rgb.tolist())

    # ==================== PESCOÇO: SANGRIA ALTA CONTÍNUA (ZERO DEGRAU) ====================
    # Estica suavemente a coluna do pescoço para cima (de y=985 até y=820) com leve afunilamento,
    # eliminando a "tampa cilíndrica" e qualquer degrau horizontal perto da mandíbula!
    na = neck_arr[:, :, 3] > 128
    xs_g = np.arange(1080)[None, :]
    ys_g = np.arange(1440)[:, None]

    # Limpa acima de y=992 e reconstrói uma coluna contínua subindo até y=820 atrás da cabeça
    neck_arr[:992, :, 3] = 0
    ref_row_y = 995
    ref_xs = np.where(neck_arr[ref_row_y, :, 3] > 128)[0]
    if len(ref_xs):
        xL0, xR0 = ref_xs.min(), ref_xs.max()
        for y in range(820, 995):
            # Afunila suavemente para dentro conforme sobe atrás da mandíbula (0px em y=995 -> 26px em y=820)
            t = (995 - y) / (995 - 820)
            inset = int(round(26 * t))
            xL = xL0 + inset
            xR = xR0 - inset
            # Preenche com pele base limpa + borda preta lateral contínua (12px) para não ter quebra!
            neck_arr[y, xL:xR + 1, :3] = skin_base_rgb
            neck_arr[y, xL:xR + 1, 3] = 255
            # Mantém sombra na lateral direita e destaque na esquerda igual à linha y=995
            neck_arr[y, xL:xL + 12, :3] = [16, 11, 19]
            neck_arr[y, xR - 12:xR + 1, :3] = [16, 11, 19]

    # Na base inferior do pescoço (y > 1245), remove apenas a borda preta inferior (mantendo os traços internos)
    na2 = neck_arr[:, :, 3] > 128
    bot_outer = na2 & (~erode_mask(na2, 14)) & (ys_g > 1255)
    neck_arr[bot_outer, 3] = 0
    neck_im = Image.fromarray(neck_arr, 'RGBA')

    # ==================== TORSO: REGRA SINGLE-OWNER HATCHING ====================
    # Remove hachuras/traços internos duplicados do pescoço na área central do torso onde o pescoço sobrepõe,
    # preservando o contorno superior dos ombros, as clavículas e as hachuras externas dos ombros!
    torso_arr = np.array(torso_im)
    ta = torso_arr[:, :, 3] > 128
    # Encontra o contorno superior do torso (mantém 26px de margem a partir da borda superior para preservar o traço do trapézio)
    top_edge_keep = ta & (~erode_mask(ta, 24))
    # Região central sob o pescoço (acima das clavículas): cobre também os dois cantinhos logo acima da clavícula
    clav_y = np.where((xs_g >= 285) & (xs_g <= 795), 1372 - 0.00022 * ((xs_g - 540) ** 2), 1320)
    neck_overlap_zone = ta & (~top_edge_keep) & (xs_g >= 245) & (xs_g <= 835) & (ys_g < clav_y)
    # Remove traços pretos/hachuras (lum < 125) nessa zona de sobreposição, mantendo pele limpa (sem mudar a sombra original do ombro!)
    t_lum = torso_arr[:, :, :3].mean(axis=2)
    dup_ink = neck_overlap_zone & (t_lum < 125)
    dup_ink_clean = dilate_mask(dup_ink, 2) & neck_overlap_zone
    # Preenche usando apenas pele base na esquerda/centro e a cor real da sombra do ombro na direita
    shadow_skin_rgb = np.array([175, 114, 74], dtype=np.uint8)
    left_clean = dup_ink_clean & (xs_g < 685)
    right_clean = dup_ink_clean & (xs_g >= 685)
    torso_arr[left_clean, :3] = skin_base_rgb
    torso_arr[right_clean, :3] = shadow_skin_rgb
    torso_im = Image.fromarray(torso_arr, 'RGBA')

    # Salva as 3 bases principais alinhadas
    head_im.save(os.path.join(PARTS_DIR, 'head_base.png'))
    neck_im.save(os.path.join(PARTS_DIR, 'neck.png'))
    torso_im.save(os.path.join(PARTS_DIR, 'torso.png'))

    # ==================== EXTRAÇÃO PIXEL-EXATA DAS ORELHAS ====================
    ma = master_arr[:, :, 3] > 128
    ha = head_arr[:, :, 3] > 128
    ha_dil = dilate_mask(ha, 3)

    ys = np.arange(1440)[:, None]
    xs = np.arange(1080)[None, :]

    ear_band = (ys >= 520) & (ys <= 812)
    ear_l_mask = ma & (~ha_dil) & ear_band & (xs < 540)
    ear_r_mask = ma & (~ha_dil) & ear_band & (xs >= 540)

    # Inclui uma pequena sangria (20px para dentro do rosto) com cor da pele base p/ nunca abrir fresta no parallax!
    def build_ear(mask, is_left):
        arr = np.zeros((1440, 1080, 4), dtype=np.uint8)
        # Pega pixels originais do master (expandindo 2px para dentro para manter o contorno inteiro sem pegar a bochecha)
        ext = dilate_mask(mask, 2) & ma & ear_band
        arr[ext] = master_arr[ext]
        # Cria aba interna de sangria (bleed) atrás da borda da cabeça
        ys_e, xs_e = np.where(mask)
        if len(ys_e):
            y_min, y_max = ys_e.min() + 18, ys_e.max() - 18
            for y in range(y_min, y_max):
                row_x = np.where(ext[y])[0]
                if len(row_x) == 0:
                    continue
                if is_left:
                    x_edge = row_x.max()
                    arr[y, x_edge:min(1080, x_edge + 26), :3] = skin_base_rgb
                    arr[y, x_edge:min(1080, x_edge + 26), 3] = 255
                else:
                    x_edge = row_x.min()
                    arr[y, max(0, x_edge - 26):x_edge, :3] = skin_base_rgb
                    arr[y, max(0, x_edge - 26):x_edge, 3] = 255
        return Image.fromarray(arr, 'RGBA')

    ear_l_im = build_ear(ear_l_mask, True)
    ear_r_im = build_ear(ear_r_mask, False)
    ear_l_im.save(os.path.join(PARTS_DIR, 'ear_left.png'))
    ear_r_im.save(os.path.join(PARTS_DIR, 'ear_right.png'))

    # ==================== EXTRAÇÃO PIXEL-EXATA DAS FEIÇÕES FACIAIS ====================
    # Diferença de cor entre master e head_clean dentro do rosto!
    diff = np.linalg.norm(master_arr[:, :, :3].astype(np.float32) - head_arr[:, :, :3].astype(np.float32), axis=2)
    m_lum = master_arr[:, :, :3].mean(axis=2)
    h_lum = head_arr[:, :, :3].mean(axis=2)
    # Pixels pertencentes a traços/sombras/luzes das feições (que não existem no head_clean)
    feat_mask = ma & ha & ((diff > 24) | (m_lum < 75))

    def save_region(name, y0, y1, x0, x1, mask_override=None, dil=2):
        reg = np.zeros((1440, 1080), dtype=bool)
        if mask_override is not None:
            reg = mask_override
        else:
            reg[y0:y1, x0:x1] = feat_mask[y0:y1, x0:x1]
        if dil > 0:
            reg = dilate_mask(reg, dil)
            # Restringe à caixa
            box = np.zeros_like(reg)
            box[y0:y1, x0:x1] = True
            reg = reg & box & ma
        out = np.zeros((1440, 1080, 4), dtype=np.uint8)
        out[reg] = master_arr[reg]
        im = Image.fromarray(out, 'RGBA')
        im.save(os.path.join(PARTS_DIR, f'{name}.png'))
        return im, reg

    # 1. Sobrancelhas (y=510..605) — separa bem acima dos olhos!
    # Encontra a borda inferior exata das sobrancelhas (faixa preta grossa em y=510..610)
    dark_m = (m_lum < 60) & ma
    brow_l_m = dark_m & (ys >= 510) & (ys <= 605) & (xs >= 255) & (xs <= 525)
    brow_r_m = dark_m & (ys >= 510) & (ys <= 605) & (xs >= 555) & (xs <= 825)
    # Também inclui sombra/traço logo colado à sobrancelha
    brow_l_im, _ = save_region('brow_left', 505, 608, 250, 530, mask_override=brow_l_m, dil=2)
    brow_r_im, _ = save_region('brow_right', 505, 608, 550, 830, mask_override=brow_r_m, dil=2)

    # 2. Olhos (y=595..685)
    eye_l_im, _ = save_region('eye_left', 595, 685, 285, 505, dil=2)
    eye_r_im, _ = save_region('eye_right', 595, 685, 575, 795, dil=2)

    # 3. Nariz (máscara em trapézio nasal: ponte estreita abaixo das sobrancelhas y>=634, x=504..584;
    # base/narinas x=460..624 em y=680..850 — nunca invade cantos dos olhos ou sobrancelhas!)
    nose_trap = (
        feat_mask
        & (ys >= 634)
        & (ys <= 850)
        & (
            ((ys < 682) & (xs >= 504) & (xs <= 582))
            | ((ys >= 682) & (xs >= 460) & (xs <= 624))
        )
    )
    nose_im, _ = save_region('nose', 634, 850, 460, 624, mask_override=nose_trap, dil=1)

    # 4. Boca (y=850..965, x=380..700)
    mouth_im, _ = save_region('mouth', 850, 965, 380, 700, dil=2)

    # ==================== CONTACT SHEET + TESTE DE RECOMPOSIÇÃO ====================
    recomp = Image.new('RGBA', (1080, 1440), (24, 18, 36, 255))
    for layer_im in [torso_im, neck_im, ear_l_im, ear_r_im, head_im, eye_l_im, eye_r_im, brow_l_im, brow_r_im, nose_im, mouth_im]:
        recomp.alpha_composite(layer_im)
    recomp.save(os.path.join(WORK, '02_recomposed_test.png'))

    # Mini prancha comparativa: Master | Recomposed | HeadClean | Neck | Torso
    w_s, h_s = 360, 480
    sheet = Image.new('RGBA', (w_s * 5, h_s), (20, 16, 28, 255))
    bg_m = Image.new('RGBA', (1080, 1440), (24, 18, 36, 255))
    bg_m.alpha_composite(master)
    items = [
        ('MASTER', bg_m),
        ('RECOMPOSTO (11 LAYERS)', recomp),
        ('HEAD CLEAN', head_im),
        ('NECK EXPANDED', neck_im),
        ('TORSO EXPANDED', torso_im),
    ]
    dr = ImageDraw.Draw(sheet)
    for i, (lbl, im_x) in enumerate(items):
        thumb = Image.new('RGBA', (1080, 1440), (24, 18, 36, 255))
        thumb.alpha_composite(im_x)
        thumb = thumb.resize((w_s, h_s), Image.Resampling.LANCZOS)
        sheet.paste(thumb, (i * w_s, 0))
        dr.rectangle([i * w_s + 8, 8, i * w_s + 240, 32], fill=(0, 0, 0, 190))
        dr.text((i * w_s + 14, 14), lbl, fill=(255, 200, 80, 255))
    sheet.save(os.path.join(WORK, '02_parts_contact_sheet.png'))
    print('Saved 02_parts_contact_sheet.png and all 11 PNG parts!')


if __name__ == '__main__':
    main()
