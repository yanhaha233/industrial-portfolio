// All animation is drawn in the panorama's 2038 × 772 coordinate system.
// Each small canvas has a two-pixel grid and only redraws its own part of the scene.
const round = n => 2 * Math.round(n / 2);
const wave = (time, period) => (1 - Math.cos(time * Math.PI * 2 / period)) / 2;
function ease(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}
const hold = (t, start, end, duration) => ease((t-start)/duration) - ease((t-end)/duration);

function layer(parent, x, y, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width / 2;
  canvas.height = height / 2;
  Object.assign(canvas.style, {
    left: x / 2038 * 100 + '%', top: y / 772 * 100 + '%',
    width: width / 2038 * 100 + '%', height: height / 772 * 100 + '%'
  });
  parent.append(canvas);
  const ctx = canvas.getContext('2d');
  ctx.scale(.5, .5);
  ctx.translate(-x, -y);
  function rect(color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function poly(color, ...points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let n = 2; n < points.length; n += 2) ctx.lineTo(points[n], points[n + 1]);
    ctx.closePath();
    ctx.fill();
  }
  function oval(color, x, y, rx, ry) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function glow(x, y, r, color) {
    const g = ctx.createRadialGradient(x,y,0, x,y,r);
    g.addColorStop(0, color);
    g.addColorStop(1, '#ff820000');
    rect(g, x-r, y-r, r*2, r*2);
  }
  return {ctx, rect, poly, oval, glow, clear: () => ctx.clearRect(x, y, width, height)};
}

// Warehouse floor, with lane markings in the same perspective as the racks.
function lane({poly, rect}) {
  const concrete = '#ab8d86';
  poly(concrete, 1524,588,1546,562,1584,544,1598,534,1620,530,
    1636,548,1668,560,1672,594,1694,604,1660,620,1550,624,1524,614);
  poly('#c09884',1514,576,1588,546,1620,538,1608,550,1540,576);
  poly('#a18885',1572,604,1664,566,1664,588,1632,606);
  poly('#93797a',1490,612,1664,538,1664,540,1498,614);
  poly('#927779',1482,598,1488,596,1686,608,1682,610);
  poly('#887477',1518,580,1522,578,1698,588,1694,590);
  poly('#ffd050',1506,590,1514,588,1692,600,1688,602);
  poly('#ffcf55',1570,560,1576,558,1698,566,1696,568);
  for (let i=0;i<3;i++) {
    const x = 1534+i*30, y = 568-i*12;
    poly('#ffd470',x,y, x+20,y-8, x+26,y-8, x+6,y);
  }
  poly('#ffc059', 1552,604, 1566,598, 1576,598, 1562,604);
  poly('#ffc563', 1600,584, 1612,580, 1622,580, 1610,584);
  poly('#ffc563', 1644,566, 1656,562, 1664,562, 1652,566);
  rect('#edb578',1642,612,12,4);
  rect('#ffcc79',1568,568,10,2);
  rect('#957779',1578,620,16,2);
  rect('#cb9981',1604,612,22,4);
  rect('#cb9981',1534,606,8,2);
}

function robot(art, t, highlighted) {
  const {ctx, poly, rect, oval, glow} = art;
  art.clear();
  lane(art);
  // A bidirectional AGV eases into each stop before reversing along the aisle.
  const phase = (t + 1.05) % 10.6;
  const near = hold(phase, 0, 5.6, 3.35);
  const parked = near === 1 || near === 0;
  const x = round(1662 - 166 * near);
  const y = round(568 + 60 * near);
  const size = .83 + near * .18;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  const ink = '#1b100e';
  poly('#41303276',-62,-5, -12,-25, 74,-18, 72,-10, 20,9, -50,6);
  poly('#361f25ad',-56,-10, 42,-21, 60,-12, 16,4, -52,1);
  if (highlighted || !parked) {
    poly(highlighted ? '#ffeb8c91' : '#fff0a353', -44,-14, -4,-12, -30,6, -92,2);
  }
  poly(ink,-58,-42, -14,-58, 52,-54, 58,-50, 58,-12, 16,3, -54,-2, -58,-6);
  poly('#413334',-54,-24, 12,-20, 54,-36, 54,-17, 12,-3, -54,-8);
  poly('#201919',12,-20, 54,-36, 54,-17, 12,-3);
  poly('#e07a0f',8,-40, 54,-50, 54,-26, 12,-11);
  poly('#fca51a',12,-40, 54,-50, 54,-44, 14,-20);
  poly('#ffc51b',-54,-40, 12,-36, 12,-12, -54,-16);
  poly('#ffdc33',-54,-40, -12,-54, 52,-50, 12,-35);
  poly('#ffe781',-54,-40, 12,-36, 52,-50, 52,-47, 12,-33, -54,-37);
  poly('#69422c',-36,-41, -10,-52, 40,-49, 10,-39);
  for (let i=0;i<3;i++) {
    const left=18+i*11, bottom=-16-i*4;
    poly('#34201a',left,bottom, left+6,bottom-16, left+12,bottom-18, left+6,bottom-2);
    rect('#211918',left-1,bottom+6,7,3);
  }
  poly('#42220e',-48,-34, 4,-30, 4,-20, -48,-23);
  poly('#fff6c7',-44,-31, 0,-28, 0,-22, -44,-25);
  poly('#302125',-40,-22, -10,-20, -10,-4, -40,-6);
  rect('#120e13',-36,-18,22,12);
  rect('#796664',-30,-14,8,4);
  rect(parked ? '#99ffac' : '#ffdc69',-26,-14,4,4);
  if (highlighted) glow(-24,-26,36,'#fff8a4ce');
  oval('#251516',-2,-46,15,5);
  rect('#49271a',-14,-54,24,8);
  poly('#bb440d',-12,-52,-12,-66,-8,-72,4,-72,8,-66,8,-52);
  rect('#ff9015',-10,-66,14,12);
  rect('#ffec5b',-8,-66,8,8);
  const pulse = Math.pow(wave(t, parked ? 1.8 : .95), 3);
  ctx.globalAlpha = .35 + pulse * .65;
  glow(-2,-62,31,'#ff7000');
  rect('#fffbd8',-8,-66,10,6);
  ctx.restore();
}

// Sleeping tabby. The paws stay planted as the ribcage rises.
// The base of the tail follows the rump, with most movement near the tip.
function tabby(art, t, petTime) {
  const {ctx, rect, poly, oval} = art;
  const ink = '#351b14', cream = '#fff1d3', peach = '#ffc998', orange = '#ed781f';
  const blink = (t + 3) % 14;
  const attention = Math.max(hold(blink, 5.2, 7.65, .46), hold(petTime, 0, 2.35, .26));
  const lift = round(attention * 24);
  const breath = round(4 * wave(t, 3.45));
  const flick = round(6 * hold(t % 4.8, 1.5, 1.75, .15) + 4 * hold(petTime,.08,.4,.14));
  art.clear();
  // Cushion and the band of sun on the sill under the moving tail.
  rect('#865039',1194,390,70,14);
  rect('#663821',1196,390,66,9);
  rect('#ffb043',1220,395,44,8);
  rect('#ffde7f',1248,395,16,5);
  oval('#48272397',1204,398,66,8);
  poly('#211b14',1116,394,1124,384,1220,382,1230,400,1118,402);
  rect('#52604c',1120,390,92,6);
  rect('#303a30',1120,396,96,4);
  oval(ink,1208,370-breath/2,55,25+breath/2);
  oval(cream,1208,370-breath/2,52,22+breath/2);
  poly('#d98c65',1180,378,1190,386,1210,390,1230,380,1236,392,1180,392);
  poly(orange,1172,354-breath,1194,348-breath,1222,348-breath,
    1240,352-breath,1256,362,1258,378,1244,384,1210,366,1192,376);
  poly('#b94612',1188,352-breath,1198,350-breath,1194,368,1190,362);
  poly('#ffb144',1204,350-breath,1228,350-breath,1244,356-breath,1210,354-breath);
  oval('#bb5017',1230,374,24,16);
  oval('#ef8023',1232,372,20,14);
  poly('#ffc060',1212,372,1218,362,1232,358,1242,364,1230,362,1222,366);
  poly('#c14e13',1220,376,1230,376,1240,384,1224,380);
  // Shoulders straighten when the cat wakes. The neck joins the jaw to the paws.
  poly(ink,1126,376,1134,352-lift/2,1150,348,1160,382,1138,388);
  poly('#e69863',1140,384,1160,366-lift,1188,362,1192,390,1164,392);
  poly(cream,1128,378,1132,356-lift/2,1156,354-lift,1176,356-lift,
    1184,380,1172,390,1138,386);
  poly(peach,1130,374-lift,1152,372-lift,1166,380-lift,1144,384-lift,1134,382-lift);
  poly('#f09137',1172,356-lift*.6,1182,370,1178,374,1172,366);
  for (const x of [1134,1166]) {
    const paw = x - round(attention * (x === 1134 ? 10 : 4));
    oval(ink,paw,386,14,6);
    oval(cream,paw,385,12,5);
    rect(peach,paw-10,386,2,4);
    rect(peach,paw-4,386,2,4);
  }

  ctx.save();
  ctx.translate(-round(4*attention), -lift);
  const left = 1132 - flick;
  poly(ink,1130,368,left,342+flick,1148,350,1156,350,1168,338,1176,362);
  poly(orange,1134,362,left+3,346+flick,1148,354,1158,354,1166,344,1172,360);
  poly('#ffad80',1160,354,1166,348,1168,358);
  poly('#ffb272',1136,358,left+6,350+flick,1144,356);
  oval(ink,1152,370,27,20);
  oval(cream,1152,370,25,18);
  poly(orange,1130,366,1136,356,1146,352,1160,352,1172,356,1176,364,1164,366,1152,360,1144,364,1138,364);
  rect('#b94715',1142,354,4,6);
  rect('#b94715',1156,352,4,6);
  poly(peach,1176,368,1174,378,1166,382,1150,386,1160,386,1172,382,1178,374);
  const open = attention > .5 && !(blink>6.5 && blink<6.66) && !(petTime>.7 && petTime<1.12);
  for (const x of [1138,1158]) {
    if (open) {
      oval(ink,x,370,4,6);
      rect('#fffff2',x-2,366,3,3);
      rect('#937337',x,372,2,2);
    } else {
      const happy = attention > .6;
      rect(ink,x-4,happy?370:368,10,2);
      rect(ink,x-2,happy?368:370,6,2);
    }
    rect('#ffa885',x-4,376,8,2);
  }
  poly('#9b4928',1144,374,1152,374,1148,379);
  rect(ink,1146,378,4,2);
  rect(ink,1142,380,4,2);
  rect(ink,1150,380,4,2);
  rect('#87472b',1166,374,12,2);
  rect('#87472b',1122,374,10,2);
  ctx.restore();

  const swing = 6*Math.sin(t*2.2) + (17+6*attention)*hold(t%5.4, .18, 2.2, .65)
    + 18*attention;
  const tail = [];
  for (let j=0; j<=18; j++) {
    const u=j/18;
    const bend = Math.max(0, u-.43) / .57;
    tail.push([round(1248+11*Math.sin(u*4.6)-42*u*u+8*bend*bend*attention),
      round(372+25*Math.sin(Math.min(u*3.1,Math.PI/2))+swing*(.38*bend-1.05*bend*bend))]);
  }
  tail.forEach(([x,y]) => oval(ink, x,y,10,9));
  tail.forEach(([x,y],j) => {
    const color = j>15 ? cream : j%6>=4 ? '#b64c11' : '#ff922b';
    oval(color,x,y,7,6);
    rect(j>15 ? '#fffce3':'#ffbd63',x-3,y-6,6,2);
  });
}

// Both hands have separate keystroke patterns. The wrist pivots at the cuff.
function typing(art, t, rest) {
  const {ctx, poly, rect, oval} = art;
  const ink = '#201216', skin = '#ffbe83', coral = '#dc683f';
  const active = rest < .4 && (t % 3.7 < 2.92);
  const beat = active ? Math.floor(t * 8) : 0;
  const reach = active ? [2,6,0,4,0,2,8,0][beat%8] : 0;
  const far = active ? [0,2,6,0,4,0,0][beat%7] : 0;

  // Key caps and shadow underneath the wrists.
  poly('#e9bc8c',862,530,900,520,934,522,922,554,874,554,862,550);
  poly('#774023',860,546,886,542,922,556,890,564,876,556);
  rect('#ffecc7',864,536,18,6);
  rect('#fff3cc',882,528,18,6);
  oval(ink,928,526-far,20,12);
  oval(skin,928,526-far,17,9);
  rect(coral,916,524-far,16,4);
  rect('#ffd39f',914,528-far,10,4);
  rect('#432c2a',922,532-far,14,4);
  poly('#121322',922,534-far,938,526-far,958,506,954,552,922,550);

  ctx.save();
  ctx.translate(-reach/2, -reach);
  poly(ink,860,550,860,536,866,532,868,526,876,524,882,518,892,514,
    902,516,920,530,932,540+reach,904,564+reach,888,560+reach,870,548);
  poly(skin,864,546,864,538,870,534,872,528,880,526,884,520,894,518,
    904,522,924,540+reach,900,560+reach,892,558+reach,872,544);
  poly(coral,866,536,874,534,886,540,872,538);
  poly(coral,874,526,882,526,892,534,882,530);
  poly(coral,884,520,890,520,898,528,890,524);
  poly('#ffda98',894,520,900,520,918,536+reach,906,536);
  poly('#ef8750',872,544,886,548,894,556+reach,900,560+reach,892,558+reach);
  ctx.restore();
  poly('#0d0d19',892,558-reach,898,546-reach,914,536-reach,
    934,538-reach,954,514,980,558,944,600,894,580);
  poly('#282942',896,558-reach,902,548-reach,916,540-reach,
    940,542-reach,964,554,966,572,942,594,906,582);
  poly('#414055',898,558-reach,912,544-reach,924,544-reach,908,552-reach);
  poly('#19192f',908,574,910,554-reach,922,544-reach,916,560-reach);
  poly('#25253e',926,548-reach,950,508,966,500,982,530,976,562,950,588,928,580);
  poly('#fff4dc',928,548-reach,952,502,958,502,938,548-reach,934,560-reach);
  rect('#c6c2ce',926,548-reach,4,10);
  if (active) {
    // A moving highlight advances through the diagram on the CRT.
    const dots = [[842,396],[846,410],[864,432],[838,442],[812,438]];
    const [x,y] = dots[Math.floor(t * 2.6)%dots.length];
    art.glow(x,y,14,'#c4ff6990');
    rect('#efffb5',x-2,y,6,4);
  }
}

function student(art, t, looking) {
  const {ctx, poly, rect, oval} = art;
  art.clear();
  const look = Math.max(hold(t%9.8, 2.8, 4.8, .62), hold(t%9.8, 7.3, 7.86, .32), looking);
  const breathing = round(3.4*wave(t, 4.3));
  const rise = round(look*9) + breathing;
  const ink = '#100b0e';
  // Narrow strip of wall visible when the chin lifts.
  poly('#785144',910,386,1036,392,1050,408,1030,458,978,472,940,472,940,434,910,434);
  poly('#52382f',910,402,1054,404,1040,416,910,412);
  rect('#ffce8b',902,378,4,18);
  rect('#49291c',906,374,4,26);
  rect('#805344',948,470,24,4);
  rect('#613e33',924,414,3,20);
  rect('#633f34',944,416,3,56);
  // Neck stays attached to the collar.
  poly(ink,970,416,1032,424,1034,464,980,478);
  poly('#ed915b',974,422,1026,430,1030,462,984,474);
  poly('#b55130',984,428,1024,432,1026,452,1002,456);
  ctx.save();
  ctx.translate(1002 + round(4*look), 448 - rise);
  ctx.rotate(.105*look);
  ctx.translate(-1002,-448);

  // Cheek, jaw, ear and a blink.
  poly(ink,922,398,946,380,992,394,1010,440,984,468,966,472,
    952,468,940,454,938,432,926,426);
  poly('#ffc28a',932,408,956,398,992,410,1004,442,978,466,
    966,468,954,464,944,452,942,426);
  poly('#e97840',968,442,990,438,998,446,986,456,978,464);
  poly('#ffd49a',942,422,958,430,964,452,946,446);
  const eyesShut = (t+.4)%3.62 < .16;
  const eyeX = look>.65 ? 944 : 948;
  rect('#48251b',eyeX-4,426,6,2);
  rect(ink,eyeX,430,eyesShut?6:3,eyesShut?2:9);
  if (!eyesShut) rect('#fff2cf',eyeX,431,2,2);
  rect('#ff9462',950,442,8,3);

  // Dark layered hair with a shifting rim of sunlight.
  const fringe = round(2*wave(t,2.6));
  poly(ink,902,396,902,384,918,368,912,366,936,354,926,348,928,342,
    938,346,962,338,956,330,986,330,990,326,1008,336,1018,326,1022,342,
    1040,342,1036,350,1062,368,1060,378,1054,376,1064,394,1058,398,
    1060,414,1054,412,1044,432,1036,438,1034,450,1020,454,1000,450,
    980,438,968,422,966,436,950,426,940,420,940,432,926,430,922,422,
    916,426,910,420,906,392);
  poly('#1c1418',912,392,940,360,982,344,1026,350,1054,378,1048,380,
    1056,400,1050,396,1040,426,1024,448,1006,446,980,430,
    970,416,962,428,942,410,934,420,926,406,922,416,920,400,912,412);
  poly('#382429',908,386,930,366,948,356,938,350,970,340,966,334,
    994,334,1008,342,1016,338,1016,348,1032,348,1030,352,1056,370,
    1042,368,1054,390,1040,382,1042,398,1020,390,1026,404,1002,402,
    986,394,992,406,974,400,966,406+fringe,950,394,952,408+fringe,
    938,392,932,406,928,386,920,396,922,382);
  poly('#5f3830',920,380,940,360,932,376,928,374);
  poly('#744333',934,386,940,372,948,370,946,378,952,378,952,384);
  poly('#613831',958,384,966,372,980,378,976,384,968,382,962,388);
  poly('#58312c',986,364,998,370,990,374);
  poly('#4c302f',1006,356,1022,366,1010,364);
  poly('#221719',962,360,974,348,996,346,1002,350,978,352);
  poly('#eda23a',904,390,916,372,938,358,946,358,928,372);
  poly('#ffbd40',924,346,934,348,962,338,976,338,948,348,932,350);
  poly('#ffd45d',958,330,988,330,1000,336,988,334,962,334);
  rect('#ffb740',1022,344,14,2);
  poly('#f4ac3b',1032,350,1060,368,1048,362,1034,356);
  oval('#34161a',978,430,12,16);
  oval('#ffa363',978,430,10,14);
  oval('#ffc182',976,428,8,12);
  poly('#d45230',972,428,974,422,982,428,982,438,978,438,976,430);
  ctx.restore();

  // The back of the collar shifts more slowly than the head.
  const h = breathing + round(look*3);
  poly('#11111d',950,498,972,472-h,1006,452-h,1044,444-h,1058,448-h,1064,466,1012,486);
  poly('#272943',960,490,978,472-h,1010,454-h,1046,448-h,1054,452-h,
    1058,462,1014,472,988,480);
  poly('#3a3b53',974,476-h,1018,454-h,1040,452-h,1010,460-h);
  poly('#17182c',974,484,1012,468,1060,460,1056,468,1004,478);
  poly('#282941',944,528,956,496,986,480,1006,486,984,504,972,544);
  poly('#fff5d9',948,512,960,492,986,482,992,482,968,496,954,516);
  typing(art, t, look);
}

export function animateRoom(panorama, initiallyPaused) {
  const parent = panorama.querySelector('.actors');
  const backdrop = panorama.querySelector('.backdrop');
  const pauseButton = panorama.querySelector('.motion-switch');
  const model = panorama.querySelector('.model');
  const reader = panorama.querySelector('.reader');
  const desk = layer(parent, 788, 286, 302, 330);
  const windowSeat = layer(parent, 1098, 284, 202, 144);
  const warehouse = layer(parent, 1380, 476, 386, 170);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = initiallyPaused, disposed = false, ready = false;
  let frame = 0, lastTime = 0, time = 0, petAt = -10, looking = 0;

  function tick(now) {
    if (now - lastTime >= 1000 / 24) {
      const delta = lastTime ? Math.min((now-lastTime)/1000,.12) : 0;
      time += delta;
      lastTime = now;
      const look = reader.matches(':hover,:focus-visible') ? 1 : 0;
      looking = Math.min(1, Math.max(0, looking + (look ? 1 : -1) * delta * 3));
      student(desk, time, ease(looking));
      tabby(windowSeat, time, time - petAt);
      robot(warehouse, time, model.matches(':hover,:focus-visible'));
    }
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(frame);
    lastTime = 0;
    const still = paused || reduced.matches;
    panorama.classList.toggle('still', still);
    pauseButton.hidden = reduced.matches;
    pauseButton.title = paused ? '继续书房动画' : '暂停书房动画';
    pauseButton.setAttribute('aria-label', pauseButton.title);
    if (ready && !disposed && !still && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function start() {
    ready = true;
    sync();
  }
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  if (backdrop.complete) start();
  else {
    sync();
    backdrop.addEventListener('load', start, {once:true});
  }
  return {
    pet() { if (!paused && !reduced.matches) petAt = time; },
    toggle() { paused = !paused; sync(); return paused; },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      backdrop.removeEventListener('load', start);
      document.removeEventListener('visibilitychange', sync);
      reduced.removeEventListener('change', sync);
    }
  };
}
