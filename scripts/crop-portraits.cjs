#!/usr/bin/env node
// Batch crop from original, EXIF-oriented photos, using reviewed head bounds.
// Usage: node scripts/crop-portraits.cjs manifest.json /path/to/output
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');

function cropGeometry(width,height,head){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1) throw Error('Invalid image size');
  if(!Array.isArray(head)||head.length!==4||head.some(n=>typeof n!=='number'||!Number.isFinite(n))) throw Error('Needs reviewed head bounds');
  const [nx,ny,nw,nh]=head;
  if(nx<0||ny<0||nw<=0||nh<=0||nx+nw>1.00001||ny+nh>1.00001) throw Error('Invalid normalized head bounds');
  const x=nx*width,y=ny*height,w=nw*width,h=nh*height;
  // 10:7 landscape card, head (including cap if worn) about half of frame height.
  // Preserve already-tight images; never enlarge a crop beyond source resolution.
  const maxUnit=Math.floor(Math.min(width/10,height/7));
  if(maxUnit<100) throw Error('Original too small for 1000x700 without enlargement');
  // Frame head at ~46% of height, ~10% top margin; some room at either side.
  const wantedUnit=Math.ceil(Math.max(h/.46/7,w/.62/10,100));
  const unit=Math.min(maxUnit,wantedUnit);
  const cw=unit*10,ch=unit*7;
  const left=Math.max(0,Math.min(width-cw, Math.round(x+w/2-cw/2)));
  const top=Math.max(0,Math.min(height-ch, Math.round(y-.10*ch)));
  if(x<left||x+w>left+cw||y<top||y+h>top+ch) throw Error('Head does not fit safely in landscape frame; review');
  const warnings=[];
  if(h/ch<.35) warnings.push('Head smaller than preferred; review framing');
  if(h/ch>.60) warnings.push('Head too large for preferred framing; review');
  if(y-top<.045*ch) warnings.push('Little headroom; review');
  if(x-left<.04*cw||left+cw-x-w<.04*cw) warnings.push('Head near edge; review');
  return {left,top,width:cw,height:ch,warnings};
}
function magick(args){return execFileSync('magick',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();}
function main(){
  const [manifest,outDir]=process.argv.slice(2);
  if(!manifest||!outDir) throw Error('Usage: node scripts/crop-portraits.cjs manifest.json output-directory');
  const jobs=JSON.parse(fs.readFileSync(manifest,'utf8'));
  if(!Array.isArray(jobs)) throw Error('Manifest must be an array');
  fs.mkdirSync(outDir,{recursive:true});
  const report=[];
  for (const [i,job] of jobs.entries()){
    try{
      if(!job || typeof job.source!=='string'||!job.source) throw Error('Missing source');
      const src=path.resolve(path.dirname(manifest),job.source);
      // Never overwrite sources or publish directly to the web catalog.
      const dims=magick([src,'-auto-orient','-format','%w %h','info:']).split(/\s+/).map(Number);
      if(dims.length!==2) throw Error('Only a single still image is supported');
      const g=cropGeometry(...dims,job.head);
      const tag=createHash('sha256').update(fs.readFileSync(src)).update(JSON.stringify(g)).update('globe-portrait-v1').digest('hex').slice(0,32);
      const file=tag+'.webp',dest=path.resolve(outDir,file);
      if(dest===src) throw Error('Would overwrite original');
      magick([src,'-auto-orient','+repage','-crop',g.width+'x'+g.height+'+'+g.left+'+'+g.top,'+repage','-resize','1000x700!','-strip','-quality','88',dest]);
      report.push({index:i,file,crop:g,status:g.warnings.length?'REVIEW':'READY FOR BATCH REVIEW'});
    }catch(e){report.push({index:i,status:'REVIEW REQUIRED',reason:String(e.message).split('\n')[0]});}
  }
  fs.writeFileSync(path.join(outDir,'crop-report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({total:jobs.length,generated:report.filter(r=>r.file).length,flagged:report.filter(r=>r.status!=='READY FOR BATCH REVIEW').length}));
}
module.exports={cropGeometry};
if(require.main===module){try{main()}catch(e){console.error(e.message);process.exitCode=1;}}
