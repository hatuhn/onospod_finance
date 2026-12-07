import type {DocumentItem} from '../document-repository';
export type OfficeKind='word'|'sheet';
export const officeMime={word:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',sheet:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
export function officeKind(row:Pick<DocumentItem,'name'|'mime'>):OfficeKind|null{
 const ext=row.name.toLowerCase().split('.').pop();
 if(ext==='docx'||row.mime===officeMime.word)return 'word';
 if(ext==='xlsx'||ext==='csv'||row.mime===officeMime.sheet||row.mime==='text/csv')return 'sheet';
 return null;
}
export function officeFilename(name:string,kind:OfficeKind){const suffix=kind==='word'?'.docx':'.xlsx';const stem=name.trim().replace(/\.(docx|xlsx|csv)$/i,'');if(!stem||stem.length>120||/[\x00-\x1f/\\]/.test(stem))throw new Error('officeInvalidName');return stem+suffix;}
export function copyFilename(name:string,names:string[],suffix:string){const dot=name.lastIndexOf('.');const stem=dot<0?name:name.slice(0,dot);const ext=dot<0?'':name.slice(dot);const occupied=new Set(names.map(item=>item.toLowerCase()));if(!occupied.has(name.toLowerCase()))return name;let index=1;let candidate='';do{candidate=`${stem} (${suffix}${index>1?' '+index:''})${ext}`;index++;}while(occupied.has(candidate.toLowerCase()));return candidate;}
// Check the ZIP central directory before the document libraries inflate an Office archive.
export function validateOfficeArchive(buffer:ArrayBuffer){
 if(buffer.byteLength>20*1024*1024)throw new Error('officeTooLarge');
 const data=new DataView(buffer);let end=-1;
 for(let i=buffer.byteLength-22;i>=Math.max(0,buffer.byteLength-65557);i--)if(data.getUint32(i,true)===0x06054b50){end=i;break;}
 if(end<0)throw new Error('officeInvalidFile');
 const count=data.getUint16(end+10,true),offset=data.getUint32(end+16,true);if(count>5000||offset>=buffer.byteLength)throw new Error('officeTooLarge');
 let cursor=offset,total=0;
 for(let i=0;i<count;i++){
  if(cursor+46>buffer.byteLength||data.getUint32(cursor,true)!==0x02014b50)throw new Error('officeInvalidFile');
  const flags=data.getUint16(cursor+8,true),size=data.getUint32(cursor+24,true);if(flags&1)throw new Error('officeProtected');
  total+=size;if(size===0xffffffff||total>64*1024*1024)throw new Error('officeTooLarge');
  cursor+=46+data.getUint16(cursor+28,true)+data.getUint16(cursor+30,true)+data.getUint16(cursor+32,true);
 }
}
export function unsafeFormula(value:string){return /\b(?:WEBSERVICE|IMPORTXML|IMPORTHTML|IMPORTDATA|IMAGE|HYPERLINK|RTD|CALL|REGISTER\.ID|DDE)\s*\(/i.test(value)||/\[[^\]]+\]|https?:\/\/|\|.*!/.test(value);}
export function cellAddress(row:number,col:number){let letters='';for(let n=col+1;n>0;n=Math.floor((n-1)/26))letters=String.fromCharCode(65+(n-1)%26)+letters;return letters+(row+1);}
export function parseCellAddress(value:string){const match=/^([A-Z]{1,2})([1-9]\d{0,3})$/.exec(value.trim().toUpperCase());if(!match)return null;const col=[...match[1]].reduce((total,ch)=>total*26+ch.charCodeAt(0)-64,0)-1;const row=Number(match[2])-1;return col<100&&row<2000?{row,col}:null;}
export function downloadOffice(blob:Blob,name:string){const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
