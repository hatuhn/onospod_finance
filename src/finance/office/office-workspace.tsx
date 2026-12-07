'use client';
import {Component,useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowLeft,Download,FileText,Save,Sheet as SheetIcon,X} from 'lucide-react';
import type {Sheet} from '@fortune-sheet/core';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {Dialog} from '../../components/ui/dialog';
import type {Language} from '../i18n';
import type {DocumentItem} from '../document-repository';
import {downloadOffice,officeFilename,officeMime,type OfficeKind} from './common';
import {importWord} from './word-format';
import {importSheet} from './sheet-format';
import {WordEditor} from './word-editor';
import {SheetEditor} from './sheet-editor';
export type OfficeHandle={serialize:(title:string)=>Promise<Blob>};
type Loaded={kind:'word';html:string}|{kind:'sheet';sheets:Sheet[]};
export default function OfficeWorkspace({row,kind,l,close,save}:{row:DocumentItem|null;kind:OfficeKind;l:Language;close:()=>void;save:(file:File)=>Promise<string>}){
 const [name,setName]=useState(row?.name??l.t(kind==='word'?'officeNewWord':'officeNewWorkbook'));
 const [loaded,setLoaded]=useState<Loaded|null>(null);const [error,setError]=useState('');const [loadError,setLoadError]=useState(false);const [attempt,setAttempt]=useState(0);const [busy,setBusy]=useState(false);const [dirty,setDirty]=useState(false);const [notice,setNotice]=useState('');const [discard,setDiscard]=useState(false);
 const handle=useRef<OfficeHandle>(null);const lock=useRef(false);const onDirty=useCallback(()=>{setDirty(true);setNotice('');},[]);
 useEffect(()=>{let live=true;const load=async()=>{
  try{const result:Loaded=kind==='word'?{kind:'word',html:row?.blob?await importWord(row.blob):'<p></p>'}:{kind:'sheet',sheets:row?.blob?await importSheet(row.blob,row.name):[{id:'sheet-1',name:l.t('officeSheetName')+' 1',status:1,row:100,column:26,celldata:[]}]};if(live){setLoaded(result);setLoadError(false);setError('');}}
  catch(error){if(live){setError(error instanceof Error&&error.message.startsWith('office')?error.message:'officeInvalidFile');setLoadError(true);}}
 };void load();return()=>{live=false;};},[row,kind,l,attempt]);
 useEffect(()=>{if(!dirty)return;const before=(e:BeforeUnloadEvent)=>e.preventDefault();window.addEventListener('beforeunload',before);return()=>window.removeEventListener('beforeunload',before);},[dirty]);
 const requestClose=()=>{if(busy)return;if(dirty)setDiscard(true);else close();};
 const serialize=async()=>{const filename=officeFilename(name,kind);if(!handle.current)throw new Error('officeLoading');const blob=await handle.current.serialize(filename);return new File([blob],filename,{type:officeMime[kind]});};
 const run=async(action:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await action();}catch(error){setError(error instanceof Error&&error.message.startsWith('office')?error.message:error instanceof Error&&error.message.startsWith('docs')?error.message:'officeSaveError');}finally{lock.current=false;setBusy(false);}};
 const Icon=kind==='word'?FileText:SheetIcon;
 return <Dialog title={l.t(kind==='word'?'officeWordEditor':'officeSheetEditor')} className={'office-dialog office-'+kind} onClose={requestClose}>
  <header className="office-header"><Button size="icon" disabled={busy} aria-label={l.t('officeClose')} title={l.t('officeClose')} onClick={requestClose}><ArrowLeft size={18}/></Button><span className="office-file-icon"><Icon size={22}/></span><div className="office-title"><label><span className="sr-only">{l.t('officeTitle')}</span><Input value={name} maxLength={125} onChange={e=>{setName(e.target.value);onDirty();}}/></label><span>{l.t(dirty?'officeUnsaved':'officeLocal')}</span></div><div className="office-header-actions"><Button disabled={!loaded||loadError||busy} onClick={()=>run(async()=>{const file=await serialize();downloadOffice(file,file.name);setNotice(l.t('officeExported'));})}><Download size={16}/><span>{l.t('officeExport')}</span></Button><Button variant="default" disabled={!loaded||loadError||busy} onClick={()=>run(async()=>{const filename=await save(await serialize());setDirty(false);setNotice(l.t('officeSavedCopy',{name:filename}));})}><Save size={16}/><span>{l.t('officeSaveCopy')}</span></Button><Button size="icon" disabled={busy} aria-label={l.t('close')} title={l.t('close')} onClick={requestClose}><X size={18}/></Button></div></header>
  <p className="office-conversion-note">{l.t(kind==='word'?'officeWordNotice':'officeSheetNotice')}</p>
  {notice&&<div className="office-notice" role="status">{notice}</div>}
  {error&&<div className="office-inline-error" role="alert">{l.t(error)}{loadError&&<Button size="sm" onClick={()=>setAttempt(value=>value+1)}>{l.t('docsRetry')}</Button>}{loadError&&row?.blob&&<Button size="sm" onClick={()=>downloadOffice(row.blob!,row.name)}>{l.t('officeDownloadOriginal')}</Button>}</div>}
  {!loaded&&!loadError?<div className="office-loading" role="status">{l.t('officeLoading')}</div>:loaded&&<OfficeBoundary key={attempt} l={l} retry={()=>setAttempt(value=>value+1)}>{loaded.kind==='word'?<WordEditor ref={handle} html={loaded.html} l={l} onDirty={onDirty}/>:<SheetEditor ref={handle} initial={loaded.sheets} l={l} onDirty={onDirty}/>}</OfficeBoundary>}
  {discard&&<Dialog title={l.t('officeDiscardTitle')} className="confirm office-discard" onClose={()=>setDiscard(false)}><h2>{l.t('officeDiscardTitle')}</h2><p>{l.t('officeDiscardHint')}</p><div className="controls"><Button onClick={()=>setDiscard(false)}>{l.t('officeKeepEditing')}</Button><Button variant="destructive" onClick={close}>{l.t('officeDiscard')}</Button></div></Dialog>}
 </Dialog>;
}
class OfficeBoundary extends Component<{l:Language;retry:()=>void;children:ReactNode},{failed:boolean}>{state={failed:false};static getDerivedStateFromError(){return {failed:true};}render(){return this.state.failed?<div className="office-loading" role="alert"><p>{this.props.l.t('officeRenderError')}</p><Button onClick={this.props.retry}>{this.props.l.t('docsRetry')}</Button></div>:this.props.children;}}
