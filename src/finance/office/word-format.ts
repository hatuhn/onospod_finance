import mammoth from 'mammoth';
import DOMPurify from 'dompurify';
import {AlignmentType,Document,HeadingLevel,LevelFormat,Packer,Paragraph,Table,TableCell,TableRow,TextRun,ImageRun,type IRunOptions} from 'docx';
import type {JSONContent} from '@tiptap/react';
import {validateOfficeArchive} from './common';
export function sanitizeWordHtml(html:string){
 const clean=DOMPurify.sanitize(html,{ALLOWED_TAGS:['p','h1','h2','h3','h4','h5','h6','strong','b','em','i','u','s','strike','ul','ol','li','blockquote','br','table','thead','tbody','tr','th','td','span','img'],ALLOWED_ATTR:['colspan','rowspan','src','alt'],ALLOW_DATA_ATTR:false});
 const template=document.createElement('template');template.innerHTML=clean;
 template.content.querySelectorAll('img').forEach(img=>{if(!/^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(img.getAttribute('src')??''))img.remove();});
 return template.innerHTML;
}
export async function importWord(blob:Blob){const arrayBuffer=await blob.arrayBuffer();validateOfficeArchive(arrayBuffer);const result=await mammoth.convertToHtml({arrayBuffer},{externalFileAccess:false,ignoreEmptyParagraphs:false});return sanitizeWordHtml(result.value)||'<p></p>';}
function textRuns(node:JSONContent,inherited:IRunOptions={}):TextRun[]{
 if(node.type==='hardBreak')return [new TextRun({break:1})];
 const options:{-readonly[K in keyof IRunOptions]:IRunOptions[K]}={...inherited};for(const mark of node.marks??[]){if(mark.type==='bold')options.bold=true;if(mark.type==='italic')options.italics=true;if(mark.type==='underline')options.underline={};if(mark.type==='strike')options.strike=true;if(mark.type==='textStyle'){const attrs=mark.attrs??{};if(/^#[a-f0-9]{6}$/i.test(attrs.color??''))options.color=attrs.color.slice(1);if(attrs.fontFamily)options.font=String(attrs.fontFamily);if(attrs.fontSize)options.size=Math.round(parseFloat(String(attrs.fontSize))*1.5);}}
 if(node.text!==undefined)return [new TextRun({...options,text:node.text})];
 return (node.content??[]).flatMap(child=>textRuns(child,options));
}
function blocks(nodes:JSONContent[],list?:{ordered:boolean;level:number}):Array<Paragraph|Table>{
 return nodes.flatMap((node):Array<Paragraph|Table>=>{
  if(node.type==='table')return [new Table({rows:(node.content??[]).map(row=>new TableRow({children:(row.content??[]).map(cell=>new TableCell({columnSpan:Number(cell.attrs?.colspan??1),rowSpan:Number(cell.attrs?.rowspan??1),children:blocks(cell.content??[{type:'paragraph'}])}))}))})];
  if(node.type==='bulletList'||node.type==='orderedList')return (node.content??[]).flatMap(item=>blocks(item.content??[],{ordered:node.type==='orderedList',level:Math.min((list?.level??-1)+1,8)}));
  if(node.type==='blockquote')return blocks(node.content??[]);
  if(node.type==='image'){
   const match=/^data:image\/(png|jpeg|gif);base64,(.+)$/i.exec(String(node.attrs?.src??''));if(!match)return [new Paragraph({children:[new TextRun(String(node.attrs?.alt??''))]})];
   const bytes=Uint8Array.from(atob(match[2]),ch=>ch.charCodeAt(0));return [new Paragraph({children:[new ImageRun({data:bytes,type:match[1]==='jpeg'?'jpg':match[1] as 'png'|'gif',transformation:{width:400,height:260}})]})];
  }
  const align=String(node.attrs?.textAlign??'left');const alignment=align==='center'?AlignmentType.CENTER:align==='right'?AlignmentType.RIGHT:align==='justify'?AlignmentType.JUSTIFIED:AlignmentType.LEFT;
  const headings=[HeadingLevel.HEADING_1,HeadingLevel.HEADING_2,HeadingLevel.HEADING_3,HeadingLevel.HEADING_4,HeadingLevel.HEADING_5,HeadingLevel.HEADING_6];
  return [new Paragraph({children:textRuns(node),alignment,heading:node.type==='heading'?headings[Math.min(5,Math.max(0,Number(node.attrs?.level??1)-1))]:undefined,bullet:list&&!list.ordered?{level:list.level}:undefined,numbering:list?.ordered?{reference:'office-list',level:list.level}:undefined,spacing:{after:160}})];
 });
}
export async function exportWord(content:JSONContent,title:string){return Packer.toBlob(new Document({title,creator:'Onos Partnership Demo',numbering:{config:[{reference:'office-list',levels:Array.from({length:9},(_,level)=>({level,format:LevelFormat.DECIMAL,text:`%${level+1}.`,alignment:AlignmentType.LEFT}))}]},sections:[{children:blocks(content.content??[{type:'paragraph'}])}]}));}
