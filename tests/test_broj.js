const S=require('../slagalica/solvers.js'),A=require('assert');
const r=(a)=>a[Math.random()*a.length|0],ev=t=>eval(t.replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-'));
// independent brute force: repeatedly combine any two numbers
function brute(t,ns){let b=1e9;const seen=new Set();(function go(a){const k=[...a].sort((x,y)=>x-y).join();if(seen.has(k))return;seen.add(k);for(const v of a)b=Math.min(b,Math.abs(v-t));if(!b)return;for(let i=0;i<a.length;i++)for(let j=0;j<a.length;j++)if(i!==j&&a[i]>=a[j]){const s=a.filter((_,q)=>q!==i&&q!==j),x=a[i],y=a[j];go([...s,x+y]);if(x>y)go([...s,x-y]);go([...s,x*y]);if(x%y===0)go([...s,x/y])}})(ns);return b}
let max=0,sum=0,ex=0,N=60,end=Date.now()+40000,done=0,br=0;
for(let i=0;i<N&&Date.now()<end;i++){const ns=[1,2,3,4].map(()=>1+Math.random()*9|0).concat(r([10,15,20]),r([25,50,75,100])),t=1+Math.random()*999|0;
 const s=Date.now(),o=S.solveNumber(t,ns),d=Date.now()-s;max=Math.max(max,d);sum+=d;done++;A.equal(ev(o.text),o.value,o.text);A.equal(Math.abs(o.value-t),o.diff);
 const pool=[...ns];for(const m of o.text.match(/\d+/g)){const k=pool.indexOf(+m);A(k>=0,o.text+' from '+ns);pool.splice(k,1)}if(!o.diff)ex++;
 const five=ns.slice(1);A.equal(S.solveNumber(t,five).diff,brute(t,five),t+': '+five);br++}
const hard=Date.now(),h=S.solveNumber(999,[1,1,1,1,10,25]);console.log('hard',h.text,h.value,Date.now()-hard,'ms');
console.log('broj ok',done,'exact',ex,'avg ms',sum/done|0,'max ms',max,'brute-checked',br);
