// The brain plays without internet or a key. Checks clear-cut games; the real measure is tools/train/4_tezine.js
const A=require('assert'),fs=require('fs');global.Solvers=require('../slagalica/solvers.js');const M=require('../slagalica/mozak.js'),I=require('../slagalica/igraj.js');
let t=Date.now();const b=fs.readFileSync(__dirname+'/../slagalica/mozak.bin');M.load(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));const load=Date.now()-t;
const best=(q,o)=>I.choose(q,o)[0].text;
A.equal(best('Koji je glavni grad Maroka?',['Fes','Rabat','Kazablanka','Marakeš']),'Rabat');
A.equal(best('Ко је написао роман Сеобе?',['Иво Андрић','Милош Црњански','Данило Киш']),'Милош Црњански'); // Cyrillic
A.equal(best('ko je napisao roman seobe',['ivo andric','milos crnjanski','danilo kis']),'milos crnjanski'); // without č ć š ž đ
A.match(I.guess('korak',['Rođen je u Smiljanu','Radio je kod Edisona'])[0].text,/Tesla/);
const L=['Ivo Andrić','Meša Selimović','Miloš Crnjanski','Danilo Kiš'],R=['Seobe','Peščanik','Na Drini ćuprija','Derviš i smrt'];
A.deepEqual(I.match('',L,R).map(p=>p.desno),['Na Drini ćuprija','Derviš i smrt','Seobe','Peščanik']);
A.equal(I.match('',L,R.slice(0,2)).length,2); // uneven sides
t=Date.now();const r=I.board({A:['so','talas','sidro','obala'],B:['krila','pilot','pista','karta'],C:['šator','vatra','priroda','vreća'],D:['pečat','granica','fotografija','viza']});const ms=Date.now()-t;
for(const c of 'ABCD')A(r.columns[c].length);A(r.final.length);
// clue words never come back as the answer, nonsense gives nothing or something, but never an error
A(!I.guess('kolona',['sneg','skije']).some(x=>/^(sneg|skije)$/i.test(x.text)));A.deepEqual(I.guess('kolona',['xqzw']),[]);I.choose('?',['a','b']);I.board({A:[],B:[],C:[],D:[]});I.match('',['x'],['y']);
console.log('mozak ok; loads in',load,'ms, a whole Asocijacije board in',ms,'ms:',Object.values(r.columns).map(c=>c[0]).join(', '),'=>',r.final[0]);
