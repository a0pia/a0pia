#!/usr/bin/env node
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOGIN = process.env.GITHUB_REPOSITORY_OWNER || 'a0pia';
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
async function gql(query) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
  return json.data;
}

async function fetchStats() {
  if (!TOKEN) throw new Error('GITHUB_TOKEN is required');

  const repos = [];
  let after = null;
  let user;
  do {
    const data = await gql(`{ user(login: "${LOGIN}") {
      createdAt
      repositories(ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, first: 100${after ? `, after: "${after}"` : ''}) {
        totalCount
        pageInfo { hasNextPage endCursor }
        nodes { stargazerCount primaryLanguage { name } }
      }
    } }`);
    user = data.user;
    repos.push(...user.repositories.nodes);
    after = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
  } while (after);

  // contributionsCollection spans at most one year, so ask for each year separately.
  const since = new Date(user.createdAt).getUTCFullYear();
  const now = new Date().getUTCFullYear();
  const years = [];
  for (let y = since; y <= now; y++) {
    years.push(`y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z"${y < now ? `, to: "${y}-12-31T23:59:59Z"` : ''}) {
      totalCommitContributions }`);
  }
  const contrib = (await gql(`{ user(login: "${LOGIN}") { ${years.join('\n')} } }`)).user;
  const commits = Object.values(contrib).reduce(
    (sum, c) => sum + c.totalCommitContributions,
    0,
  );

  return {
    since,
    commits,
    repos: user.repositories.totalCount,
    stars: repos.reduce((sum, r) => sum + r.stargazerCount, 0),
    languages: new Set(repos.map((r) => r.primaryLanguage?.name).filter(Boolean)).size,
  };
}

const art = await readFile(join(ROOT, 'assets','desert.png'),'base64');
function card(stats) {
  let seed = 344;
  const rnd = () => (seed=seed*16807%2147483647)/2147483647;

  const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
  const q=n=>Math.round(n*10)/10;
  const dust=repeat(9,i=>{
    const size=1+i%3;
    return `<g class="wind" style="animation-duration:${18-size*4}s;animation-delay:-${q(i*2.63)}s">${repeat(108,()=>{
      const x=q(rnd()*2670-50),y=q(580-rnd()**1.6*500);
      return `<ellipse cx="${x}" cy="${y}" rx="${q(size*(.5+rnd()**4*2.3))}" ry="${q(.5+size*rnd()*.52)}" opacity="${q(.2+.75*rnd())}"/>`;
    })}</g>`;
  });

  // Two rippling rows converge together. Vary root, curvature and phase along the jaw.
  const row=(count,outer)=>repeat(count,i=>{
    const a=i*Math.PI*2/count;
    const root=q(166+Math.sin(a*4)*6+Math.sin(7*a)*3+rnd()*6);
    const len=outer?q(42+33*rnd()):q(80+rnd()*43+6*Math.sin(a*7));
    const bend=q((rnd()-.5)*14);
    const width=q(outer?1.2+rnd()*2:2.1+rnd()*1.7);
    const delay=(1+.34*Math.cos(3*a)+.17*Math.sin(5*a)+rnd()*.09).toFixed(2);
    return `<g transform="rotate(${q(a*180/Math.PI)}) translate(${root} 0)"><path class="${outer?'barb':'tooth'}" style="animation-delay:-${delay}s" fill="${rnd()<.25?'#5778a3':'#94b8e4'}" d="M0 -${width} Q-28 -1 -${len} ${bend} Q-42 2 0 ${width}Z"/></g>`;
  });
  const teeth=row(232,false), barbs=row(170,true);
  // Short engraved folds flex in the black space around the teeth.
  const folds=repeat(23,i=>{
    const radius=q(239+rnd()*7);
    return `<g transform="rotate(${q(i*360/23)})"><path class="fold" style="animation-delay:-${q(.6+.31*Math.sin(i*.8))}s" d="M${radius} -30Q${radius+9} -3 ${radius-3} 26Q${radius+4} 4 ${radius} -30Z"/></g>`;
  });

  // Adjacent segments follow the head along the same winding track.
  const body=repeat(63,k=>{
    const i=62-k, x=-i*10;
    const radius=q(8+24*(1-(i/63)**2.6)+2*Math.sin(i*.31));
    return `<g transform="translate(${x} 0)"><g class="segment" style="animation-delay:${(-4.5+i/15).toFixed(3)}s"><g transform="scale(1 ${radius/32})">
    <path fill="#0b111c" stroke="#96b8e4" stroke-width="2.8" d="M9 -29Q-24 -40 -21 1T9 30Q-2 0 9 -29Z"/>
    <path fill="#96b8e4" d="M6 -28Q-15 -35 -18 -10Q-10 -23 5 -19L-11 -16 6 -13ZM-17 9Q-12 31 6 29L4 24 -6 19 4 20Z"/>
    <path stroke="#52729a" fill="none" d="M-11 -15Q-20 1 -10 16M-6 -8L-9 6"/>
    </g>${i===0?`<path fill="#101b2b" stroke="#b0c7e9" stroke-width="3" d="M-8 -28Q19 -42 37 -34C61 -19 61 21 37 34Q15 38 -8 28Q-23 2 -8 -28Z"/>
    <path fill="#96b8e4" d="M-7 -25Q6 -35 31 -32L21 -21 0 -18 15 -23ZM-7 24Q9 34 31 32L20 25 6 20 14 26Z"/>
    <ellipse cx="34" rx="19" ry="34" stroke="#b8d2fa" stroke-width="4" fill="#070b12"/>
    <g transform="translate(34 0) scale(.53 1)" fill="#c7dcfb">${repeat(38,j=>`<path transform="rotate(${q(j*360/38)})" d="M-2 -31L0 -${q(9+10*rnd())} 3 -31Z"/>`)}</g>`:''}</g></g>`;
  });
  const wake=repeat(85,i=>`<circle cx="-${q(rnd()*755)}" cy="${q(11+40*rnd())}" r="${q(.6+2*rnd())}" opacity="${q(.2+.55*rnd())}"/>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 2022 1190" width="2022" height="1190">
<title>a0pia · ${stats.commits} commits · ${stats.repos} repos · ${stats.stars} stars · ${stats.languages} primary languages</title>
<style>
.crawler{transform:translateX(-120px)}
.flash{opacity:0}
@media(prefers-reduced-motion:no-preference){
.wind{animation:drift 10s linear infinite}
@keyframes drift{0%{opacity:0}25%,75%{opacity:.85}100%{transform:translate(-600px,-55px);opacity:0}}

.tooth{animation:bite 5s ease-in-out infinite}
@keyframes bite{
  0%,100%{transform:rotate(-9deg) scaleX(.44)}
  24%{transform:rotate(-3deg) scaleX(.73)}
  43%{transform:rotate(6deg) scaleX(1.19)}
  53%{transform:rotate(8deg) scaleX(1.05)}
  61%{transform:rotate(5deg) scaleX(1.15)}
  84%{transform:rotate(-6deg) scaleX(.49)}
}
.barb{transform:rotate(180deg);animation:flare 5s ease-in-out infinite}
@keyframes flare{
  0%,100%{transform:rotate(174deg) scaleX(1.1)}
  46%{transform:rotate(190deg) scaleX(.32)}
  80%{transform:rotate(179deg) scaleX(.95)}
}
.fold{animation:flex 5s ease-in-out infinite}
@keyframes flex{0%,100%{transform:translateX(0);opacity:.2}42%{transform:translateX(-19px);opacity:.9}75%{transform:translateX(-4px);opacity:.5}}
.jaw{animation:clench 5s ease-in-out infinite}
@keyframes clench{0%,100%{transform:rotate(-3deg) scale(1.03,1.02)}25%{transform:rotate(5deg) scale(.96,.93)}42%{transform:rotate(3deg) scale(.92,.95)}75%{transform:rotate(-4deg) scale(1,1.03)}}

.flash{opacity:1;animation:shine 7s ease-in-out infinite}
@keyframes shine{0%,14%{transform:translateX(-200px)}56%,100%{transform:translateX(1980px)}}
.crawler{animation:cross 20s linear -7.5s infinite}
@keyframes cross{0%{transform:translateX(-120px)}100%{transform:translateX(2880px)}}
.segment{animation:undulate 3s ease-in-out infinite}
@keyframes undulate{0%,100%{transform:translateY(-19px)}50%{transform:translateY(19px)}}
.trail{animation:flicker .7s ease-in-out infinite alternate}
@keyframes flicker{to{transform:translate(-26px,-8px);opacity:.45}}
.eyes{animation:light 4.8s ease-in-out infinite alternate}
@keyframes light{from{opacity:.22}to{opacity:1}}
}
</style>
<defs>
<filter id="moonlight" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">
  <feColorMatrix type="matrix" values="0.22 0.52 0.05 0 0.02745  0.28 0.67 0.06 0 0.04314  0.34 0.84 0.09 0 0.07059  0 0 0 1 0"/>
</filter>
<radialGradient id="cyan"><stop stop-color="#e7f4ff"/><stop offset=".2" stop-color="#519dff"/><stop offset="1" stop-color="#2874ee" stop-opacity="0"/></radialGradient></defs>
<rect width="2022" height="1190" fill="#070b12"/>
<g transform="translate(0 50)">
<image filter="url(#moonlight)" xlink:href="data:image/png;base64,${art}" width="2022" height="778"/>
<defs>
<clipPath id="sky">
<path d="M0 0H895C752 41 665 170 683 355L690 496Q678 531 545 555L0 585Z M1120 0H2022V585L1490 554Q1349 543 1320 491L1332 329C1332 143 1240 45 1120 0Z"/>
</clipPath>
</defs>
<g clip-path="url(#sky)" fill="#a0c1eb">${dust}</g>
<g transform="translate(1004 316) scale(1.06 .96)">
<circle r="148" fill="#070b12"/>
<g fill="#7297c5">${folds}</g>
<g class="jaw"><circle r="152" fill="#070b12"/>${barbs}${teeth}</g>
</g>
<g class="eyes" fill="url(#cyan)"><ellipse cx="1008" cy="613" rx="10" ry="6"/><ellipse cx="1015" cy="613" rx="10" ry="6"/></g>
</g>
<defs><linearGradient id="glint"><stop stop-color="#82baff" stop-opacity="0"/><stop offset=".45" stop-color="#c0dcff" stop-opacity=".92"/><stop offset=".52" stop-color="white"/><stop offset=".6" stop-color="#d4e9ff" stop-opacity=".95"/><stop offset="1" stop-color="#80b6ff" stop-opacity="0"/></linearGradient></defs>
<g id="logo"><g transform="translate(493 865)" stroke="#96b8e4" stroke-width="8" fill="none">
<path d="M0 92V46a46 46 0 0 1 92 0V92M240 46a46 46 0 1 0 92 0a46 46 0 1 0 -92 0M270 71l32 -50M481 92V0h63a26 26 0 0 1 0 52h-46M763 0V92M944 92V46a46 46 0 0 1 92 0V92"/>
</g>
<g fill="#96b8e4"><path id="line" d="M274 916L527 914Q539 904 551 914L657 916 551 918Q539 928 527 918Z"/><use xlink:href="#line" transform="translate(2022 0) scale(-1 1)"/></g>
</g>
<defs><mask id="letters" mask-type="alpha"><use xlink:href="#logo"/></mask></defs>
<g mask="url(#letters)"><g class="flash"><path transform="translate(0 845) skewX(-21)" fill="url(#glint)" d="M0 0H380V130H0Z"/></g></g>
<g transform="translate(0 1118)"><g class="crawler"><g class="trail" fill="#84a5d0">${wake}</g>${body}</g></g>
<text x="1011" y="1043" fill="#96b8e4" text-anchor="middle" font-family="Arial,sans-serif" font-size="27" letter-spacing="5">${stats.commits} COMMITS　 ·　 ${stats.repos} REPOS　 ·　 ${stats.stars} STARS　 ·　 ${stats.languages} PRIMARY LANGUAGES</text>
</svg>\n`;
}
const stats = await fetchStats();
await mkdir(join(ROOT, 'assets'), { recursive:true });
await writeFile(join(ROOT, 'assets','hero.svg'), card(stats));
