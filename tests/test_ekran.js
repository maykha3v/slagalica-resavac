const S=require('../slagalica/solvers.js'),A=require('assert');
A.equal(S.toCyrillic('Ljubav i konj'),'Љубав и коњ');A.equal(S.toCyrillic('NJEGOŠ'),'ЊЕГОШ');A.equal(S.toCyrillic('injekcija'),'инјекција');A.equal(S.toLatin('Џеп и Њива'),'Džep i Njiva');A.equal(S.toCyrillic('New York'),'New York');
const box=(t,x,y,h=40)=>({t,x,y,w:h*.7*t.length,h});
const L='M E Š A NJ E V O D A I K'.split(' ');
const noise=[box('Slagalica',20,20,30),box('0:47',300,20,30),box('120',20,60,24),box('95',330,60,24)];
for(const per of [12,6,4,3]){const r=S.readScreen([...noise,...L.map((t,i)=>box(t,20+50*(i%per),300+70*(i/per|0)))].reverse());A.equal(r.igra,'slova');A.deepEqual(r.slova,L.map(x=>x.toLowerCase()))}
// OCR confuses O/0 and I/1
A.deepEqual(S.readScreen([...noise,...L.map((t,i)=>box(t==='O'?'0':t==='I'?'|':t,20+50*(i%6),300+70*(i/6|0)))]).slova,L.map(x=>x.toLowerCase()));
// one missing letter -> no guess; ordinary text -> no guess
A.equal(S.readScreen([...noise,...L.slice(1).map((t,i)=>box(t,20+50*(i%6),300+70*(i/6|0)))]),null);
A.equal(S.readScreen([box('Koja',10,100),box('je',90,100),box('reka',130,100),box('25',10,10)]),null);
const N=[box('3',20,500),box('7',90,500),box('8',160,500),box('2',230,500),box('15',60,570),box('50',180,570)];
let r=S.readScreen([...noise,box('742',150,300,90),...N]);A.deepEqual(r,{igra:'broj',broj:{trazeni:742,ponudjeni:[3,7,8,2,15,50]}});
r=S.readScreen([...noise,box('7',100,300,70),box('4',170,300,70),box('2',240,300,70),...N]);A.equal(r.broj.trazeni,742);
const one=[...'3782'].map((t,i)=>box(t,20+60*i,500)).concat(box('15',270,500),box('50',350,500));r=S.readScreen([box('88',100,200,80),...one]);A.deepEqual(r.broj,{trazeni:88,ponudjeni:[3,7,8,2,15,50]});
A.equal(S.readScreen(N),null); // no target visible yet
console.log('ekran ok');
