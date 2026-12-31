'use strict';
const {writeFileSync}=require('node:fs'),{join}=require('node:path');
const B=require('./bearing'),G=require('./render');
const s=B.defaults(),a=B.solve(s),sweep=B.scan(s);
function save(name,text){writeFileSync(join(__dirname,name),text,'utf8')}
save('duty.csv',B.inputCSV(s));
save('damage.csv',B.outputCSV(a));
save('life.csv',B.summaryCSV(a));
save('positions.csv',B.scanCSV(sweep));
save('bearing.svg',G.sheet(a,sweep)+'\n');
console.log(B.summaryCSV(a));
console.log('Minimum peak damage on the sampled grid:',sweep.best);
