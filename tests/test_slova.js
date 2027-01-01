const S=require('../slagalica/solvers.js'),fs=require('fs'),A=require('assert');
const W=S.parseWords(fs.readFileSync(__dirname+'/../slagalica/words.csv','utf8'));
A.equal(S.encode('ljubav'),'qubav');A.equal(S.encode('injekcija'),'injekcija');A.equal(S.encode('nadživeti'),'nadživeti');A.equal(S.encode('džem'),'xem');A.equal(S.encode('odžačar'),'oxačar');A.equal(S.encode('konj'),'kow');
A.deepEqual(S.parseTiles('a lj n j Џ'),['a','q','n','j','x']);
for(const w of ['kuća','ljubav','raditi','škola','slagalica','takmičar','računar'])A(W.some(x=>x.word===w),w);
for(const w of ['kućama','radim'])A(!W.some(x=>x.word===w),w);
// every hidden long word must be found, and no result may overuse a tile
let n=0;const long=W.filter(w=>w.code.length>=8&&w.code.length<=12);
for(let i=0;i<300;i++){const t=long[i*97%long.length],tiles=[...t.code];while(tiles.length<12)tiles.push('aeionrst'[(i+tiles.length)%8]);
 const r=S.findWords(W,tiles,1e6);A(r.some(x=>x.word===t.word));A(r[0].code.length>=t.code.length);for(const x of r.slice(0,50)){const p=[...tiles];for(const c of x.code){const k=p.indexOf(c);A(k>=0);p.splice(k,1)}}n++}
console.log('slova ok',n,'words',W.length);
for(const s of ['s l a g a l i c a k o t','p r o z o r n i k a e t','m e š a nj e v o d a i k'])console.log(s,'=>',S.findWords(W,S.parseTiles(s),8).map(x=>x.word+'/'+x.kind+x.code.length).join(' '));
