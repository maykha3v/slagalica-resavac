const S=require('../slagalica/solvers.js'),A=require('assert');
A.equal(S.feedback(S.toCode([0,0,1,2]),S.toCode([0,1,0,3])),1*5+2);
const memo=new Map(),hist={};let worst=0,tm=0;
for(let c=0;c<1296;c++){const h=[];let k='';for(;;){let n=memo.get(k);if(!n){const s=Date.now();n=S.nextGuess(h);tm=Math.max(tm,Date.now()-s);memo.set(k,n)}
 const g=S.toCode(n.guess),f=S.feedback(g,c);h.push({guess:n.guess,exact:f/5|0,misplaced:f%5});k+=f+',';if(f===20)break;A(h.length<10)}
 hist[h.length]=(hist[h.length]||0)+1;worst=Math.max(worst,h.length)}
console.log('skocko ok, tries histogram',JSON.stringify(hist),'worst',worst,'slowest move ms',tm);A(worst<=6);
