{const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],nav=$('#nav'),m=$('#menu'),shut=()=>{nav.classList.remove('on');m.setAttribute('aria-expanded',false)};
m.onclick=()=>m.setAttribute('aria-expanded',nav.classList.toggle('on'));addEventListener('keydown',e=>e.key==='Escape'&&shut());
$$('[data-j]').forEach(b=>b.onclick=()=>$('.'+b.dataset.j,b.closest('main')||document).scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'}));
$$('.tabs').forEach(t=>t.onclick=e=>{const b=e.target.closest('button');if(!b)return;$$('button',t).forEach(x=>x.setAttribute('aria-pressed',x===b));$$('[data-k]',t.parentNode).forEach(x=>x.hidden=b.textContent!=='すべて'&&!x.dataset.k.split('・').includes(b.textContent))});
const MO=matchMedia('(prefers-reduced-motion:no-preference)').matches;
if(MO){const io=new IntersectionObserver(L=>L.forEach(x=>{if(!x.isIntersecting)return;const t=x.target;io.unobserve(t);t.classList.add('in');const n=t.matches('.big>div')&&$('dd',t).firstChild;if(n){const to=+n.data,s=performance.now()+200,f=w=>{const p=Math.min(1,Math.max(0,(w-s)/1100));n.data=Math.round(to*(1-(1-p)**3));p<1&&requestAnimationFrame(f)};n.data=0;requestAnimationFrame(f)}}),{rootMargin:'0px 0px -10% 0px'});
const row=(x,i)=>x.style.setProperty('--i',i);
$$('main h2').forEach(h=>{h.innerHTML=h.innerHTML.split(/<br>/).map(l=>'<span class="ln"><span>'+l+'</span></span>').join('')});
$$('.shots,.phones').forEach(g=>[...g.children].forEach(row));
$$('.staff,.big,.kyoka,.do,.kouza,.step,.flow,.st,.rank,.nen,.hon').forEach(g=>[...g.children].forEach((x,i)=>row(x,i%4)));
$$('main h2,.shots,.phones,.pair,.tao,.ask,:is(.staff,.big,.kyoka,.do,.kouza,.step,.flow,.st,.rank,.nen,.hon)>*').forEach(x=>{x.classList.add('mv');io.observe(x)});
const ln=$('.line');if(ln){let q=0,X=0;const up=()=>{q=0;ln.style.setProperty('--mx',X);ln.style.setProperty('--sy',Math.min(1.6,scrollY/420))},go=()=>q||(q=requestAnimationFrame(up));addEventListener('scroll',go,{passive:true});matchMedia('(hover:hover)').matches&&$('.hero').addEventListener('pointermove',e=>{X=(e.clientX/innerWidth-.5)*-1.6;go()})}}
}