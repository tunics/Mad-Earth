import { brawlerData } from '../assets/brawler_hq/partsData.js';

export const suits = [
  {
    id: 'brawler_torso',
    label: 'Ombros Nus HQ (Brawler)',
    gender: 'M',
    weight: 2.5,
    buildBack(h) {
      const { vec } = h;
      return (
        vec(brawlerData.torso.base, 'var(--skin)', 'base') +
        vec(brawlerData.torso.shade, '#000000', 'shade', 0.56, 'overlay') +
        vec(brawlerData.torso.shine, '#ffffff', 'shine', 0.62, 'overlay') +
        vec(brawlerData.torso.ink, '#100b13', 'black')
      );
    },
    buildFront() {
      return '';
    },
    buildRimRight(h) {
      return h.vec(brawlerData.torso.rim, 'var(--rim)', 'edge', 0.85, 'overlay');
    },
  },
  {
    id: 'marco_collar',
    label: 'Macacão Clássico (Marco)',
    gender: 'U',
    weight: 2,
    buildBack(h) {
      const { path, both, fill, bk } = h;
      return (
        path('M480 975H600V1232H480Z') +
        both(
          fill('M-15 1228L102 1179 133 1029Q181 979 291 928H540V1460H-15Z', 'var(--suit)', 14) +
            bk('M149 1050Q212 980 315 950H540V1460H342L207 1248Z')
        )
      );
    },
    buildFront(h) {
      const { path, both, fill, bk, sh, ha, hi, marks } = h;
      return both(
        fill('M540 1312L393 1294 385 1455H540Z', '#423639') +
          bk(
            'M400 1333L540 1354V1368L400 1358ZM95 1190L340 1381 355 1450 316 1450 308 1392 87 1217 0 1250V1230ZM0 1322L148 1226 190 1263 0 1416Z'
          ) +
          sh('M140 1058L399 1224 371 1450H310L300 1380 119 1240Z', 0.22) +
          fill('M126 1029Q193 1114 408 1222L376 1460 116 1233Z', 'var(--suit)', 11) +
          fill('M151 1067L227 1131 236 1321 166 1267Z', '#292326', 7) +
          hi('M135 1048L212 1123 393 1228 361 1241 205 1135 137 1077ZM0 1241L89 1211 0 1268Z', 0.58) +
          bk(
            'M269 1156L289 1286 274 1303 287 1296 301 1372 299 1293 342 1264 294 1281ZM166 1241L180 1231 194 1234 237 1191 201 1234 208 1235 184 1243 177 1252Z'
          ) +
          ha('M3 1400L209 1261 159 1339 120 1337ZM149 1076L217 1114 123 1180Z') +
          path('M311 1258a15 17 0 1 0 30 0a15 17 0 1 0 -30 0', '#977557', 'stroke="#130f18" stroke-width="6"') +
          hi('M317 1262Q315 1238 330 1249Z', 0.9) +
          marks(222, 1310, 5, 4, 15, -43, 43) +
          marks(450, 1397, 6, 1, 13, -52, 50)
      );
    },
    buildRimRight(h) {
      return h.rim(
        'M881 959Q970 989 970 1041L983 1181 1080 1218V1250L969 1199 950 1223 945 1190 932 1197 947 1023Z'
      );
    },
  },
];
