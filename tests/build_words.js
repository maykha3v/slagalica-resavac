// node build_words.js cand.tsv words.csv — keeps forms the show accepts, one best kind per word
const fs=require('fs');const [,,src,out]=process.argv;const best=new Map();
// kind: I noun sg, G verb inf, P adj masc sg, R adverb; lowercase = other form (plural, other gender, comparative)
const rank='IGPRipr';
for(const l of fs.readFileSync(src,'utf8').split('\n')){const [w,lem,m,f]=l.split('\t');if(!w||w.length<2||+f<2)continue;
 let k;if(/^Nc.sn/.test(m))k='I';else if(/^Nc.pn/.test(m))k='i';else if(/^Vmn/.test(m))k='G';else if(/^Agpmsn/.test(m))k='P';else if(/^Ag.[mfn][sp]n/.test(m))k='p';else if(/^Rgp/.test(m))k='R';else if(/^Rg/.test(m))k='r';else continue;
 const o=best.get(w);if(!o)best.set(w,[k,+f]);else{if(rank.indexOf(k)<rank.indexOf(o[0]))o[0]=k;o[1]=Math.max(o[1],+f)}}
const rows=[...best].sort((a,b)=>b[1][1]-a[1][1]).map(([w,[k,f]])=>`${w},${k},${f}`);
fs.writeFileSync(out,'rec,vrsta,ucestalost\n'+rows.join('\n')+'\n');console.log(rows.length,fs.statSync(out).size);
