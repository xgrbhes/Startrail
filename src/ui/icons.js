const paths = {
  chart:'M3 4v17h18M8 16v-5m5 5V5m5 11V8',
  // UI
  layers:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
  grip:'M9 6h.1M9 12h.1M9 18h.1M15 6h.1M15 12h.1M15 18h.1',
  add:'M12 5v14M5 12h14', minus:'M5 12h14', close:'M6 6l12 12M18 6 6 18',
  minimize:'M4 12h16', maximize:'M5 5h14v14H5z', check:'m4.5 12.5 4.5 4.6L19.6 6.7',
  circleCheck:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
  shield:'m12 2 8 3v6c0 5-3 8-8 11-5-3-8-6-8-11V5z M8 11.5l2.8 2.8L16 9',
  lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2zM7 10V7a5 5 0 0 1 10 0v3M12 14v3',
  unlock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2zM7 10V7a5 5 0 0 1 9.9-1M12 14v3',
  edit:'m4 15 12-12q1-1 2 0l3 3q1 1 0 2L9 20l-6 1zM14 5l5 5M4 15l5 5',
  dots:'M5 12h.01M12 12h.01M19 12h.01',
  link:'M10 14a4.5 4.5 0 0 0 6.3 0l4-4a4.5 4.5 0 0 0-6.4-6.4l-2 2M14 10a4.5 4.5 0 0 0-6.3 0l-4 4a4.5 4.5 0 0 0 6.4 6.4l2-2',
  connect:'M3 15h6v6H3zM15 3h6v6h-6zM9 18h6q3 0 3-3V9M6 11V9q0-3 3-3h2',
  redraw:'M9 3h6v5H9zM2 16h6v5H2zM16 16h6v5h-6zM12 8v4m-7 4v-4h14v4',
  fit:'M8 4H4v4M16 4h4v4M8 20H4v-4M16 20h4v-4M9 9h6v6H9z',
  focus:'M12 2v4M2 12h4M12 18v4M18 12h4M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 12h.01',
  zoom:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0zM16 16l5 5',
  list:'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1',
  next:'m9 5 7 7-7 7', down:'m5 9 7 7 7-7', arrow:'M3 12h18m-7-7 7 7-7 7',
  undo:'M9 5l-6 5 6 5M3 10h11a6 6 0 0 1 0 12h-3',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7M14 10v7',
  copy:'M8 8h13v13H8zM4 16H3V3h13v1',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
  archive:'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
  backup:'M21 6c0 5-18 5-18 0s18-5 18 0zM3 6v12c0 5 18 5 18 0V6M3 12c0 5 18 5 18 0',
  sound:'M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14',
  mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6M22 9l-6 6',
  folder:'M3 6q0-2 2-2h5l2 3h8q1 0 1 2v9q0 2-2 2H5q-2 0-2-2zM3 10h18',
  export:'M4 15v5h16v-5M12 15V3M7 8l5-5 5 5', import:'M4 15v5h16v-5M12 3v12M7 10l5 5 5-5',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9.5 9a2.6 2.6 0 0 1 5 1c0 2-2.5 2-2.5 4M12 17h.01',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v6M12 7h.01',
  cosmos:'M12 2l7 5v10l-7 5-7-5V7zM5 7l14 10M5 17 19 7M12 2v20M5 7h14M5 17h14',
  pixels:'M12 2 2.8 7v10l9.2 5 9.2-5V7L12 2zm0 10L2.8 7M12 12l9.2-5M12 12v10M7.4 4.5l9.2 5V14l-2 1',
  // Chapter and reward emblems
  book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14M5 8q2-.5 4 .3M5 11q2-.5 4 .3M15 8.3q2-.8 4-.3M15 11.3q2-.8 4-.3',
  cards:'M5 4 2 5l3 14 4-1M7 3h13q1 0 1 1v16q0 1-1 1H9q-1 0-1-1V4q0-1 1-1M11 16l3.5-9 3.5 9m-5.8-3h4.6',
  feather:'M3 21 16 8M6 18v-5l9-9a4.25 4.25 0 0 1 6 6l-4 4h-4l2 2-2 2H6M10 14V9',
  globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M5 6.6q7 3 14 0M5 17.4q7-3 14 0M12 3q-8 9 0 18 8-9 0-18',
  headphones:'M3 14v-3a9 9 0 1 1 18 0v4M7 12H5q-2 0-2 2v4q0 2 2 2h2zM17 12h2q2 0 2 2v4q0 2-2 2h-2z',
  quill:'m5 21 2-9 10-9 4 4-9 10zM7 12l5 5M15 5l4 4M4 21h16M5 21l4-5',
  crown:'M3 6l5 5 4-8 4 8 5-5-2 12H5zM6 21h12M5 15h14M12 11v1',
  target:'M20.7 10a9 9 0 1 1-6.8-6.8M17 12a5 5 0 1 1-5-5M12 12l9-9m-4 1v3h3',
  flask:'M8 3h8M10 3v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M7 15q2-2 5 0t5 0M12 18h.1',
  math:'M3 7h7M6.5 3.5v7M14 7h7M4 15l5 5M9 15l-5 5M14 16h7M14 19h7',
  atom:'M12 5c-5 0-9 3-9 7s4 7 9 7 9-3 9-7-4-7-9-7M8 6c-2 5 3 17 7 15s2-13 0-15S9 2 8 6M12 12h.2',
  music:'M9 17V5l12-2v12M9 9l12-2M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M21 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0',
  leaf:'M4 16C0 3 16 7 21 2c0 8 0 21-15 16M3 21l12-11M9 15v-4M12 12h4',
  flag:'M5 22V4q4-3 8 0t8 0v11q-4 3-8 0t-8 0',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  moon:'M20.5 14A9 9 0 0 1 10 3a9 9 0 1 0 10.5 11M17 3v6M14 6h6',
  gem:'m2 9 5-6h10l5 6-10 12zM2 9h20M12 21 8 9l4-6 4 6-4 12',
  star:'m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2L5.8 21 7 14.2 2 9.3l6.9-1z',
  ice:'M6 12q-4 0-2-4l2-1a6 6 0 0 1 12 0l2 1q2 4-2 4H6zm0 0 6 10 6-10M10 13l4 4M14 13l-4 4',
  ticket:'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zM15 5v3M15 11v2M15 16v3M7 12h4M9 10v4',
  coffee:'M4 8h13v7q0 5-5 5H9q-5 0-5-5zM17 9q7 0 4 5l-4 2M7 2v2M11 2v2M15 2v2',
  pizza:'M3 7q9-9 18 0L12 22zM5 10q7-7 14 0M10 11h.01M14 12h.01M12 16h.01',
  gift:'M3 8h18v5H3zM5 13v8h14v-8M12 8v13M12 8q-8 0-6-4t6 4q4-8 6-4t-6 4',
  medal:'M5 3h14l-4 8M9 11 5 3M10 3l3 6m1-6-2 4M18 15a6 6 0 1 1-12 0 6 6 0 1 1 12 0M12 13v4M10 15h4',
  heart:'M12 21 3 12C-1 5 7 0 12 6c5-6 13-1 9 6z',
  game:'M7 6h10c4 0 5 7 5 11q0 5-6-1H8q-6 6-6 1C2 13 3 6 7 6zM5 11h5M7.5 8.5v5M15 12h.5M18 10h.5',
  mountain:'M2 20 11 4l5 8 2-3 5 11zM7 12l2 2 2-2 3 2 1-2',
  bolt:'M14 2 4 14h7l-1 8 10-12h-7z'
};
export const iconNames = {
  book:'书本',cards:'单词卡',feather:'羽毛',globe:'地球',headphones:'耳机',quill:'铅笔',crown:'王冠',target:'靶心',
  flask:'烧瓶',math:'算术',atom:'原子',music:'音乐',leaf:'叶子',flag:'旗帜',sun:'太阳',moon:'月亮',
  gem:'宝石',star:'星星',ice:'冰淇淋',ticket:'电影票',coffee:'咖啡',pizza:'披萨',gift:'礼物',medal:'奖章',
  heart:'爱心',game:'游戏',mountain:'山峰',bolt:'闪电'
};
export function icon(id,size=18,stroke=1.75) {
  return `<svg aria-hidden="true" class="icon i-${id}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${id==='dots'||id==='grip'?3.6:stroke}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id]||paths.star}"/></svg>`;
}
export function logo() {
  return `<svg aria-hidden="true" width="30" height="30" viewBox="0 0 32 32" fill="none">
    <g stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M16 5v22M16 13l-8-3M16 13l8-3M8 10v9l8 6 8-6v-9"/>
      <g fill="currentColor" stroke="none">${[[16,5,3],[8,10,2.6],[24,10,2.6],[8,19,2.6],[24,19,2.6],[16,26,3]].map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
    </g></svg>`;
}
// Tiny, original 16-cell sprites. Used only when the pixel skin is enabled.
const sprites = {
  book:['................','................','..oooo....oooo..','.owwwwoooowwwwo.','orwpppwowppppwro','orwwwwpwpwwwwwro','orwggwpwpwggwwro','orwwwwpwpwwwwwro','orwggwpwpwgggwro','orwwwwpwpwwwwwro','orwppppwpppppwro','orrooooppoooorro','.orrrroooorrrro.','..oooo.rr.oooo..','......oooo......','................'],
  cards:['...oooooooooo...','..obbbbbbbbbbo..','..obooooooooooo.','.obowwwwwwwwwpo.','.obowpppppppppo.','.obowwwdddwwwpo.','.obowwdwwwdwwpo.','.obowwdwwwdwwpo.','.obowwdddddwwpo.','.obowwdwwwdwwpo.','.obowwdwwwdwwpo.','.obowwwwwwwwwpo.','..oowpppppppppo.','...oooooooooooo.','................','................'],
  feather:['............ooo.','..........oowwo.','........oowwwpo.','.......owwwwppo.','......owwwwpbo..','.....owwwpbboo..','....owwwpbbo....','...owwwpbooo....','...owwpbbo......','..owwpboo.......','..owpboo........','..opbo..........','.ogoo...........','.ogo............','.o..............','................'],
  globe:['.....oooooo.....','...oobbbbwboo...','..obbbmmmibbbo..','.obggbbmmbbbbio.','.oggmgbbmmbbbbo.','obmggmbbbbmmbbbo','obbmmbbbgggmbbio','odbbbbbggggggbbo','odbgggbbgggmmibo','odbmggbbmggmbbdo','odbmmmbbbgmbbido','.odmmbbbbmmbbdo.','.oddbbbbbbbbddo.','..ooddbbbbddoo..','....oooddooo....','.......oo.......'],
  headphones:['.....oooooo.....','...oobbbbbboo...','..obbiippibbbo..','.obboooooooobbo.','.obo........obo.','obo..........obo','obo..........obo','obooo......ooobo','obpppo....opppbo','odpipo....opipdo','odpppo....opppdo','odppgo....ogppdo','.odggo....oggdo.','..ooo......ooo..','................','................'],
  quill:['...........oo...','..........orro..','.........orrrro.','........oporrro.','.......ogpporo..','......ogygppo...','.....ogygyoo....','....ogygyoo.....','...ogygyoo......','..ogygyoo.......','.opggyoo........','.owpgoo.........','.oppo...........','.doo............','.o..............','................'],
  crown:['.......oo.......','......oyyo......','.oo...oyyo...oo.','oyyo.oywwyo.oyyo','oyyo.oyggyo.oyyo','.oyyoyyggyyoyyo.','.oyyyyggggyyyyo.','.oyyggrrrrggyyo.','..oygggrrgggyo..','..oyyyyyyyyyyo..','..oggggggggggo..','..oywyyyyywgyo..','..oggggggggggo..','...oooooooooo...','................','................'],
  ice:['.......ooo......','......orro......','....ooppwpoo....','...opwwwwpppo...','..opwwppppprro..','..owppppprrrro..','.opwppprrrrpwpo.','.opprrrppwwppro.','..ooyyyrryygoo..','...ogyggygygo...','....ogyygygo....','....oyggygoo....','.....oygogo.....','......oygo......','......ogo.......','.......o........'],
  medal:['.oooooo..oooooo.','.orrrro..orrrro.','..orrrooorrrro..','..orrrooorrrro..','...orrooorroo...','....ooooooo.....','...oyyyyyyyo....','..oyyywwgyyyo...','.oyyggoogggyyo..','.oyggowwogggyo..','.oyowwwwwwooyo..','.ogygoowooggyo..','..oyowggwogyo...','...ogygggyyo....','....ooooooo.....','................']
};
const palette = {o:'#141728',w:'#fffae2',p:'#f9b6bc',r:'#df645c',d:'#354b78',b:'#548ee5',i:'#91e5ff',g:'#cb853a',y:'#ffd66a',m:'#4cbd84'};
const glyphCache = new Map();
export function sprite(id,size=36) {
  if (!glyphCache.has(id)) {
    let body='';
    if (sprites[id]) {
      const p = {...palette};
      if (id==='globe') p.g='#97dc5d';
      if (['book','feather','headphones','quill','cards'].includes(id)) p.p='#b4ccdc';
      sprites[id].forEach((row,y) => [...row].forEach((v,x) => {
        if (p[v]) body += `<rect x="${x}" y="${y}" width="1" height="1" fill="${p[v]}"/>`;
      }));
    } else {
      const c=document.createElement('canvas');
      c.width=c.height=16;
      const ctx=c.getContext('2d');
      ctx.scale(2/3,2/3);ctx.lineWidth=2.55;ctx.lineJoin=ctx.lineCap='round';
      ctx.stroke(new Path2D(paths[id]||paths.star));
      const pix=ctx.getImageData(0,0,16,16).data;
      for(let i=0;i<256;i++) if (pix[i*4+3]>95) {
        const x=i%16, y=i>>4;
        const col=palette[y>10?'g':y>5?'y':'w'];
        body+=`<rect x="${x}" y="${y}" width="1" height="1" fill="${col}"/>`;
      }
    }
    glyphCache.set(id,body);
  }
  return `<svg aria-hidden="true" class="sprite" width="${size}" height="${size}" viewBox="0 0 16 16" shape-rendering="crispEdges">${glyphCache.get(id)}</svg>`;
}
let serial=0;
export function rewardArt(id,pixel=false,size=58) {
  if (pixel) return sprite(id,Math.round(size/16)*16);
  const k='art'+(++serial);
  const defs = [['gold','#ffedab','#bc6a27'],['cream','#fff7c3','#f9af55'],['pink','#ffdfe3','#ec7287'],
    ['rose','#fe98b2','#aa3d67'],['blue','#a3efff','#4961bc'],['night','#3a6795','#172343']]
    .map(([key,a,b])=>`<linearGradient id="${k+key}" x1="0" x2=".5" y1="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join('');
  let body;
  if (id==='ice') body=`
    <g transform="rotate(12,40,40)" stroke-linejoin="round">
    <path d="M24 37L39 74Q41 77 43 73L57 37Z" fill="url(#${k}cream)" stroke="#ab5c2b" stroke-width="2"/>
    <path d="M28 44L46 63M35 43L49 56M46 44L35 56M52 46L36 62M45 62L39 69" fill="none" stroke="#b6652a" stroke-width="2.3" opacity=".75"/>
    <path d="M24 39h33L54 47Q37 52 26 46Z" fill="url(#${k}gold)"/>
    <path d="M21 31Q20 14 39 12Q58 12 59 31C69 39 58 47 52 42Q47 38 45 46T37 48Q36 39 32 43Q26 48 22 43Q15 40 21 31" fill="url(#${k}pink)" stroke="#963d62" stroke-width="1.8"/>
    <path d="M22 31Q31 9 51 19Q38 3 24 17Q19 21 22 31" fill="#fff0db"/>
    <path d="M21 35q6 4 12 1t11 1q8 2 15-5M46 22l2 4M35 26l-4 2M48 32l4-1" fill="none" stroke="#dd5975" stroke-width="2.7" stroke-linecap="round"/>
    <path d="M39 28l3 1m-16 3 3-1m26-5-1-3" stroke="#fff9df" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M38 14Q34 5 44 3" fill="none" stroke-width="2.3" stroke="#a6cf78"/>
    <circle cx="39" cy="13" r="6.8" fill="url(#${k}rose)" stroke="#913554"/><circle cx="36" cy="10" r="2.1" fill="#ffefe8"/></g>`;
  else if (id==='medal'||id==='star') body=`
    <path d="M24 40 14 71 30 66 36 76 45 47M56 40 66 71 50 66 44 76 35 47" fill="url(#${k}blue)" stroke="#203a7a" stroke-width="2"/>
    <path d="M28 48 22 65M52 48 58 65" stroke="#bde5ff" stroke-width="2"/>
    <path d="M40 3 50 9 62 11 65 23 71 34 65 44 62 56 50 58 40 65 30 58 18 56 15 44 9 34 15 23 18 11 30 9Z" fill="url(#${k}gold)" stroke="#ffe296" stroke-width="1.6"/>
    <circle cx="40" cy="34" r="23" fill="url(#${k}night)" stroke="#fff1ac" stroke-width="2.2"/>
    <path d="m40 14 6 13 14 3-10 10 2 13-12-7-12 7 2-13-10-10 14-3z" fill="url(#${k}cream)" stroke="#f4ba57" stroke-width="1"/>
    <path d="M40 14 40 35 34 27M40 35 50 40 60 30M40 35 28 53 30 40" fill="#fff5c7"/>`;
  else body=`<path d="M40 3 70 19 70 57 40 75 10 57 10 19z" fill="url(#${k}night)" stroke="url(#${k}gold)" stroke-width="3"/>
    <g transform="translate(18 16) scale(1.83)" stroke="url(#${k}cream)" fill="none" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[id]||paths.star}"/></g>`;
  return `<svg class="reward-art" aria-hidden="true" viewBox="0 0 80 80" width="${size}" height="${size}"><defs>${defs}</defs>${body}<path fill="#fff4bd" d="M10 13l1.8 5.2L17 20l-5.2 1.8L10 27 8 22l-5-2 5-1.8zM69 43l1.7 4.3L75 49l-4.3 1.6L69 55l-1.6-4.4L63 49l4.4-1.7z"/></svg>`;
}
