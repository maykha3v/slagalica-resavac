// both languages define the same labels; the page script parses
const T=require('../slagalica/text.js'),A=require('assert'),fs=require('fs');
const keys=(o,p='')=>Object.entries(o).flatMap(([k,v])=>v&&typeof v==='object'&&!Array.isArray(v)?keys(v,p+k+'.'):[p+k]).sort();
A.deepEqual(keys(T.sr),keys(T.en));const js=fs.readFileSync(__dirname+'/../slagalica/app.js','utf8');new Function(js);
for(const m of js.matchAll(/t\(\)\.(\w+)/g))A(m[1] in T.sr,m[1]);console.log('ui text ok',keys(T.sr).length);
