'use client';
import {forwardRef,memo,useCallback,useImperativeHandle,useMemo,useRef,useState} from 'react';
import {Workbook,type WorkbookInstance} from '@fortune-sheet/react';
import type {Cell,Sheet} from '@fortune-sheet/core';
import '@fortune-sheet/react/dist/index.css';
import {AlignCenter,AlignLeft,AlignRight,Bold,Check,Italic,Plus,Redo2,Sigma,Table2,Underline,Undo2} from 'lucide-react';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import type {Language} from '../i18n';
import {cellAddress,parseCellAddress,unsafeFormula} from './common';
import {exportSheet} from './sheet-format';
import type {OfficeHandle} from './office-workspace';
const StableWorkbook=memo(Workbook);
const noMenus:string[]=[];
export const SheetEditor=forwardRef<OfficeHandle,{initial:Sheet[];l:Language;onDirty:()=>void}>(function SheetEditor({initial,l,onDirty},ref){
 const workbook=useRef<WorkbookInstance>(null);const addressInput=useRef<HTMLInputElement>(null);const [snapshot,setSnapshot]=useState(initial);const [sheetId,setSheetId]=useState(initial[0]?.id??'');
 const [position,setPosition]=useState({row:0,col:0});const [address,setAddress]=useState('A1');const [draft,setDraft]=useState('');const [error,setError]=useState('');const [tableView,setTableView]=useState(false);const [newName,setNewName]=useState('');
 const changed=useCallback((sheets:Sheet[])=>setSnapshot(sheets),[]);
 const operated=useCallback((ops:import('@fortune-sheet/core').Op[])=>{if(ops.length)onDirty();},[onDirty]);
 const current=snapshot.find(sheet=>sheet.id===sheetId)??snapshot[0];
 const cell:Cell|null=current?.data?.[position.row]?.[position.col]??current?.celldata?.find(item=>item.r===position.row&&item.c===position.col)?.v??null;
 const value=cell?.f??String(cell?.v??'');const [editing,setEditing]=useState(false);
 useImperativeHandle(ref,()=>({serialize:async(title)=>{if(editing)throw new Error('officeApplyFirst');const sheets=workbook.current?.getAllSheets();if(!sheets?.length)throw new Error('officeLoading');return exportSheet(sheets,title);}}),[editing]);
 const select=useCallback((row:number,col:number)=>{setPosition({row,col});if(document.activeElement!==addressInput.current)setAddress(cellAddress(row,col));setEditing(false);},[]);
 const hooks=useMemo(()=>({beforeUpdateCell:(_r:number,_c:number,v:unknown)=>{if(typeof v==='string'&&v.startsWith('=')&&unsafeFormula(v)){setError('officeUnsafeFormula');return false;}return true;},afterSelectionChange:(id:string,selection:import('@fortune-sheet/core').Selection)=>{setSheetId(id);select(selection.row_focus??selection.row[0],selection.column_focus??selection.column[0]);}}),[select]);
 const goTo=()=>{const parsed=parseCellAddress(addressInput.current?.value??address);if(!parsed){setError('officeInvalidCell');return;}setError('');workbook.current?.setSelection([{row:[parsed.row,parsed.row],column:[parsed.col,parsed.col]}]);workbook.current?.scroll({targetRow:parsed.row,targetColumn:parsed.col});select(parsed.row,parsed.col);};
 const apply=()=>{if(draft.startsWith('=')&&unsafeFormula(draft)){setError('officeUnsafeFormula');return;}setError('');workbook.current?.batchCallApis([{name:'setCellValue',args:[position.row,position.col,draft.startsWith('=')?draft:{v:cell?.ct?.fa!=='@'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(draft)&&Number.isFinite(Number(draft))?Number(draft):draft,f:null},null]},{name:'calculateFormula',args:[]}]);setEditing(false);};
 const format=(key:keyof Cell,value:string|number)=>{workbook.current?.setCellFormatByRange(key,value,workbook.current.getSelection()??[{row:[position.row,position.row],column:[position.col,position.col]}]);};
 const command=(key:string,Icon:typeof Bold,action:()=>void,pressed?:boolean)=><Button size="icon" aria-label={l.t(key)} title={l.t(key)} aria-pressed={pressed} onClick={action}><Icon size={17}/></Button>;
 const activeData=current?.data??[];
 const dataRows=tableView?Array.from({length:Math.min(100,Math.max(20,activeData.length))},(_,r)=>Array.from({length:Math.min(20,Math.max(8,activeData[r]?.length??0))},(_,c)=>activeData[r]?.[c]??null)):[];
 return <div className="sheet-workspace">
  <div className="office-toolbar sheet-toolbar" role="toolbar" aria-label={l.t('officeFormatting')}>
   {command('officeUndo',Undo2,()=>workbook.current?.handleUndo())}{command('officeRedo',Redo2,()=>workbook.current?.handleRedo())}<span className="office-divider"/>
   <select aria-label={l.t('officeFont')} value={typeof cell?.ff==='string'?cell.ff:'Inter'} onChange={e=>format('ff',e.target.value)}>{['Inter','Arial','Georgia','Times New Roman','Courier New'].map(font=><option key={font}>{font}</option>)}</select>
   <select aria-label={l.t('officeFontSize')} value={cell?.fs??11} onChange={e=>format('fs',Number(e.target.value))}>{[9,10,11,12,14,16,18,20,24].map(size=><option key={size}>{size}</option>)}</select><span className="office-divider"/>
   {command('officeBold',Bold,()=>format('bl',cell?.bl?0:1),!!cell?.bl)}{command('officeItalic',Italic,()=>format('it',cell?.it?0:1),!!cell?.it)}{command('officeUnderline',Underline,()=>format('un',cell?.un?0:1),!!cell?.un)}
   <label className="office-color" title={l.t('officeTextColor')}><span className="sr-only">{l.t('officeTextColor')}</span><input type="color" value={/^#[a-f0-9]{6}$/i.test(cell?.fc??'')?cell!.fc:'#1d1d1f'} onChange={e=>format('fc',e.target.value)}/></label><label className="office-color" title={l.t('officeFillColor')}><span className="sr-only">{l.t('officeFillColor')}</span><input type="color" value={/^#[a-f0-9]{6}$/i.test(cell?.bg??'')?cell!.bg:'#ffffff'} onChange={e=>format('bg',e.target.value)}/></label><span className="office-divider"/>
   {command('officeAlignLeft',AlignLeft,()=>format('ht',1),cell?.ht===1)}{command('officeAlignCenter',AlignCenter,()=>format('ht',0),cell?.ht===0)}{command('officeAlignRight',AlignRight,()=>format('ht',2),cell?.ht===2)}
   <select aria-label={l.t('officeNumberFormat')} value={cell?.ct?.fa??'General'} onChange={e=>{workbook.current?.setCellFormatByRange('ct',{fa:e.target.value,t:e.target.value==='@'?'s':'n'},workbook.current.getSelection()??[{row:[position.row,position.row],column:[position.col,position.col]}]);}}>{[['General','officeGeneral'],['0.00','officeNumber'],['$#,##0.00','officeCurrency'],['0.00%','officePercent'],['yyyy-mm-dd','officeDate'],['@','officeText']].map(([format,key])=><option key={format} value={format}>{l.t(key)}</option>)}</select>
   <Button size="sm" onClick={()=>{if((current?.row??0)>=2000){setError('officeSheetLimit');return;}workbook.current?.insertRowOrColumn('row',position.row,1,'rightbottom');}}>{l.t('officeAddRow')}</Button><Button size="sm" onClick={()=>{if((current?.column??0)>=100){setError('officeSheetLimit');return;}workbook.current?.insertRowOrColumn('column',position.col,1,'rightbottom');}}>{l.t('officeAddColumn')}</Button>
   {command('officeSum',Sigma,()=>{if(position.row===0){setError('officeSumHint');return;}workbook.current?.setCellValue(position.row,position.col,`=SUM(${cellAddress(0,position.col)}:${cellAddress(position.row-1,position.col)})`);setEditing(false);})}
   <Button size="sm" aria-pressed={tableView} onClick={()=>setTableView(!tableView)}><Table2 size={16}/>{l.t(tableView?'officeGrid':'officeDataView')}</Button>
  </div>
  <div className="sheet-formula-bar" onKeyDown={event=>event.stopPropagation()}><form onSubmit={e=>{e.preventDefault();goTo();}}><Input ref={addressInput} aria-label={l.t('officeCellAddress')} value={address} onChange={e=>setAddress(e.target.value)}/></form><span aria-hidden="true">ƒx</span><form className="sheet-formula-input" onSubmit={e=>{e.preventDefault();apply();}}><Input aria-label={l.t('officeFormula')} value={editing?draft:value} onFocus={()=>{setDraft(value);}} onChange={e=>{setDraft(e.target.value);setEditing(true);onDirty();}}/><Button type="submit" size="icon" aria-label={l.t('officeApplyCell')} title={l.t('officeApplyCell')}><Check size={17}/></Button></form><output aria-label={l.t('officeCellValue')}>{String(cell?.m??cell?.v??'')}</output></div>
  {error&&<div className="office-inline-error" role="alert">{l.t(error)}</div>}
  <div className={'sheet-grid-area'+(tableView?' sheet-with-table':'')}>
   <div className="fortune-mount" style={tableView?{visibility:'hidden',position:'absolute',inset:0}:{}} aria-label={l.t('officeSpreadsheet')}>
    <StableWorkbook ref={workbook} data={initial} lang="en" showToolbar={false} showFormulaBar={false} showSheetTabs={false} forceCalculation row={100} column={26} defaultFontSize={11} defaultColWidth={120} defaultRowHeight={28} addRows={20} cellContextMenu={noMenus} headerContextMenu={noMenus} sheetTabContextMenu={noMenus}
     hooks={hooks}
     onChange={changed} onOp={operated}/>
   </div>
   {tableView&&<div className="sheet-accessible-table"><table aria-label={l.t('officeDataView')}><caption>{l.t('officeDataViewHint')}</caption><thead><tr><th aria-label={l.t('officeRow')}/>{dataRows[0]?.map((_,c)=><th key={c}>{cellAddress(0,c).replace(/\d+$/,'')}</th>)}</tr></thead><tbody>{dataRows.map((row,r)=><tr key={r}><th>{r+1}</th>{row.map((cell,c)=><td key={c}><button aria-label={cellAddress(r,c)} aria-pressed={position.row===r&&position.col===c} onClick={()=>select(r,c)}>{String(cell?.m??cell?.v??'')}</button></td>)}</tr>)}</tbody></table></div>}
  </div>
  <footer className="sheet-tabs"><div role="tablist" aria-label={l.t('officeWorksheets')}>{snapshot.map(sheet=><button role="tab" key={sheet.id} aria-selected={sheet.id===sheetId} onClick={()=>{workbook.current?.activateSheet({id:sheet.id});setSheetId(sheet.id??'');setEditing(false);select(0,0);}}>{sheet.name}</button>)}</div><Button size="icon" aria-label={l.t('officeNewSheet')} title={l.t('officeNewSheet')} disabled={snapshot.length>=10} onClick={()=>{const id=crypto.randomUUID();workbook.current?.addSheet(id);workbook.current?.setSheetName(l.t('officeSheetName')+' '+(snapshot.length+1),{id});workbook.current?.activateSheet({id});setSheetId(id);select(0,0);}}><Plus size={17}/></Button><form onSubmit={e=>{e.preventDefault();const name=newName.trim();if(!name||name.length>31||/[\\/?*\[\]:]/.test(name)||snapshot.some(sheet=>sheet.id!==sheetId&&sheet.name.toLowerCase()===name.toLowerCase())){setError('officeInvalidSheetName');return;}workbook.current?.setSheetName(name,{id:sheetId});setNewName('');setError('');}}><Input aria-label={l.t('officeRenameSheet')} placeholder={l.t('officeRenameSheet')} maxLength={31} value={newName} onChange={e=>setNewName(e.target.value)}/><Button type="submit" size="sm" disabled={!newName.trim()}>{l.t('officeRename')}</Button></form><span className="sheet-cell-status">{cellAddress(position.row,position.col)}</span></footer>
 </div>;
});
