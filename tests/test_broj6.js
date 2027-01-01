// six-number games against an independent brute force, favouring hard (no exact answer) ones
const S=require('../slagalica/solvers.js'),A=require('assert');const r=a=>a[Math.random()*a.length|0];
function brute(t,ns){let b=1e9;const seen=new Set();(function go(a){if(!b)return;const k=[...a].sort((x,y)=>x-y).join();if(seen.has(k))return;seen.add(k);for(const v of a)b=Math.min(b,Math.abs(v-t));for(let i=0;i<a.length;i++)for(let j=0;j<a.length;j++)if(i!==j&&a[i]>=a[j]){const s=a.filter((_,q)=>q!==i&&q!==j),x=a[i],y=a[j];go([...s,x+y]);if(x>y)go([...s,x-y]);if(y>1){go([...s,x*y]);if(x%y===0)go([...s,x/y])}}})(ns);return b}
let max=0,n=0,miss=0;for(let i=0;i<4000;i++){const ns=[1,2,3,4].map(()=>1+Math.random()*9|0).concat(r([10,15,20]),r([25,50,75,100])),t=1+Math.random()*999|0;const s=Date.now(),o=S.solveNumber(t,ns);max=Math.max(max,Date.now()-s);n++;if(o.diff)miss++}
console.log('random games',n,'no exact answer',miss,'max ms',max);
const end=Date.now()+25000;let c=0;while(Date.now()<end&&c<40){const ns=[1,2,3,4].map(()=>1+Math.random()*3|0).concat(r([10,15,20]),r([25,50,75,100])),t=500+Math.random()*499|0;A.equal(S.solveNumber(t,ns).diff,brute(t,ns),t+': '+ns);c++}
console.log('6-number brute-checked',c);
