import ExcelJS from 'exceljs';
import type {Cell,Sheet} from '@fortune-sheet/core';
import {cellAddress,parseCellAddress,unsafeFormula,validateOfficeArchive} from './common';
const maxCells=50000;
const color=(value:Partial<ExcelJS.Color>|undefined)=>value?.argb?'#'+value.argb.slice(-6):undefined;
export function parseCsv(text:string):string[][]{
 if(text.length>4*1024*1024)throw new Error('officeTooLarge');
 const rows:string[][]=[];let row:string[]=[],value='',quote=false;
 for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quote&&text[i+1]==='"'){value+='"';i++;}else if(quote||value==='')quote=!quote;else value+=ch;}else if(ch===','&&!quote){row.push(value);value='';}else if((ch==='\n'||ch==='\r')&&!quote){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(value);rows.push(row);row=[];value='';}else value+=ch;if(rows.length>2000||row.length>100)throw new Error('officeSheetLimit');}
 if(quote)throw new Error('officeInvalidFile');if(value||row.length){row.push(value);rows.push(row);}if(rows.reduce((sum,r)=>sum+r.length,0)>maxCells||rows.some(r=>r.length>100)||rows.length>2000)throw new Error('officeSheetLimit');return rows;
}
function cellValue(cell:ExcelJS.Cell):Cell{
 let value=cell.value;const converted:Cell={};
 if(value&&typeof value==='object'){
  if('formula' in value||'sharedFormula' in value){const f=cell.formula;if(f&&unsafeFormula(f))return {v:"'="+f,ct:{t:'s',fa:'@'}};converted.f='='+f;value=value.result??'';}
  else if('richText' in value)value=value.richText.map(part=>part.text).join('');
  else if('text' in value)value=value.text;
  else if('error' in value)value=value.error;
 }
 if(value instanceof Date){converted.v=value.getTime()/86400000+25569;converted.ct={t:'n',fa:cell.numFmt||'yyyy-mm-dd'};}
 else {converted.v=typeof value==='number'||typeof value==='boolean'||typeof value==='string'?value:'';converted.ct={t:typeof converted.v==='number'?'n':'s',fa:cell.numFmt||'General'};}
 if(cell.font){converted.bl=cell.font.bold?1:0;converted.it=cell.font.italic?1:0;converted.un=cell.font.underline?1:0;converted.cl=cell.font.strike?1:0;converted.fs=cell.font.size??11;converted.ff=cell.font.name??'Inter';converted.fc=color(cell.font.color);}
 const fill=cell.fill;if(fill?.type==='pattern'&&fill.pattern==='solid')converted.bg=color(fill.fgColor);
 const align=cell.alignment;if(align){converted.ht=align.horizontal==='center'?0:align.horizontal==='right'?2:1;converted.vt=align.vertical==='middle'?0:align.vertical==='top'?1:2;converted.tb=align.wrapText?'2':'1';}
 return converted;
}
export async function importSheet(blob:Blob,name:string):Promise<Sheet[]>{
 if(/\.csv$/i.test(name)||blob.type==='text/csv'){
  const rows=parseCsv((await blob.text()).replace(/^\uFEFF/,''));return [{id:'csv',name:'Sheet 1',status:1,row:Math.max(100,rows.length+20),column:Math.max(26,...rows.map(row=>row.length)),celldata:rows.flatMap((row,r)=>row.map((v,c)=>({r,c,v:{v:v.startsWith('=')?"'"+v:v,ct:{t:'s',fa:'@'}}})))}];
 }
 const buffer=await blob.arrayBuffer();validateOfficeArchive(buffer);const book=new ExcelJS.Workbook();await book.xlsx.load(buffer);
 if(!book.worksheets.length)throw new Error('officeInvalidFile');if(book.worksheets.length>10)throw new Error('officeSheetLimit');let count=0;
 return book.worksheets.map((ws,index)=>{
  if(ws.rowCount>2000||ws.columnCount>100)throw new Error('officeSheetLimit');
  const sheet:Sheet={id:'sheet-'+index,name:ws.name,status:index===0?1:0,row:Math.min(2000,Math.max(100,ws.rowCount+10)),column:Math.min(100,Math.max(26,ws.columnCount+2)),celldata:[],calcChain:[],config:{columnlen:{},rowlen:{},merge:{}}};
  ws.eachRow({includeEmpty:false},(row,r)=>{if(row.height)sheet.config!.rowlen![r-1]=row.height*4/3;row.eachCell({includeEmpty:false},(cell,c)=>{if(++count>maxCells)throw new Error('officeSheetLimit');if(cell.isMerged&&cell.master.address!==cell.address)return;const converted=cellValue(cell);sheet.celldata!.push({r:r-1,c:c-1,v:converted});if(converted.f)sheet.calcChain!.push({r:r-1,c:c-1,id:sheet.id});});});
  for(let c=1;c<=ws.columnCount;c++){const column=ws.getColumn(c);if(column.width)sheet.config!.columnlen![c-1]=Math.max(40,column.width*7);}
  for(const range of ws.model.merges??[]){const [start,end]=range.split(':').map(parseCellAddress);if(!start||!end)throw new Error('officeSheetLimit');const merge={r:start.row,c:start.col,rs:end.row-start.row+1,cs:end.col-start.col+1};sheet.config!.merge![`${start.row}_${start.col}`]=merge;const master=sheet.celldata!.find(cell=>cell.r===start.row&&cell.c===start.col);if(master&&master.v)master.v.mc=merge;}
  return sheet;
 });
}
export async function exportSheet(sheets:Sheet[],title:string):Promise<Blob>{
 const book=new ExcelJS.Workbook();book.creator='Onos Partnership Demo';book.title=title;book.calcProperties.fullCalcOnLoad=true;
 if(sheets.length>10)throw new Error('officeSheetLimit');let count=0;
 for(const [index,sheet] of sheets.entries()){
  const ws=book.addWorksheet(sheet.name.slice(0,31)||'Sheet '+(index+1));
  const cells=sheet.data?sheet.data.flatMap((row,r)=>(row??[]).flatMap((v,c)=>v?[{r,c,v}]:[])):sheet.celldata??[];
  for(const {r,c,v} of cells){if(!v||v.mc&&(v.mc.r!==r||v.mc.c!==c))continue;if(r>=2000||c>=100||++count>maxCells)throw new Error('officeSheetLimit');const cell=ws.getCell(r+1,c+1);
   const raw=v.v??'';const normalized=typeof raw==='string'&&v.ct?.t==='n'&&raw.trim()!==''&&Number.isFinite(Number(raw))?Number(raw):raw;
   if(v.f&&!unsafeFormula(v.f))cell.value={formula:v.f.replace(/^=/,''),result:normalized};else cell.value=v.f?"'"+v.f:normalized;
   cell.font={name:typeof v.ff==='string'?v.ff:'Inter',size:v.fs??11,bold:!!v.bl,italic:!!v.it,underline:!!v.un,strike:!!v.cl,...(v.fc?{color:{argb:'FF'+v.fc.replace('#','').slice(-6)}}:{})};
   if(v.bg)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+v.bg.replace('#','').slice(-6)}};
   cell.alignment={horizontal:v.ht===0?'center':v.ht===2?'right':'left',vertical:v.vt===0?'middle':v.vt===1?'top':'bottom',wrapText:v.tb==='2'};
   if(v.ct?.fa)cell.numFmt=v.ct.fa;
  }
  for(const [col,width] of Object.entries(sheet.config?.columnlen??{}))ws.getColumn(Number(col)+1).width=width/7;
  for(const [row,height] of Object.entries(sheet.config?.rowlen??{}))ws.getRow(Number(row)+1).height=height*3/4;
  for(const merge of Object.values(sheet.config?.merge??{}))ws.mergeCells(`${cellAddress(merge.r,merge.c)}:${cellAddress(merge.r+merge.rs-1,merge.c+merge.cs-1)}`);
 }
 const buffer=await book.xlsx.writeBuffer();return new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
