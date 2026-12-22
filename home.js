// Clicar num email do Bioinf.pt copia o endereço em vez de abrir o programa de correio.
document.addEventListener("click", async (e) => {
  const a = e.target.closest && e.target.closest('a[href^="mailto:"]');
  if (!a) return;
  const addr = a.getAttribute("href").slice(7).split("?")[0];
  if (!/^[^\s@]+@bioinf\.pt$/i.test(addr)) return;
  e.preventDefault();
  let ok = false;
  try { await navigator.clipboard.writeText(addr); ok = true; } catch {
    const t = document.createElement("textarea"); t.value = addr; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;opacity:0";
    document.body.append(t); t.select(); try { ok = document.execCommand("copy"); } catch {} t.remove();
  }
  if (!ok) { location.href = a.href; return; } // sem acesso à área de transferência: abre o email como antes
  let n = document.getElementById("toast");
  if (!n) { n = document.createElement("div"); n.id = "toast"; n.className = "toast"; n.setAttribute("role", "status"); document.body.append(n); }
  n.textContent = `Email copiado: ${addr}`;
  n.classList.add("on");
  clearTimeout(n._t); n._t = setTimeout(() => n.classList.remove("on"), 2600);
});

/* A página inicial lê os mesmos ficheiros de dados das páginas interiores (data/*.json). */
window.hx=window.Helix?Helix(document.getElementById("vid")):null;
const [ITEMS,CURSOS,BLOG]=await Promise.all(["items","cursos","blog"].map(n=>fetch("data/"+n+".json").then(r=>r.json()).catch(()=>n=="cursos"?{cursos:[]}:[])));
const ORDEM=["Braga","Porto","Aveiro","Coimbra","Lisboa","Caparica","Barreiro"];
const live=ITEMS.filter(x=>x.published!==false),post=BLOG.filter(p=>p.published!==false).sort((a,b)=>a.date<b.date?1:-1);
const cid=new Map;for(const c of CURSOS.cursos)cid.set(c.cidade,[...(cid.get(c.cidade)||[]),{nome:c.nome,instituicao:c.instituicao,url:c.url}]);
const D={
items:live.filter(x=>x.category=="eventos"||x.category=="formacoes").map(x=>({...x,pt:x.location!="Online"&&!x.location.split(" · ")[0].replace("Online + ","").includes(",")})),
posts:post.slice(0,1).map(p=>({id:p.id,title:p.title,summary:p.summary,image:p.image})),
news:[...post.slice(1,3).map(p=>({title:p.title,source:"Blog, por "+p.author,url:"blog/"+p.id+".html"})),...live.filter(x=>x.category=="novidades").sort((a,b)=>a.date<b.date?1:-1).slice(0,5).map(x=>({title:x.title,source:x.source,url:x.url}))].slice(0,5),
cities:[...cid].sort((a,b)=>(ORDEM.indexOf(a[0])+1||99)-(ORDEM.indexOf(b[0])+1||99))};
const $=i=>document.getElementById(i),esc=s=>String(s??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";"),still=matchMedia("(prefers-reduced-motion:reduce)").matches;
const M=["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const now=new Date(),today=now.toLocaleDateString("sv-SE"),day=s=>Math.round(Date.parse(s+"T12:00Z")/864e5),left=s=>day(s)-day(today);
const nm=s=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const ev=D.items.filter(e=>(e.endDate||e.date)>=today).sort((a,b)=>a.date<b.date?-1:1);
/* prazos */
const dl=D.items.filter(e=>e.deadline&&e.deadline>=today).sort((a,b)=>a.deadline<b.deadline?-1:1).slice(0,3);
$("closing").innerHTML=dl.slice(0,2).map(e=>{const n=left(e.deadline);return`<button class="pill${n<=7?" now":""}" data-go="${e.id}">${n==0?"Fecha hoje":n==1?"Fecha amanhã":"Fecha em "+n+" dias"}: ${esc(e.title)}</button>`}).join("");
/* agenda */
let ft="",fw="";
const range=e=>{const a=+e.date.slice(8),b=e.endDate&&+e.endDate.slice(8);return!b||e.endDate==e.date?a:e.date.slice(0,7)==e.endDate.slice(0,7)?a+" a "+b:"até "+b+" "+M[+e.endDate.slice(5,7)-1].slice(0,3).toLowerCase()};
function draw(open){const q=nm($("q").value.trim());
const L=ev.filter(e=>(!ft||e.category==ft)&&(!fw||(fw=="pt"?e.pt:/online|híbrido/i.test(e.location)))&&q.split(/\s+/).every(w=>nm([e.title,e.location,e.source,e.summary].join(" ")).includes(w)));
const g=new Map;for(const e of L){const k=e.date<=today?"A decorrer":e.date.slice(0,7);g.set(k,[...(g.get(k)||[]),e])}
$("list").innerHTML=L.length?[...g].map(([k,v])=>`<div class="month"><h3>${k[0]=="A"?k:M[+k.slice(5)-1]+" de "+k.slice(0,4)}</h3>${v.map(e=>{const[pl,md]=e.location.split(" · "),n=e.deadline?left(e.deadline):-1;return`<article class="ev" id="e-${e.id}"><button aria-expanded="false"><span class="d">${range(e)}</span><span class="t">${esc(e.title)}</span><span class="p"><span>${esc(pl)}</span><span>${esc(md||"")}</span>${n>=0?`<span class="${n<=7?"late":""}">${n==0?"Prazo: hoje":"Prazo: "+n+(n==1?" dia":" dias")}</span>`:""}</span></button><div class="more"><div><div class="in"><p>${esc(e.summary)}</p><div class="acts"><a href="${esc(e.url)}" target="_blank" rel="noopener">Site oficial</a><button data-ics="${e.id}">Guardar no calendário</button></div></div></div></div></article>`}).join("")}</div>`).join(""):`<p class="empty">Nada na agenda com estes filtros. Experimenta outro tema ou escolhe Tudo.</p>`;
if(open)toggle($("e-"+open),true)}
function toggle(a,on){if(!a)return;on=on??!a.classList.contains("open");a.classList.toggle("open",on);a.firstElementChild.setAttribute("aria-expanded",on)}
$("list").onclick=e=>{const i=e.target.closest("[data-ics]");if(i){const x=ev.find(v=>v.id==i.dataset.ics),c=s=>s.replace(/-/g,""),end=new Date(Date.parse((x.endDate||x.date)+"T12:00Z")+864e5).toISOString().slice(0,10),t=s=>s.replace(/([,;\\])/g,"\\$1");
const b=new Blob([["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Bioinf.pt//PT","BEGIN:VEVENT","UID:"+x.id+"@bioinf.pt","DTSTAMP:"+new Date().toISOString().replace(/[-:]|\.\d+/g,""),"DTSTART;VALUE=DATE:"+c(x.date),"DTEND;VALUE=DATE:"+c(end),"SUMMARY:"+t(x.title),"LOCATION:"+t(x.location),"URL:"+x.url,"END:VEVENT","END:VCALENDAR",""].join("\r\n")],{type:"text/calendar"}),l=document.createElement("a");l.href=URL.createObjectURL(b);l.download=x.id+".ics";l.click();return}
const h=e.target.closest(".ev>button");if(h)toggle(h.parentNode)};
const seg=(id,f)=>$(id).onclick=e=>{const b=e.target.closest("button");if(!b)return;f(b);draw()},press=(id,v)=>[...$(id).children].forEach(b=>b.setAttribute("aria-pressed",b.dataset.v==v));
seg("type",b=>{ft=b.dataset.v;press("type",ft)});seg("where",b=>{fw=fw==b.dataset.v?"":b.dataset.v;press("where",fw||"-")});$("q").oninput=()=>draw();
const go=e=>{const b=e.target.closest("[data-go]");if(!b)return;ft=fw="";$("q").value="";press("type","");press("where","-");draw(b.dataset.go);$("e-"+b.dataset.go).scrollIntoView({block:"center"})};$("closing").onclick=$("strip").onclick=go;
draw();
const TS=[[900, 900], [900, 1320], [900, 803], [800, 1060]],IM=["assets/home/tile-1.jpg","assets/home/tile-2.jpg","assets/home/tile-3.jpg","assets/home/tile-4.jpg"];
$("strip").innerHTML=ev.filter(e=>e.date>today).slice(0,4).map((e,i)=>`<button class="tile" data-go="${e.id}"><span class="im"><img src="${IM[i]}" width="${TS[i][0]}" height="${TS[i][1]}" loading="lazy" decoding="async" alt=""></span><strong>${esc(e.title)}</strong><span class="m">${range(e)} de ${M[+e.date.slice(5,7)-1].toLowerCase()}, ${esc(e.location.split(" · ")[0])}</span></button>`).join("");
/* cursos, ler */
$("cities").innerHTML=D.cities.map(([c,v])=>`<li><h3>${c}</h3><div class="cs">${v.map(x=>`<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.nome)}<span>${esc(x.instituicao)}</span></a>`).join("")}</div></li>`).join("");
const P=D.posts[0],art=p=>"blog/"+p.id+".html";
$("lead").innerHTML=`<a class="lead" href="${art(P)}">${P.image?`<span class="im"><img src="${esc(P.image)}" width="1200" height="678" loading="lazy" decoding="async" alt=""></span>`:""}<h3>${esc(P.title)}</h3><p>${esc(P.summary)}</p></a>`;
$("news").innerHTML=D.news.map(n=>`<a href="${esc(n.url)}" target="_blank" rel="noopener"><h3>${esc(n.title)}</h3><span>${esc(n.source)}</span></a>`).join("");
/* a última parte da frase muda de cidade, descodificada a partir de A C G T */
const places=["em Portugal","em Braga","no Porto","em Aveiro","em Coimbra","em Lisboa","na Caparica","no Barreiro"];let pi=0;
function swap(){if(document.hidden||hh)return;const el=$("sw");pi=(pi+1)%places.length;const to=places[pi];let f=0;el.className=pi?"s":"";const iv=setInterval(()=>{f++;const k=Math.floor(f/1.6);el.textContent=[...to].map((c,i)=>i<k||c==" "?c:"ACGT"[Math.random()*4|0]).join("");if(k>=to.length)clearInterval(iv)},45)}
if(!still)setInterval(swap,2600);
/* frase letra a letra com o scroll */
const sp=$("sayp");sp.setAttribute("aria-label",sp.textContent);sp.setAttribute("role","text");sp.innerHTML=sp.textContent.split(" ").map(w=>`<span class="w" aria-hidden="true">${[...w].map(c=>`<i class="off">${c}</i>`).join("")}</span>`).join(" ");const ls=[...sp.querySelectorAll("i")];
const tiles=[...document.querySelectorAll(".tile")],lis=[...document.querySelectorAll("#cities li")],secs=["agenda","oportunidades","cursos","ler"];
/* liquid glass: o destaque desliza entre secções com as duas pontas a velocidades diferentes */
const nav=$("nav"),blob=$("blob"),links=[...nav.querySelectorAll("a:not(.add)")];let act=null,hov=null,B={l:0,r:0,vl:0,vr:0,init:0},ba=0;
function aim(){const x=hov||act;links.forEach(a=>a.classList.toggle("lit",a==x));blob.style.opacity=x&&x.offsetWidth?1:0;if(!ba)ba=requestAnimationFrame(slide)}
function slide(){ba=0;const x=hov||act;if(!x||!x.offsetWidth)return;const L=x.offsetLeft,R=L+x.offsetWidth;if(!B.init||still){B.l=L;B.r=R;B.vl=B.vr=0;B.init=1}const right=L+R>B.l+B.r,kl=right?.10:.17,kr=right?.17:.10;B.vl=(B.vl+(L-B.l)*kl)*.68;B.vr=(B.vr+(R-B.r)*kr)*.68;B.l+=B.vl;B.r+=B.vr;const sq=Math.min(4,Math.abs(B.vl+B.vr)*.12);blob.style.left=B.l+"px";blob.style.width=Math.max(20,B.r-B.l)+"px";blob.style.top=blob.style.bottom=5+sq+"px";if(Math.abs(L-B.l)+Math.abs(R-B.r)+Math.abs(B.vl)+Math.abs(B.vr)>.2)ba=requestAnimationFrame(slide);else{blob.style.left=L+"px";blob.style.width=R-L+"px";blob.style.top=blob.style.bottom="5px"}}
new ResizeObserver(()=>{if(!ba)ba=requestAnimationFrame(slide)}).observe(nav);
links.forEach(a=>{a.addEventListener("pointerenter",e=>{if(e.pointerType!="touch"){hov=a;aim()}});a.addEventListener("focus",()=>{if(a.matches(":focus-visible")){hov=a;aim()}})});
nav.addEventListener("pointerleave",()=>{hov=null;aim()});nav.addEventListener("focusout",()=>{hov=null;aim()});nav.querySelector(".add").addEventListener("pointerenter",()=>{hov=null;aim()});
nav.addEventListener("pointermove",e=>{const b=nav.getBoundingClientRect();nav.style.setProperty("--mx",e.clientX-b.left+"px");nav.style.setProperty("--my",e.clientY-b.top+"px")});
/* refração nas margens do vidro (Chrome e Edge); os outros ficam com vidro fosco */
const chromium=!!(navigator.userAgentData&&navigator.userAgentData.brands.some(b=>/Chromium/.test(b.brand)))||(/Chrome\//.test(navigator.userAgent)&&!/Mobile.*Safari.*iPhone/.test(navigator.userAgent));let lw0=0;
function lens(){if(!chromium||!matchMedia("(hover:hover) and (min-width:1101px)").matches)return;const w=nav.offsetWidth,h=nav.offsetHeight;if(Math.abs(w-lw0)<1)return;lw0=w;const c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d"),d=x.createImageData(w,h),R=h/2,band=R*.86;for(let j=0;j<h;j++)for(let i=0;i<w;i++){const cx=Math.max(R,Math.min(w-R,i+.5)),dx=i+.5-cx,dy=j+.5-R,q=Math.hypot(dx,dy)||1,e=R-q,m=e<0?0:Math.pow(Math.max(0,1-e/band),2.2),o=(j*w+i)*4;d.data[o]=128-dx/q*m*127;d.data[o+1]=128-dy/q*m*127;d.data[o+2]=128;d.data[o+3]=255}x.putImageData(d,0,0);const f=$("lgm");f.setAttribute("href",c.toDataURL());f.setAttribute("width",w);f.setAttribute("height",h);nav.style.backdropFilter="url(#lg) blur("+(innerWidth<1101?9:4)+"px) saturate(1.5)"}
const foot=document.querySelector("footer"),topEl=$("top");let lc=0,hh=false,tq=-1,sf=0;
function readNav(R,y){const hit=k=>R[k].top<=y&&R[k].bottom>y;topEl.classList.toggle("light",!(hit("say")||hit("oportunidades")||hit("cursos")||hit("foot")));topEl.classList.toggle("tint",hit("say")||hit("oportunidades"));let k=null;for(const s of secs)if(R[s].top<innerHeight*.42)k=s;const n=links.find(a=>a.hash=="#"+(k||"topo"));if(n!=act){act=n;links.forEach(a=>a==n?a.setAttribute("aria-current","true"):a.removeAttribute("aria-current"));aim()}}
function onscroll(){sf=0;const vh=innerHeight,R={};
/* leituras todas juntas (sem misturar com escritas, para não forçar layout) */
for(const k of["say","strip","agenda","oportunidades","cursos","ler"])R[k]=$(k).getBoundingClientRect();R.foot=foot.getBoundingClientRect();
const r=R.say,cd=lis.map(l=>{const b=l.getBoundingClientRect();return Math.abs(b.top+b.height/2-vh*.5)});
/* escritas */
const p=still?1:Math.min(1,Math.max(0,(vh*.45-r.top)/(r.height-vh*.8))),c=Math.ceil(p*ls.length);
if(c>lc)for(let i=lc;i<c;i++)ls[i].classList.remove("off");else for(let i=c;i<lc;i++)ls[i].classList.add("off");lc=c;
const hid=r.top<-vh;if(hid!==hh){hh=hid;$("hero").style.visibility=hid?"hidden":"";if(window.hx)hid?hx.pause():hx.play()}
const q=!still&&innerWidth>860?Math.round(Math.max(0,Math.min(1,R.strip.top/vh))*500)/500:-1;
if(q!==tq){tq=q;tiles.forEach((e,i)=>e.style.transform=q<0?"":`translateY(${q*[0,150,60,240][i]}px)`)}
let best=0,bd=1e9;cd.forEach((d,i)=>{if(d<bd){bd=d;best=i}});lis.forEach((l,i)=>l.classList.toggle("on",i==best));
readNav(R,innerWidth<1101?vh-43:50)}
const sched=()=>{if(!sf)sf=requestAnimationFrame(onscroll)};
addEventListener("scroll",sched,{passive:true});addEventListener("resize",sched);onscroll();
/* hélice de ADN do hero (helix.js) */

$("cities").onpointerover=e=>{const l=e.target.closest("li");if(l)lis.forEach(x=>x.classList.toggle("on",x==l))};
/* moléculas que passam sobre o nome */
let mw=0,mh=0,md=1;const mc=$("mol"),mx=mc.getContext("2d"),G="#0E9A6B",V="#E12726",mol=[{y:.12,v:9,x:.1,d:[[0,3,4,G],[4,0,4,G],[10,1,2.5,V]]},{y:.62,v:-6,x:.6,l:1,d:[[0,0,3.4,V],[6,4,4.4,V]]},{y:.3,v:5,x:.85,d:[[0,2,4,G],[4,4,4,G]]}];
function msize(){mw=mc.offsetWidth;mh=mc.offsetHeight;md=Math.min(2,devicePixelRatio||1);mc.width=mw*md;mc.height=mh*md}new ResizeObserver(msize).observe(mc);msize();
function molec(t){const w=mw,h=mh;mx.setTransform(md,0,0,md,0,0);mx.clearRect(0,0,w,h);for(const m of mol){const S=w+30,x=((m.x*w+m.v*t)%S+S)%S-15,y=h*m.y+Math.sin(t+m.x*8)*3;if(m.l){const[a,b]=m.d;mx.strokeStyle=V;mx.lineWidth=1.4;mx.beginPath();mx.moveTo(x+a[2]/2,y+a[2]/2);mx.lineTo(x+b[0]+2,y+b[1]+2);mx.stroke()}for(const[a,b,z,c]of m.d){mx.fillStyle=c;mx.fillRect(x+a,y+b,z,z)}}}
let ml=0;if(still)molec(1);else(function f(t){requestAnimationFrame(f);if(document.hidden||t-ml<40)return;ml=t;molec(t/1e3)})(0);
links.forEach(a=>a.addEventListener("click",()=>{hov=null}));addEventListener("resize",()=>{lens();aim()});document.fonts.ready.then(()=>{lens();aim()});
