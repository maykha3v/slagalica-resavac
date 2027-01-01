global.Solvers=require('../slagalica/solvers.js');const M=require('../slagalica/memory.js'),A=require('assert');
let m=[];m=M.learn(m,'kozna',['Koji je glavni grad Australije?'],'Kanbera');
A.equal(M.recall(m,'kozna',['koji je glavni grad australije']),'Kanbera');A.equal(M.recall(m,'kozna',['Који је главни град Аустралије?']),'Kanbera');
A.equal(M.recall(m,'kozna',['Koji je glavni grad Austrije?']),null);
m=M.learn(m,'kozna',['Koji je glavni grad Australije?'],'Kanbera 2');A.equal(m.length,1);A.equal(M.recall(m,'kozna',['Koji je glavni grad Australije?']),'Kanbera 2');
m=M.learn(m,'korak',['golubovi','Smiljan','Edison'],'Nikola Tesla');
A.equal(M.recall(m,'korak',['golubovi']),null);A.equal(M.recall(m,'korak',['golubovi','Smiljan']),'Nikola Tesla');A.equal(M.recall(m,'korak',['golubovi','Venecija']),null);
m=M.learn(m,'kolona',['so','talas','sidro','obala'],'more');m=M.learn(m,'kolona',['so','talas','kuhinja','biber'],'začin');
A.equal(M.recall(m,'kolona',['so','talas']),null,'ambiguous');A.equal(M.recall(m,'kolona',['talas','sidro']),'more');A.equal(M.recall(m,'kolona',['so']),null);
A.equal(M.similar(m,'kozna',['Koji je glavni grad Brazila?']).length,1);A.equal(M.learn(m,'kozna',[''],'x').length,m.length);
console.log('memorija ok');
{const A=require('assert'),M=require('../slagalica/memory.js');let m=M.reject([],'korak',['a b','c d'],'Zec');m=M.reject(m,'korak',['a b','c d'],'Vuk');A.deepEqual(M.wrong(m,'korak',['C D','a b','e f']),['Zec','Vuk']);A.deepEqual(M.wrong(m,'korak',['a b']),[]);A.equal(M.recall(m,'korak',['a b','c d']),null);
m=M.learn(m,'korak',['a b','c d'],'Lav');A.equal(M.recall(m,'korak',['a b','c d']),'Lav');A.equal(M.wrong(m,'korak',['a b','c d']).length,2);m=M.reject(m,'korak',['a b','c d'],'lav');A.equal(M.recall(m,'korak',['a b','c d']),null);A(!M.similar(m,'korak',['a b']).length);console.log('netačni odgovori ok');}
