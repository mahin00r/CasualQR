import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {change_,initial_} from '../src/logic.js';
const code=['validation','csv','roster'].map(n=>readFileSync('src/'+n+'.js','utf8').replace(/^export .*$/mg,'')).join('\n');
const {rosterPreview,guessRosterMap,suggestedHeader,csvMatrix}=runInNewContext(code+'\n({rosterPreview,guessRosterMap,suggestedHeader,csvMatrix})',{TextEncoder});
test('Shared CSV mapping recognizes split names and drops unselected fields',()=>{
 const matrix=csvMatrix('first_name,last_name,mobile,approval_status,private\r\n"One","Test",1700000048,approved,secret\r\nTwo,Example,,pending,secret');
 const p=rosterPreview(matrix,'CSV',0,guessRosterMap(matrix[0]));
 assert.equal(p.list.length,1);assert.equal(p.list[0].name,'One Test');
 assert.equal(p.list[0].phone,'01700000048');assert(!JSON.stringify(p).includes('secret'));
});
test('Custom fields, custom approval value, skipped rows, retained team field and Bengali number',()=>{
 const matrix=[['A title'],['ID','First','Last','Cell','Admit?','Team'],['r1','M','Rahman','০১৭০০০০০০৪৮','YES','A'],['r2','Other','Person','','No','B']];
 const p=rosterPreview(matrix,'Guests',1,{name:1,last:2,phone:3,status:4},[5],['Yes']);
 assert.equal(p.list[0].phone,'01700000048');assert.equal(p.source.rows[0][0],3);
 assert.equal(p.source.rows[0].at(-1),'A');assert.equal(p.skipped,1);
});
test('Duplicate phones, invalid values and absent name mappings block import and identify row numbers',()=>{
 const m=[['name','phone'],['Opt One','01700000048'],['Opt Two','+8801700000048'],['',''],['One','123']];
 const p=rosterPreview(m,'CSV',0,guessRosterMap(m[0]));
 assert.match(p.errors[0],/Row 3.*row 2/);assert.match(p.errors[1],/Row 5/);
 assert.throws(()=>rosterPreview(m,'CSV',0,{name:-1,last:-1,phone:1,status:-1}));
 assert.equal(suggestedHeader([['Title'],['Name','Phone'],['Someone','']]),1);
});
test('Server refuses inconsistent source data before replacing the roster',()=>{
 const s=initial_(),rows=[],list=[{name:'One',phone:''}];
 const source={sheet:'Roster',columns:['Name'],rows:[[2,'One']]};
 change_(s,rows,0,'import',{rev:0,list,source});
 assert.throws(()=>change_(s,rows,0,'import',{rev:1,list:[{name:'Other'}],source:{...source,rows:[]}}));
 assert.equal(s.rev,1);assert.equal(rows[0][1],'One');
 change_(s,rows,0,'import',{rev:1,list:[{name:'Next'}]});assert.equal(s.source,undefined);
});
test('Saved CSV row references survive empty rows, CRLF endings and commas in quoted names',()=>{
 const matrix=csvMatrix('Meetup\r\n\r\nFull name,Mobile\r\n\r\n"Rahman, M",01700000048\r\n');
 const h=suggestedHeader(matrix),p=rosterPreview(matrix,'CSV',h,guessRosterMap(matrix[h]));
 assert.equal(h,2);assert.equal(p.list[0].name,'Rahman, M');assert.equal(p.source.rows[0][0],5);
 assert.throws(()=>csvMatrix('Name\n'+','.repeat(257)),/256/);
});
