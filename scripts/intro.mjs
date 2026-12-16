// 上架素材生成：图标、16:9 宣传图、1:1 宣传图、实机截图 ×4、实机录屏，产物直接写进 docs/intro/。
//
//   node scripts/intro.mjs           五种一起出
//   node scripts/intro.mjs poster    只出图标与两张宣传图
//   node scripts/intro.mjs shots     只截 4 张（540×960 @2x → 1080×1920）
//   node scripts/intro.mjs video     只录（720×1280，H.264，约 17 秒）
//   node scripts/intro.mjs check     只核对规格，不动文件（CI 也跑这一条）
//
// 依赖系统 Chrome 与 ffmpeg：CHROME_PATH 可指定 Chrome 路径，默认 /usr/bin/google-chrome。
// 素材随界面变（方块配色、底栏一改，旧图旧片就作废），所以每次改完界面都要重跑一遍，再提审。
//
// 截图与录屏里的走子由脚本内的 expectimax 自动玩家驱动（读棋盘 → 算最优方向 → 派发方向键），
// 不改游戏代码、不注入局面：画面里每一步都是真走出来的，2048 那张也是一路合上去的。
//
// 商店名定稿后改 BRAND 一行重出宣传图：预检会核标题文字，只写「2048」会被判「缺量潮」。
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const ROOT = resolve(import.meta.dirname, '..')
const SRC = join(ROOT, 'src')
const OUT = join(ROOT, 'docs/intro')
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome'
const MIME = { '.html': 'text/html', '.png': 'image/png', '.svg': 'image/svg+xml' }

// 商店名分两行；命名归用户，定稿后改这里
const BRAND = ['量潮', '2048']

const only = (process.argv[2] || 'all').toLowerCase()

// file:// 下 localStorage 与截图时机都不稳，素材一律走本地 http
function serve() {
  const server = createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0])
    if (url === '/favicon.ico') { res.writeHead(204); res.end(); return }   // 浏览器自动要，别把它记成报错
    const path = join(SRC, url === '/' ? 'index.html' : url)
    if (!path.startsWith(SRC) || !existsSync(path)) { res.writeHead(404); res.end('404'); return }
    res.writeHead(200, { 'content-type': MIME[extname(path)] || 'application/octet-stream' })
    res.end(readFileSync(path))
  })
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)))
}

// ---- 自动玩家：读棋盘 → expectimax 算方向 → 派发方向键，全程在页面里跑 ----
const AI_SRC = `
window.__ai = (function(){
  var N=4;
  function readGrid(){
    var w=document.getElementById('board').clientWidth;
    var gap=Math.max(5,Math.round(w*0.022));
    var cell=(w-gap*5)/4;
    var g=[[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]];
    document.querySelectorAll('#tiles .tile').forEach(function(t){
      var left=parseFloat(t.style.left), top=parseFloat(t.style.top);
      var c=Math.round((left-gap)/(cell+gap)), r=Math.round((top-gap)/(cell+gap));
      if(r>=0&&r<N&&c>=0&&c<N) g[r][c]=parseInt(t.textContent,10)||0;
    });
    return g;
  }
  function slide(g,dir){
    var out=[[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]], moved=false, gain=0;
    for(var i=0;i<N;i++){
      var line=[];
      for(var j=0;j<N;j++){
        var r,c;
        if(dir==='left'){r=i;c=j} else if(dir==='right'){r=i;c=N-1-j}
        else if(dir==='up'){r=j;c=i} else {r=N-1-j;c=i}
        line.push(g[r][c]);
      }
      var seq=line.filter(function(v){return v}), res=[];
      for(var k=0;k<seq.length;k++){
        if(k+1<seq.length&&seq[k]===seq[k+1]){res.push(seq[k]*2);gain+=seq[k]*2;k++}
        else res.push(seq[k]);
      }
      while(res.length<N)res.push(0);
      for(var j2=0;j2<N;j2++){
        var r2,c2;
        if(dir==='left'){r2=i;c2=j2} else if(dir==='right'){r2=i;c2=N-1-j2}
        else if(dir==='up'){r2=j2;c2=i} else {r2=N-1-j2;c2=i}
        out[r2][c2]=res[j2];
        if(res[j2]!==g[r2][c2])moved=true;
      }
    }
    return {grid:out,moved:moved,gain:gain};
  }
  function heur(g){
    var empty=0, merges=0, mono=0, sum=0;
    for(var r=0;r<N;r++)for(var c=0;c<N;c++){
      var v=g[r][c];
      if(!v){empty++;continue}
      var rk=Math.log2(v);
      sum+=Math.pow(rk,3.5);
      if(c+1<N&&g[r][c+1]===v)merges++;
      if(r+1<N&&g[r+1][c]===v)merges++;
    }
    for(var r2=0;r2<N;r2++){
      var inc=0,dec=0;
      for(var c2=0;c2<N-1;c2++){
        var a=g[r2][c2]?Math.pow(Math.log2(g[r2][c2]),4):0, b=g[r2][c2+1]?Math.pow(Math.log2(g[r2][c2+1]),4):0;
        if(a>b)dec+=a-b; else inc+=b-a;
      }
      mono+=Math.min(inc,dec);
    }
    for(var c3=0;c3<N;c3++){
      var inc2=0,dec2=0;
      for(var r3=0;r3<N-1;r3++){
        var a2=g[r3][c3]?Math.pow(Math.log2(g[r3][c3]),4):0, b2=g[r3+1][c3]?Math.pow(Math.log2(g[r3+1][c3]),4):0;
        if(a2>b2)dec2+=a2-b2; else inc2+=b2-a2;
      }
      mono+=Math.min(inc2,dec2);
    }
    return 200000 + empty*270 + merges*700 - mono*47 - sum*11;
  }
  function expectimax(g,depth,player){
    if(depth===0) return heur(g);
    if(player){
      var best=-Infinity, any=false;
      ['up','down','left','right'].forEach(function(dir){
        var s=slide(g,dir);
        if(!s.moved)return;
        any=true;
        var v=expectimax(s.grid,depth-1,false);
        if(v>best)best=v;
      });
      return any?best:heur(g);
    }
    var empty=[];
    for(var r=0;r<N;r++)for(var c=0;c<N;c++)if(!g[r][c])empty.push([r,c]);
    if(!empty.length) return expectimax(g,depth-1,true);
    var total=0;
    empty.forEach(function(p){
      [[2,0.9],[4,0.1]].forEach(function(vp){
        var g2=g.map(function(row){return row.slice()});
        g2[p[0]][p[1]]=vp[0];
        total+=vp[1]*expectimax(g2,depth-1,true);
      });
    });
    return total/empty.length;
  }
  function bestMove(){
    var g=readGrid(), best=null, bestV=-Infinity, mx=0;
    g.forEach(function(row){row.forEach(function(v){if(v>mx)mx=v})});
    // 小牌阶段浅搜就够，大牌阶段才加深：一路深搜太慢，浅搜又容易在 1024 上翻车
    var depth = mx>=512 ? 4 : 2;
    ['up','down','left','right'].forEach(function(dir){
      var s=slide(g,dir);
      if(!s.moved)return;
      var v=expectimax(s.grid,depth,false);
      if(v>bestV){bestV=v;best=dir}
    });
    return best;
  }
  function gainOf(dir){ return slide(readGrid(),dir).gain }
  function maxTile(){ var g=readGrid(),m=0; g.forEach(function(row){row.forEach(function(v){if(v>m)m=v})}); return m }
  function over(){ return document.getElementById('over').classList.contains('on') }
  function press(dir){
    var key={up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'}[dir];
    window.dispatchEvent(new KeyboardEvent('keydown',{key:key,bubbles:true}));
  }
  return {bestMove:bestMove,gainOf:gainOf,maxTile:maxTile,over:over,press:press};
})();
`

// ---- 自动玩家：读棋盘 → expectimax 算方向 → 派发方向键，全程在页面里跑 ----
// 合并的旧块是 110ms 后才从 DOM 里摘掉的，所以有合成的一步要等一拍再读棋盘，否则读到的是脏盘。
async function autoPlay(page, maxMoves, stopAt) {
  for (let i = 0; i < maxMoves; i++) {
    const r = await page.evaluate(() => {
      const ai = window.__ai
      if (ai.over()) return { done: 'over', max: ai.maxTile() }
      const d = ai.bestMove()
      if (!d) return { done: 'stuck', max: ai.maxTile() }
      const gain = ai.gainOf(d)
      ai.press(d)
      return { gain, max: ai.maxTile() }
    })
    if (r.done) return { moves: i, max: r.max, done: r.done }
    if (r.gain > 0) await page.waitForTimeout(130)
    if (stopAt && r.max >= stopAt) return { moves: i + 1, max: r.max, done: 'reached' }
  }
  return { moves: maxMoves, max: await page.evaluate(() => window.__ai.maxTile()), done: 'cap' }
}

// ---- 图标与两张宣传图：用游戏里的方块配色拼，除游戏名外不放任何文字 ----
const BASE_CSS = `
  *{box-sizing:border-box}
  body{margin:0;height:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;
    background:radial-gradient(circle at 50% 0,#2a231b 0,#1b1712 100%);
    font-family:"Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif;color:#f6ecdd}
`

const TILE_BG = { 2: '#efe6d8', 4: '#eddfc4', 8: '#f2b179', 16: '#f2a35c', 32: '#f28d5a', 64: '#ef7448', 128: '#edcf72', 256: '#edcc5b', 512: '#edc92f', 1024: '#f2b01e', 2048: '#f7a41a' }
const TILE_INK = { 2: '#5c4a37', 4: '#5c4a37', 8: '#fff8ef', 16: '#fff8ef', 32: '#fff8ef', 64: '#fff8ef', 128: '#4a3a22', 256: '#4a3a22', 512: '#4a3a22', 1024: '#4a3a22', 2048: '#3a2a12' }

function tile(v, s) {
  const fs = Math.round(s * (v > 999 ? 0.3 : v > 99 ? 0.36 : 0.44))
  return `<div style="width:${s}px;height:${s}px;border-radius:${Math.round(s * .12)}px;
    background:${TILE_BG[v] || '#f7a41a'};color:${TILE_INK[v] || '#3a2a12'};
    display:flex;align-items:center;justify-content:center;font-weight:800;
    font-size:${fs}px;font-variant-numeric:tabular-nums;
    box-shadow:0 ${Math.round(s * .04)}px ${Math.round(s * .1)}px rgba(0,0,0,.35)">${v}</div>`
}

function boardHtml(cols, rows, tileS, gap, values) {
  const cells = values.map((v) => tile(v, tileS)).join('')
  return `<div style="display:grid;grid-template-columns:repeat(${cols},${tileS}px);gap:${gap}px;
    padding:${Math.round(gap * 1.2)}px;border-radius:${Math.round(tileS * .18)}px;
    background:#2a231b;border:1px solid #3a3128;
    box-shadow:0 ${Math.round(tileS * .1)}px ${Math.round(tileS * .3)}px rgba(0,0,0,.45)">${cells}</div>`
}

function posterHtml(kind, width, height) {
  if (kind === 'icon') {
    // 图标：满幅不透明、无文字、不留圆角，平台自己裁；底色用琥珀渐变，避开白/黑/透明
    const s = Math.round(width * .42)
    return `<style>${BASE_CSS}</style>
      <div style="width:${width}px;height:${height}px;display:flex;align-items:center;justify-content:center;
        background:radial-gradient(78% 78% at 50% 28%,#ffd08a 0%,#f2a33c 58%,#d97f16 100%)">
        <div style="position:relative;width:${Math.round(s * 1.9)}px;height:${Math.round(s * 1.5)}px">
          <div style="position:absolute;left:0;bottom:0;transform:rotate(-10deg)">${tile(2, Math.round(s * .62))}</div>
          <div style="position:absolute;right:0;bottom:${Math.round(s * .1)}px;transform:rotate(8deg)">${tile(4, Math.round(s * .62))}</div>
          <div style="position:absolute;left:50%;top:0;transform:translateX(-50%)">${tile(2048, s)}</div>
        </div>
      </div>`
  }

  // 16:9 与 1:1 宣传图：左边两行游戏名，右边是棋盘本身（方块配色照游戏里的来）
  const scale = height / 1080
  const pad = Math.round(80 * scale)
  const gap = Math.round(56 * scale)
  const nameSize = Math.round(Math.min(height * 0.16, (width * 0.3) / 4.2))
  const nameW = Math.round(nameSize * 4.3)
  const cols = kind === 'square' ? 3 : 4
  const rows = cols
  const areaW = width - pad * 2 - nameW - gap
  const gridGap = Math.round(16 * scale)
  const boardPad = Math.round(gridGap * 1.2)
  // 方块边长同时受宽与高约束：只按宽算，16:9 的棋盘会顶出画面
  const tileS = Math.floor(Math.min(
    (areaW - (cols - 1) * gridGap) / cols,
    (height - pad * 2 - (rows - 1) * gridGap - boardPad * 2) / rows
  ))
  const values = kind === 'square'
    ? [2, 8, 32, 128, 512, 2048, 4, 16, 64]
    : [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 2, 4, 8, 16, 32]

  // 标题排版：品牌行 + 金底描边大字 + 金线——机审会判「标题直接用默认字体、美术设计不足」，
  // 所以描边、投影、分层与金线一起上，不能只摆一行白字
  const o = Math.max(3, Math.round(nameSize * .05))
  const kicker = Math.round(nameSize * .32)
  const outline = [[o, o], [-o, o], [o, -o], [-o, -o], [0, o], [0, -o], [o, 0], [-o, 0]]
    .map(([x, y]) => `${x}px ${y}px 0 #4a3200`).join(',')
  const titleShadow = `${outline},0 ${Math.round(nameSize * .05)}px 0 rgba(0,0,0,.45),0 ${Math.round(nameSize * .16)}px ${Math.round(nameSize * .22)}px rgba(0,0,0,.55)`
  const hair = Math.max(3, Math.round(7 * scale))

  return `<style>${BASE_CSS}</style>
    <div style="width:${width}px;height:${height}px;display:flex;align-items:center;
      gap:${gap}px;padding:${pad}px">
      <div style="flex:0 0 ${nameW}px;position:relative;align-self:stretch;display:flex;flex-direction:column;justify-content:center">
        <div style="position:absolute;inset:${-Math.round(pad * .7)}px;
          background:radial-gradient(78% 88% at 42% 50%,rgba(10,7,4,.72) 0%,rgba(10,7,4,0) 74%)"></div>
        <div style="position:relative">
          <div style="display:flex;align-items:center;gap:${Math.round(16 * scale)}px;margin-bottom:${Math.round(14 * scale)}px">
            <span style="font-size:${kicker}px;font-weight:800;letter-spacing:${Math.round(12 * scale)}px;color:#f6ecdd">${BRAND[0]}</span>
            <span style="flex:1;height:${hair}px;border-radius:99px;
              background:linear-gradient(90deg,#f4c04f 0%,rgba(244,192,79,.55) 55%,rgba(244,192,79,0) 100%)"></span>
          </div>
          <div style="font-size:${nameSize}px;font-weight:900;line-height:1.12;
            letter-spacing:${Math.round(6 * scale)}px;color:#f7cf62;text-shadow:${titleShadow}">${BRAND[1]}</div>
          <div style="margin-top:${Math.round(20 * scale)}px;display:flex;gap:${Math.round(10 * scale)}px;align-items:center">
            <span style="width:${Math.round(nameSize * 1.15)}px;height:${Math.max(5, Math.round(10 * scale))}px;border-radius:99px;
              background:linear-gradient(90deg,#f4c04f,#e0a52c);box-shadow:0 ${Math.round(4 * scale)}px ${Math.round(12 * scale)}px rgba(0,0,0,.45)"></span>
            <span style="width:${Math.round(nameSize * .34)}px;height:${Math.max(5, Math.round(10 * scale))}px;border-radius:99px;
              background:rgba(246,236,221,.6)"></span>
          </div>
        </div>
      </div>
      <div style="flex:1;display:flex;justify-content:center;align-items:center">
        ${boardHtml(cols, rows, tileS, gridGap, values)}
      </div>
    </div>`
}

async function poster() {
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
  const jobs = [
    ['icon.png', 'icon', 1024, 1024],
    ['banner-4.png', 'banner', 1920, 1080],
    ['square-promo.png', 'square', 1440, 1440]
  ]
  for (const [name, kind, w, h] of jobs) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })
    await page.setContent(`<html><body style="margin:0">${posterHtml(kind, w, h)}</body></html>`, { waitUntil: 'load' })
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(OUT, name) })
    await page.close()
    console.log(`${name}  ${w}×${h}  ${(statSync(join(OUT, name)).size / 1024).toFixed(0)} KB`)
  }
  await browser.close()
}

// ---- 实机截图 ×4：① 开局两块 ② 中盘铺开 ③ 合成瞬间（+分数飘字）④ 合到 2048 的结算卡 ----
async function shots(url) {
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
  const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

  // ① 开局：两块 2/4，空盘
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForTimeout(600)
  await page.screenshot({ path: join(OUT, 'screenshot-1.png') })

  await page.evaluate(AI_SRC)

  // ② 中盘：自动玩家走 80 步，盘面铺开、大数字出现
  await autoPlay(page, 80)
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(OUT, 'screenshot-2.png') })

  // ③ 合成瞬间：找一步有合成的，走完立刻截（+分数飘字还在）
  for (let i = 0; i < 60; i++) {
    const gain = await page.evaluate(() => {
      const ai = window.__ai
      const d = ai.bestMove()
      if (!d) return 0
      const g = ai.gainOf(d)
      ai.press(d)
      return g
    })
    if (gain > 0) break
    await page.waitForTimeout(130)
  }
  await page.waitForTimeout(160)
  await page.screenshot({ path: join(OUT, 'screenshot-3.png') })

  // ④ 合到 2048 的结算卡：自动玩家一路合上去，最多重开五次
  let reached = null
  for (let attempt = 0; attempt < 5; attempt++) {
    if (attempt > 0) {
      await page.goto(url, { waitUntil: 'load' })
      await page.waitForTimeout(400)
      await page.evaluate(AI_SRC)
    }
    reached = await autoPlay(page, 3000, 2048)
    if (reached.max >= 2048) break
  }
  if (reached.max < 2048) throw new Error(`自动玩家没走到 2048（最大 ${reached.max}），重跑一次`)
  await page.waitForSelector('#over.on')
  await page.waitForTimeout(700)
  await page.screenshot({ path: join(OUT, 'screenshot-4.png') })

  await browser.close()
  if (errors.length) throw new Error('页面报错：' + errors.join(' | '))
  for (let i = 1; i <= 4; i++) {
    const f = join(OUT, `screenshot-${i}.png`)
    console.log(`screenshot-${i}.png  ${(statSync(f).size / 1024).toFixed(0)} KB`)
  }
}

// ---- 实机录屏：开局 → 走十步（含合成）→ 撤销 → 新局 → 再走三步，约 17 秒 ----
async function video(url) {
  const raw = join(OUT, '.raw')
  rmSync(raw, { recursive: true, force: true })
  mkdirSync(raw, { recursive: true })
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
  // 录制尺寸必须与视口一致，否则成交出去的画面只占一角（等比放大反而更糊）
  const page = await browser.newPage({
    viewport: { width: 720, height: 1280 },
    recordVideo: { dir: raw, size: { width: 720, height: 1280 } }
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

  await page.goto(url, { waitUntil: 'load' })
  await page.waitForTimeout(1800)                        // 开局两块先露脸
  await page.evaluate(AI_SRC)

  for (let i = 0; i < 10; i++) {                         // 走十步，每步留一拍看清合成
    await page.evaluate(() => {
      const ai = window.__ai
      const d = ai.bestMove()
      if (d) ai.press(d)
    })
    await page.waitForTimeout(900)
  }

  await page.click('#undo')                              // 撤销一步，展示走错能回退
  await page.waitForTimeout(1200)
  await page.click('#newGame')                           // 新局
  await page.waitForTimeout(1200)
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => { const ai = window.__ai; const d = ai.bestMove(); if (d) ai.press(d) })
    await page.waitForTimeout(900)
  }
  await page.waitForTimeout(800)

  await page.close()
  await browser.close()
  if (errors.length) throw new Error('页面报错：' + errors.join(' | '))

  const webm = join(raw, readdirSync(raw).find((f) => f.endsWith('.webm')))
  const mp4 = join(OUT, 'gameplay-demo.mp4')
  const ff = spawnSync('ffmpeg', [
    '-y', '-i', webm,
    '-vf', 'scale=720:1280',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', '-r', '30',
    '-movflags', '+faststart', '-an',     // 无配音：平台要求不得有人声与字幕
    mp4
  ], { stdio: 'inherit' })
  rmSync(raw, { recursive: true, force: true })
  if (ff.status !== 0) throw new Error('ffmpeg 转码失败')

  const info = mp4Info(mp4)
  console.log(`gameplay-demo.mp4  ${info.width}×${info.height}  ${info.codec}  ${info.duration.toFixed(1)}s`)
}

// MP4 的尺寸、时长、编码直接从容器盒子里读：CI 镜像不保证装 ffprobe
function mp4Info(file) {
  const b = readFileSync(file)
  const i = b.indexOf('mvhd')
  const t = b.indexOf('tkhd')
  if (i < 0 || t < 0) throw new Error(`${file} 不是 MP4（找不到 mvhd/tkhd）`)
  const timescale = b.readUInt32BE(b[i + 4] === 1 ? i + 24 : i + 16)
  const duration = b[i + 4] === 1 ? Number(b.readBigUInt64BE(i + 28)) : b.readUInt32BE(i + 20)
  const wOff = t + 4 + (b[t + 4] === 1 ? 88 : 76)
  const codec = b.includes(Buffer.from('avc1')) ? 'h264' : b.includes(Buffer.from('hvc1')) ? 'hevc' : 'unknown'
  return { width: b.readUInt32BE(wOff) / 65536, height: b.readUInt32BE(wOff + 4) / 65536, duration: duration / timescale, codec }
}

// PNG 宽高直接读 IHDR，免得为了核对尺寸拉一个图像库
function pngSize(file) {
  const b = readFileSync(file)
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
}

// 平台红线：图标 1024²、横版宣传图 1920×1080、1:1 宣传图 1440²；
// 截图竖版 1080×1920 且单张 ≤2MB，四张不重复；录屏竖版 720×1280、H.264、15 秒起、≤500MB。
function check() {
  const rules = [
    ['icon.png', 1024, 1024, 4],
    ['banner-4.png', 1920, 1080, 4],
    ['square-promo.png', 1440, 1440, 4],
    ['screenshot-1.png', 1080, 1920, 2],
    ['screenshot-2.png', 1080, 1920, 2],
    ['screenshot-3.png', 1080, 1920, 2],
    ['screenshot-4.png', 1080, 1920, 2]
  ]
  let bad = 0
  const seen = new Map()
  for (const [name, w, h, maxMB] of rules) {
    const file = join(OUT, name)
    if (!existsSync(file)) { console.error(`缺 ${name}`); bad++; continue }
    const { width, height } = pngSize(file)
    const mb = statSync(file).size / 1024 / 1024
    const dup = seen.get(md5(file))
    if (name.startsWith('screenshot')) seen.set(md5(file), name)
    const ok = width === w && height === h && mb <= maxMB && !dup
    console.log(`${ok ? '✓' : '✗'} ${name}  ${width}×${height}  ${mb.toFixed(1)} MB${dup ? `（与 ${dup} 重复）` : ''}`)
    if (!ok) bad++
  }
  const mp4 = join(OUT, 'gameplay-demo.mp4')
  if (!existsSync(mp4)) { console.error('缺 gameplay-demo.mp4'); bad++ } else {
    const { width: w, height: h, duration: dur, codec } = mp4Info(mp4)
    const mb = statSync(mp4).size / 1024 / 1024
    const ok = w === 720 && h === 1280 && codec === 'h264' && dur >= 15 && dur <= 1800 && mb <= 500
    console.log(`${ok ? '✓' : '✗'} gameplay-demo.mp4  ${w}×${h}  ${codec}  ${dur.toFixed(1)}s  ${mb.toFixed(1)} MB`)
    if (!ok) bad++
  }
  if (bad) { console.error(`${bad} 项不合规`); process.exit(1) }
  console.log('素材齐、规格对')
}

function md5(file) {
  return createHash('md5').update(readFileSync(file)).digest('hex')
}

if (only === 'check') { check(); process.exit(0) }

mkdirSync(OUT, { recursive: true })
const server = await serve()
const url = `http://127.0.0.1:${server.address().port}/`
try {
  if (only === 'all' || only === 'poster') await poster()
  if (only === 'all' || only === 'shots') await shots(url)
  if (only === 'all' || only === 'video') await video(url)
} finally {
  server.close()
}
