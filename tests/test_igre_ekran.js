// The four word games are recognised from where the text stands on the screen
global.Solvers=require('../slagalica/solvers.js');const S=require('../slagalica/screen.js'),A=require('assert');
const at=(t,cx,y,h=30)=>({t,x:cx-t.length*h*.25,y,w:t.length*h*.5,h}),top=[at('0:47',540,40),at('Igrač 1: 34',150,40),at('120',900,40)];
const Q=['Koja je najduža reka koja','protiče kroz Srbiju?'],O=['Sava','Dunav','Tisa','Velika Morava'];
for(const grid of [0,1]){const r=S.read([...top,at(Q[0],540,300),at(Q[1],540,338),...O.map((t,i)=>grid?at(t,i%2?800:280,600+(i>>1)*140):at(t,540,600+i*120)),at('Dalje',540,1900)]);A.deepEqual(r,{igra:'kozna',kozna:{pitanje:Q.join(' '),ponudjeni:O}})}
const L=['Ivo Andrić','Meša Selimović','Miloš Crnjanski','Bora Stanković','Danilo Kiš','Branko Ćopić','Dobrica Ćosić','Momo Kapor'],R=['Seobe','Nečista krv','Peščanik','Koreni','Tvrđava','Foliranti','Orlovi rano lete','Prokleta avlija'];
let r=S.read([...top,at('Spojnice',540,90),at('Poveži pisce i dela',540,200),...L.map((t,i)=>at(t,270,400+i*130)),...R.map((t,i)=>at(t,810,400+i*130))]);A.deepEqual(r,{igra:'spojnice',spojnice:{tema:'Poveži pisce i dela',levo:L,desno:R}});
// two columns, final answer in the middle; some cells still closed
const grid=(v,final='Konačno rešenje')=>{const b=[];for(const [c,x,y,turn] of [['A',270,300],['B',810,300],['C',270,1150,1],['D',810,1150,1]])for(let i=0;i<5;i++){const k=turn?['',4,3,2,1][i]:[1,2,3,4,''][i],n=c+k;b.push(at(v[n]||(k?n:'Kolona '+c),x,y+i*130))}b.push(at(final,540,990));return b};
const want={A1:'so',A3:'sidro',B2:'pilot',C1:'šator',C4:'vreća',D2:'granica',D1:'pečat'};
const key=p=>Object.fromEntries(p.asocijacije.polja.map(x=>[x.polje,x.tekst]));
A.deepEqual(key(S.read([...top,...grid(want)])),want);
const full={};for(const c of 'ABCD')for(const k of [1,2,3,4])full[c+k]='pojam'+'abcdefghijklmnop'['ABCD'.indexOf(c)*4+k-1];
A.deepEqual(key(S.read([...top,at('Asocijacije',540,100),...grid({...full,B:'AVION'})])),{...full,BX:'AVION'});
// four columns side by side
const wide=[];'ABCD'.split('').forEach((c,x)=>{for(let k=1;k<5;k++)wide.push(at(want[c+k]||c+k,150+x*260,300+k*120));wide.push(at(c,150+x*260,1000))});A.deepEqual(key(S.read(wide)),want);
const K=['Rođen je u Smiljanu','Studirao je u Gracu','Radio je kod Edisona'];
A.deepEqual(S.read([...top,at('Korak po korak',540,120),...K.map((t,i)=>at(t,540,400+i*140))]),{igra:'korak',korak:{koraci:K}});
A.equal(S.read(top),null);A.equal(S.read([...top,at('Podešavanja',540,300),at('Zvuk',300,500)]),null);
console.log('ekran igre ok');
// how the game ended
const C=(t,x,y,c,k)=>({...at(t,x,y),...(c?{c}:{}),...(k?{k}:{})}),grey='2a3350',green='1fa35a',red='d02b36';
const quiz=(cs=[])=>[...top,at('Ko je napisao roman Seobe?',540,300),...['Ivo Andrić','Miloš Crnjanski','Danilo Kiš','Meša Selimović'].map((t,i)=>C(t,540,600+i*120,cs[i]||grey))];
const q={game:S.read(quiz()),lines:quiz()},end=l=>S.outcome(q,l);
A.equal(end(quiz()),null);A.deepEqual(end(quiz([red,green])),{right:'Miloš Crnjanski',wrong:['Ivo Andrić']});A.deepEqual(end(quiz([grey,green])),{right:'Miloš Crnjanski',wrong:[]});
A.deepEqual(end(quiz([red])),{wrong:['Ivo Andrić']});A.equal(end(quiz([green,green,green,green])),null); // a green screen says nothing
A.equal(end(quiz([grey,'2f6bff'])),null); // merely selected
A.deepEqual(end([...quiz(),at('Tačan odgovor: Miloš Crnjanski',540,1500)]),{right:'Miloš Crnjanski'});
const allGreen={game:S.read(quiz([green,green,green,green])),lines:quiz([green,green,green,green])};A.equal(S.outcome(allGreen,quiz([green,green,green,green])),null);
const kor=[...top,at('Korak po korak',540,120),...K.map((t,i)=>at(t,540,400+i*140))],kq={game:S.read(kor),lines:kor};A.equal(S.outcome(kq,kor),null);A.deepEqual(S.outcome(kq,[...kor,at('Rešenje: Nikola Tesla',540,1400)]),{right:'Nikola Tesla'});
const b0=[...top,...grid(want)],aq={game:S.read(b0),lines:b0};A.equal(S.outcome(aq,b0),null);
r=S.outcome(aq,[...top,...grid({...want,A4:'obala',A:'MORE'})]);A.deepEqual(r.columns,{A:'MORE'});A.equal(r.final,undefined);A(r.board.some(p=>p.polje==='A4'));
r=S.outcome(aq,[...top,...grid({...want,A:'MORE',B:'AVION'},'PUTOVANJE')]);A.deepEqual(r.columns,{A:'MORE',B:'AVION'});A.equal(r.final,'PUTOVANJE');
A.equal(S.outcome(aq,[...top,...grid({A1:'sneg',B1:'lopta',C1:'kralj',D1:'nota',A:'ZIMA'})]),null); // a new board is not the end of the old one
console.log('ishod ok');
