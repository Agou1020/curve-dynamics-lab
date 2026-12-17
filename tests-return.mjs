import assert from 'node:assert/strict'
import {advancePath,createPath} from './src/path.js'
function move(s,speed,seconds,mu=.1,r=60){
  for(let i=0;i<seconds*60;i++)advancePath(s,r,speed/3.6,mu,1/60)
}
const s=createPath()
move(s,40,2)
assert(s.offset>2 && s.offset<2.2)
const stopped={...s}
move(s,0,3)
assert.deepEqual(s,stopped)
move(s,20,1)
assert(s.offset>1 && !s.hit)
move(s,20,12)
assert.equal(s.offset,0)
assert(!s.hit)
for(const radius of [20,60,150]){
  const near=createPath()
  move(near,Math.sqrt(.981*radius)*3.6*1.001,240,.1,radius)
  assert(!near.hit && near.angle>Math.PI*2)
}
const grip=createPath()
move(grip,40,2)
move(grip,40,12,.45)
assert(!grip.hit && grip.offset===0)
const fast=createPath()
move(fast,120,2,.05)
assert(fast.hit && fast.offset>10 && fast.offset<13)
console.log('Return, stop, restored friction, multi-lap and guardrail checks passed')
