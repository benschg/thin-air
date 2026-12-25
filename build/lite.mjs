// The pilot with fewer triangles, for headsets: node build/lite.mjs <triangles>. The only step that needs a package: npm install meshoptimizer
import fs from 'node:fs';import zlib from 'node:zlib';import {MeshoptSimplifier as M} from 'meshoptimizer';await M.ready;
const D=new URL('../assets/',import.meta.url).pathname.replace(/^\/(?=\w:)/,''),J=JSON.parse(fs.readFileSync(D+'pilot.json')),b=zlib.gunzipSync(fs.readFileSync(D+'pilot.bin')),{nv,ni}=J,dv=new DataView(b.buffer,b.byteOffset,b.length),P=new Float32Array(nv*3),A=new Float32Array(nv*4);
for(let i=0;i<nv;i++){for(let k=0;k<3;k++){P[i*3+k]=dv.getFloat32(i*28+k*4,true);A[i*4+k]=dv.getInt8(i*28+12+k)/127}A[i*4+3]=dv.getUint8(i*28+15)}
const I=new Uint32Array(ni);for(let i=0;i<ni;i++)I[i]=dv.getUint32(nv*28+i*4,true);
const want=+process.argv[2]*3,[R,e]=M.simplifyWithAttributes(I,P,3,A,4,[.03,.03,.03,.5],null,want,.05,['LockBorder']);const map=new Map,out=[];for(const i of R){if(!map.has(i))map.set(i,map.size)}const n=map.size,o=Buffer.alloc(n*28+R.length*4);for(const[a,c]of map)b.copy(o,c*28,a*28,a*28+28);R.forEach((i,k)=>o.writeUInt32LE(map.get(i),n*28+k*4));
const z=zlib.gzipSync(o,{level:9});fs.writeFileSync(D+'pilot_lite.bin',z);J.lite={nv:n,ni:R.length};fs.writeFileSync(D+'pilot.json',JSON.stringify(J));console.log(n,'points',R.length/3,'triangles, error',e,(z.length/1e3|0)+' KB');
