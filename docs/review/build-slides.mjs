// Build review material from verified outputs, using the bundled @oai/artifact-tool.
// This is an AI-assisted working deck. Students must author the submitted slides.
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Presentation, PresentationFile } from '@oai/artifact-tool';

const root = process.cwd();
const runtime = '/Users/yunhuidong/.cache/codex-runtimes/codex-primary-runtime/dependencies';
process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES ??= path.join(runtime,'node/node_modules');
const skill = '/Users/yunhuidong/.codex/plugins/cache/openai-primary-runtime/presentations/26.1103.10131/skills/presentations';
const {finalizePresentation, applyPresentationChartFont}=await import(pathToFileURL(path.join(skill,'container_tools/artifact_tool_utils.mjs')).href);
const out = path.join(root, 'output/presentations');
const tmp = path.join(root, 'tmp/presentations');
await fs.mkdir(out, {recursive: true});
await fs.mkdir(tmp, {recursive: true});
const r = JSON.parse(await fs.readFile(path.join(root, 'docs/review/results.json'), 'utf8'));
const p = Presentation.create({slideSize: {width: 1280, height: 720}});
const c = {bg:'#F6F7F1', ink:'#193E34', muted:'#5E7168', teal:'#177E71', coral:'#D77B61'};
function text(slide, value, x, y, w, h, size=28, color=c.ink, bold=false) {
  const shape=slide.shapes.add({geometry:'textbox',position:{left:x,top:y,width:w,height:h},fill:'none',line:{fill:'none',width:0}});
  shape.text=String(value);
  shape.text.style={typeface:'Arial',fontSize:size,color,bold};
  return shape;
}
function slide(title, source='') {
  const s=p.slides.add(); s.background.fill=c.bg;
  text(s,title,60,42,1160,75,44,c.ink,true);
  text(s,'AI-assisted discussion material. Student rewrite required.',60,676,1160,22,14,c.muted);
  s.speakerNotes.text=source;
  return s;
}
async function picture(s,file,x,y,w,h) {
  const bytes=await fs.readFile(path.join(root,file));
  s.images.add({blob:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),contentType:file.endsWith('.jpg')?'image/jpeg':'image/png',alt:path.basename(file),fit:'contain',position:{left:x,top:y,width:w,height:h}});
}
function table(s,values,x,y,w,h,widths) {
  const t=s.tables.add({rows:values.length,columns:values[0].length,left:x,top:y,width:w,height:h,values,columnWidths:widths});
  for(let a=0;a<values.length;a++) for(let b=0;b<values[0].length;b++) {
    const cell=t.getCell(a,b); cell.fill=a===0?c.ink:(a%2?'#FFFFFF':'#EDF1E9');
    cell.text.style={typeface:'Arial',fontSize:23,color:a===0?'#FFFFFF':c.ink,bold:a===0};
  }
  return t;
}
const sourceList=[...(r.sources||[]),...(r.meta?.networkSource?[r.meta.networkSource]:[])];
const sources=sourceList.map(s=>s.url).join('\n');
let s=slide('Foodprint',sources);
text(s,'Walking access across Los Angeles',64,146,570,148,52,c.ink,true);
text(s,'Tract maps, mapped pedestrian routes, and alternatives',64,330,500,104,29,c.muted);
text(s,'Team 17\nAuthor details pending student input',64,490,500,75,23,c.muted);
await picture(s,'output/review/screenshots/overview.png',660,132,560,480);

s=slide('Citywide study area',sources);
text(s,`${r.tractCount.toLocaleString()} tract polygons`,65,150,460,56,36,c.teal,true);
text(s,`${r.originCount.toLocaleString()} representative origins`,65,225,460,65,30);
text(s,`${r.storeCount.toLocaleString()} SNAP destinations`,65,310,460,65,30);
text(s,'2020 population weights\nMultiple origins per populated tract\nCity-border destinations included',65,415,470,160,27,c.muted);
await picture(s,'output/review/screenshots/city-map.png',550,140,665,480);

s=slide('Proximity and route detours','https://doi.org/10.1553/giscience2016_01_s217\nhttps://doi.org/10.1186/1476-072X-6-4');
await picture(s,'output/review/screenshots/comparison.png',60,145,740,455);
text(s,'Primary challenge',840,157,350,60,28,c.teal,true);
text(s,'Geographic proximity can conceal indirect walking routes and limited alternatives.',840,235,350,170,29);
text(s,'Linked selection reveals the tract, destination and route behind a comparison.',840,445,350,150,25,c.muted);

s=slide('Buildings and pedestrian access','https://doi.org/10.1553/giscience2016_01_s217\nhttps://doi.org/10.3141/2586-05\n'+sources);
await picture(s,'output/review/screenshots/route-detail.png',60,140,780,465);
text(s,'Access checks',875,155,310,55,30,c.teal,true);
text(s,'Building intersections\nMapped barriers and permissions\nEntrance or perimeter access',875,235,310,180,27);
text(s,'Mapped paths and modeled access segments remain visually distinct.',875,460,310,140,24,c.muted);

s=slide('Tract-level aggregation','https://doi.org/10.1186/1476-072X-6-4\nhttps://doi.org/10.1186/s12942-017-0105-9\n'+sources);
text(s,'Calculate access at representative origins first, then aggregate using their assigned 2020 population weights.',60,138,1145,100,31);
const sample=r.aggregationRows||[];
table(s,[['Representative origin','Assigned population','Nearest supermarket'],...sample.map(x=>[x.id,String(x.weight),x.minutes===null?x.status:`${x.minutes.toFixed(1)} min`])],60,275,1150,270,[560,280,310]);
text(s,'Weights represent geographic population proxies, rather than observed individual trips.',60,580,1130,55,22,c.muted);

s=slide('Validation evidence','https://doi.org/10.3141/1636-06\nhttps://doi.org/10.1007/s11116-025-10705-7\nhttps://valhalla.github.io/valhalla/start/introduction/');
table(s,[['Check','Result'],...(r.validationRows||[])],60,145,1150,365,[650,500]);
text(s,'An independent routing-engine comparison checks plausibility. Field travel-time observations remain a separate student task.',60,550,1110,90,26,c.muted);

s=slide('Modeled access and alternatives','https://doi.org/10.1186/1476-072X-6-4\n'+sources);
const bars=r.coverageBars||[];
text(s,'Lower-bound modeled 15-minute access (%)',65,132,735,35,22,c.muted);
const coverageChart=s.charts.add('bar',{position:{left:65,top:185,width:735,height:395},categories:bars.map(x=>x.name),series:[{name:'Within 15 minutes (%)',values:bars.map(x=>x.value),fill:c.teal}],hasLegend:false,dataLabels:{showValue:true,position:'outEnd',textStyle:{fontSize:23,fill:c.ink}},yAxis:{majorGridlines:{fill:'#DDE5DC',width:1},textStyle:{fontSize:22,fill:c.muted}},xAxis:{title:{text:'Retail group',textStyle:{fontSize:22}},textStyle:{fontSize:22}}});
applyPresentationChartFont(coverageChart,{fontFamily:'Arial'});
text(s,'Interpretation',855,155,330,55,30,c.teal,true);
text(s,'SNAP retailers only\n2020 population proxies\nMapped network and access uncertainty\nCrossing waits are scenarios',855,235,330,245,27);
text(s,`Unresolved access: ${(r.summary?.supermarket?.unknownWeight||0).toLocaleString()} assigned population weight.`,855,530,330,75,23,c.muted);

s=slide('Completion for course submission',sources+'\nSee ASSIGNMENT.md and PAPER_WRITING_GUIDE.md in the project repository.');
text(s,'The implementation and evidence support student-authored submission materials.',65,150,1100,100,34);
text(s,'Fill author names and USC emails\nWrite the submitted paper and slide narrative\nRecord a student-narrated demo under two minutes\nAdd real field observations and individual contributions',65,300,1110,245,29);
text(s,'This working deck contains no student voice-over script or claimed field measurements.',65,580,1110,50,22,c.muted);

for(const [index,s] of p.slides.items.entries()) {
  const image=await p.export({slide:s,format:'png',scale:1});
  await fs.writeFile(path.join(tmp,`slide-${index+1}.png`),new Uint8Array(await image.arrayBuffer()));
}
const candidate=path.join(tmp,'candidate.pptx');
await (await PresentationFile.exportPptx(p)).save(candidate);
const finalPath=path.join(out,`foodprint-los-angeles-review-${Date.now()}.pptx`);
await finalizePresentation({workspaceDir:root,candidatePath:candidate,finalPath,
  pythonExecutable:path.join(runtime,'python/bin/python3'),
  integrityValidatorPath:path.join(skill,'container_tools/inspect_presentation_package_integrity.py'),
  layoutValidatorPath:path.join(skill,'container_tools/inspect_presentation_layout_geometry.py'),
  layoutArgs:['--expected-slide-size-emu','12192000,6858000','--validate-heading-fit','--require-native-table-slide','5','--require-native-table-slide','6'],
  explicitTotalSlideCount:8,requiredNativeTableOwnerSlides:[5,6],requiredNativeChartOwnerSlides:[7],
  nativeChartTargetApplication:'portable',
  fontPolicy:{basis:'design',families:['Arial']},verifyArtifactToolImport:true,
  materializeLiteralChartWorkbooks:true,
  receiptPath:path.join(tmp,'validation.json')});
await fs.writeFile(path.join(tmp,'final-path.txt'),finalPath);
console.log(finalPath);
