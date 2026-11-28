import React,{useEffect,useState,useRef} from 'react';
import {ShieldCheck,LayoutDashboard,Files,Users,Activity,Settings,LogOut,Search,Bell,Plus,UploadCloud,FileText,FileSpreadsheet,Image,LockKeyhole,Shield,CheckCircle2,MoreHorizontal,Download,Trash2,Share2,ScanLine,X,ChevronDown,ArrowUpRight,Eye,KeyRound,Menu,FolderOpen,AlertCircle,RefreshCw,Clock,FileCheck2,HardDrive} from 'lucide-react';
const API=import.meta.env.VITE_API_URL||'http://localhost:8000';
async function request(path,opts={}){const res=await fetch(API+path,{credentials:'include',...opts,headers:{...(opts.body instanceof FormData?{}:{'Content-Type':'application/json'}),...opts.headers}});if(!res.ok){let error;try{error=(await res.json()).detail}catch{}throw new Error(typeof error==='string'?error:Array.isArray(error)?error.map(x=>`${(x.loc||[]).slice(1).join('.')}: ${x.msg}`).join('; '):`Request failed (${res.status})`)}return res.headers.get('content-type')?.includes('application/json')?res.json():res}
const formatSize=n=>n<1024?`${n} B`:n<1048576?`${(n/1024).toFixed(1)} KB`:`${(n/1048576).toFixed(1)} MB`;
const date=s=>new Date(s).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
function IconFile({name}){const ext=name?.split('.').pop()?.toLowerCase();return <div className={'file-icon '+(ext==='pdf'?'pdf':ext==='xlsx'?'xls':ext==='png'||ext==='jpg'||ext==='jpeg'?'img':'doc')}>{ext==='xlsx'?<FileSpreadsheet size={22}/>:ext==='png'||ext==='jpg'||ext==='jpeg'?<Image size={22}/>:<FileText size={22}/>}</div>}
function App(){const[user,setUser]=useState(null),[loading,setLoading]=useState(true),[tab,setTab]=useState('overview'),[docs,setDocs]=useState([]),[events,setEvents]=useState([]),[query,setQuery]=useState(''),[modal,setModal]=useState(null),[notice,setNotice]=useState(''),[mobile,setMobile]=useState(false),[auditState,setAuditState]=useState(null);const inputRef=useRef();const replaceRef=useRef();const [replaceDoc,setReplaceDoc]=useState(null);
const flash=(m)=>{setNotice(m);setTimeout(()=>setNotice(''),4500)};
const refresh=async()=>{try{const[d,e]=await Promise.all([request('/documents'),request('/audit')]);setDocs(d);setEvents(e)}catch(e){flash(e.message)}};
useEffect(()=>{request('/auth/me').then(u=>{setUser(u);refresh()}).catch(()=>{}).finally(()=>setLoading(false))},[]);
const auth=async(mode,form)=>{const u=await request('/auth/'+mode,{method:'POST',body:JSON.stringify(mode==='register'?form:{email:form.email,password:form.password})});if(mode==='register'){flash('Account created. Sign in to continue.');return false}setUser(u);await refresh();return true};
const logout=async()=>{try{await request('/auth/logout',{method:'POST'})}catch{}setUser(null);setDocs([]);setEvents([]);setTab('overview')};
const upload=async(files)=>{if(!files?.length)return;for(const f of files){const data=new FormData();data.append('file',f);try{await request('/documents',{method:'POST',body:data});flash(`${f.name} uploaded and encrypted`)}catch(e){flash(`${f.name}: ${e.message}`)}}await refresh()};
const replaceContent=async(file)=>{if(!file||!replaceDoc)return;const d=replaceDoc;setReplaceDoc(null);const data=new FormData();data.append('file',file);try{await request(`/documents/${d.id}/content`,{method:'PUT',body:data});flash(`${d.filename} replaced and encrypted`);await refresh()}catch(e){flash(e.message)}};
const download=async(d)=>{try{const r=await fetch(API+`/documents/${d.id}/download`,{credentials:'include'});if(!r.ok){const err=await r.json();throw new Error(err.detail||'Download failed')}const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=d.filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);await refresh()}catch(e){flash(e.message)}};
const verify=async(d)=>{try{const r=await request(`/documents/${d.id}/verify`);flash(`${d.filename}: ${r.message}`);await refresh()}catch(e){flash(e.message)}};
const remove=async(d)=>{if(!confirm(`Permanently delete ${d.filename}?`))return;try{await request(`/documents/${d.id}`,{method:'DELETE'});flash('Document deleted');await refresh()}catch(e){flash(e.message)}};
const verifyAudit=async()=>{try{const a=await request('/audit/verify');setAuditState(a);flash(a.message)}catch(e){flash(e.message)}};
if(loading)return <div className="loading"><ShieldCheck size={38}/> Loading secure workspace...</div>;
if(!user)return <Auth onSubmit={auth} notice={notice}/>;
const filtered=docs.filter(d=>d.filename.toLowerCase().includes(query.toLowerCase()));const owned=docs.filter(d=>d.role==='owner').length;const shared=docs.length-owned;
const nav=[['overview',LayoutDashboard,'Overview'],['documents',Files,'My Documents'],['shared',Users,'Shared with me'],['activity',Activity,'Activity log'],['aes',LockKeyhole,'Encryption lab']];
return <div className="shell"><aside className={'sidebar '+(mobile?'opened':'')}><div className="brand"><div className="brand-icon"><ShieldCheck size={23}/></div><div><strong>sentinel<span>docs</span></strong><small>DOCUMENT MANAGEMENT</small></div></div><div className="side-label">WORKSPACE</div><nav>{nav.map(([id,Icon,title])=><button key={id} className={'nav-item '+(tab===id?'active':'')} onClick={()=>{setTab(id);setMobile(false)}}><Icon size={19}/>{title}{id==='documents'&&<span className="nav-count">{docs.length}</span>}</button>)}</nav><div className="side-bottom"><div className="security-box"><div className="security-head"><ShieldCheck size={19}/> Encryption active</div><p>Files protected with AES-256-GCM encryption.</p><div className="security-pill"><span/> SYSTEM PROTECTED</div></div><button className="nav-item" onClick={logout}><LogOut size={19}/> Sign out</button><div className="profile"><div className="avatar">{user.full_name[0]?.toUpperCase()}</div><div><strong>{user.full_name}</strong><small>{user.email}</small></div><ChevronDown size={15}/></div></div></aside>
<div className="main"><header className="topbar"><div className="breadcrumb"><button className="hamburger" onClick={()=>setMobile(!mobile)}><Menu size={22}/></button><span>Workspace</span><span className="slash">/</span><strong>{nav.find(n=>n[0]===tab)?.[2]}</strong></div><div className="top-actions"><span className="status-dot"/> <span className="status-text">Private workspace</span><div className="header-avatar">{user.full_name[0]?.toUpperCase()}</div></div></header>
<main className="content"><div className="heading-row"><div><div className="eyebrow">YOUR WORKSPACE</div><h1>{tab==='overview'?`Welcome back, ${user.full_name.split(' ')[0]}`:tab==='documents'?'My documents':tab==='shared'?'Shared with me':tab==='aes'?'Encryption lab':'Security activity'}</h1><p className="subtitle">{tab==='overview'?'Your files, access, and activity — all in one place.':tab==='documents'?'A clear view of every file you own or can access.':tab==='shared'?'Documents other users have securely shared with you.':tab==='aes'?'Inspect stored ciphertext, verify integrity, and understand how your files are protected.':'A chronological record of document and account activity.'}</p></div>{tab!=='activity'&&<button className="primary" onClick={()=>inputRef.current?.click()}><Plus size={18}/> Upload document</button>}</div>
<input ref={inputRef} hidden type="file" accept=".pdf,.txt,.docx,.xlsx,.png,.jpg,.jpeg" multiple onChange={e=>{upload(e.target.files);e.target.value=''}}/>
{tab==='aes'&&<AESLab docs={docs} download={download}/>}{tab==='overview'&&<><div className="stats"><Stat icon={Files} label="Total documents" value={docs.length} foot="In your workspace" tone="blue"/><Stat icon={LockKeyhole} label="Owned by you" value={owned} foot="Fully encrypted" tone="violet"/><Stat icon={Share2} label="Shared with you" value={shared} foot="Controlled access" tone="green"/><Stat icon={Activity} label="Security events" value={events.length} foot="Recent audit records" tone="orange"/></div><div className="feature-grid"><div className="upload-zone" onClick={()=>inputRef.current?.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();upload(e.dataTransfer.files)}}><div className="upload-graphic"><UploadCloud size={31}/></div><h3>Add a document</h3><p>Drop a file here, or choose one from your computer</p><span>PDF, DOCX, XLSX, TXT, PNG, JPG • Up to 15 MB</span><button className="outline">Browse files <ArrowUpRight size={16}/></button></div><div className="protection"><div className="protection-top"><span><Shield size={17}/> SECURITY CENTER</span><span className="protected"><span/>Protected</span></div><h3>Privacy, built into every file.</h3><p>Files are encrypted before storage, with access managed for each document.</p><div className="protection-line"><CheckCircle2 size={18}/> AES-256-GCM encryption</div><div className="protection-line"><CheckCircle2 size={18}/> Granular access permissions</div><div className="protection-line"><CheckCircle2 size={18}/> Tamper detection & audit trail</div></div></div></>}
{tab!=='activity'&&tab!=='aes'&&<section className="documents-section"><div className="section-heading"><div><h2>{tab==='overview'?'Recent documents':tab==='shared'?'Documents shared with you':'Your documents'}</h2><p>{tab==='overview'?'Recently added to your workspace':'Access and manage files according to your permissions'}</p></div><div className="search"><Search size={17}/><input placeholder="Search documents..." value={query} onChange={e=>setQuery(e.target.value)}/></div></div><div className="table-wrap"><table><thead><tr><th>DOCUMENT</th><th>ACCESS</th><th>SIZE</th><th>DATE ADDED</th><th className="right">ACTIONS</th></tr></thead><tbody>{filtered.filter(d=>tab!=='shared'||d.role!=='owner').slice(0,tab==='overview'?6:undefined).map(d=><tr key={d.id}><td><div className="file-cell"><IconFile name={d.filename}/><div><strong title={d.filename}>{d.filename}</strong><small>Encrypted document</small></div></div></td><td><span className={'role '+d.role}>{d.role}</span></td><td>{formatSize(d.size)}</td><td>{date(d.created_at)}</td><td><div className="row-actions"><button title="Download" onClick={()=>download(d)}><Download size={17}/></button><button title="Verify integrity" onClick={()=>verify(d)}><ScanLine size={17}/></button>{(d.role==='owner'||d.role==='editor')&&<button title="Replace document content" onClick={()=>{setReplaceDoc(d);replaceRef.current?.click()}}><RefreshCw size={17}/></button>}{d.role==='owner'&&<><button title="Share" onClick={()=>setModal(d)}><Share2 size={17}/></button><button title="Delete" onClick={()=>remove(d)}><Trash2 size={17}/></button></>}</div></td></tr>)}{filtered.filter(d=>tab!=='shared'||d.role!=='owner').length===0&&<tr><td colSpan="5"><div className="empty"><FolderOpen size={30}/><strong>No documents found</strong><p>Upload your first document to get started.</p></div></td></tr>}</tbody></table></div>{tab==='overview'&&docs.length>6&&<button className="view-all" onClick={()=>setTab('documents')}>View all documents <ArrowUpRight size={16}/></button>}</section>}
{tab==='activity'&&<section className="documents-section"><div className="section-heading"><div><h2>Security event history</h2><p>Recent activity associated with your account</p></div><button className="outline" onClick={verifyAudit}><ScanLine size={16}/> Verify audit chain</button></div>{auditState&&<div className={'audit-banner '+(auditState.valid?'good':'bad')}><ShieldCheck size={19}/>{auditState.message} — {auditState.events} events</div>}<div className="activity-list">{events.map(e=><div className="activity-item" key={e.id}><div className="activity-icon"><Activity size={18}/></div><div><strong>{e.action.replaceAll('.',' · ')}</strong><small>{e.detail||'Recorded security event'}</small></div><span>{new Date(e.created_at).toLocaleString()}</span></div>)}{!events.length&&<div className="empty"><Clock size={28}/>No activity yet</div>}</div></section>}
<footer>© 2026 SentinelDocs <span>Secure document workspace</span></footer></main></div><input ref={replaceRef} type="file" accept=".pdf,.txt,.docx,.xlsx,.png,.jpg,.jpeg" style={{display:'none'}} onChange={e=>{replaceContent(e.target.files?.[0]);e.target.value=''}}/>{notice&&<div className="toast"><ShieldCheck size={18}/>{notice}<button onClick={()=>setNotice('')}><X size={16}/></button></div>}{modal&&<ShareModal doc={modal} close={()=>setModal(null)} flash={flash} refresh={refresh}/>}</div>}

function AESLab({docs,download}){
 const [id,setId]=useState(''),[info,setInfo]=useState(null),[verified,setVerified]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{setId(v=>docs.some(d=>d.id===v)?v:(docs[0]?.id||''))},[docs]);
 useEffect(()=>{setInfo(null);setVerified(null);setError('')},[id]);
 const inspect=async()=>{setBusy(true);setError('');setVerified(null);try{setInfo(await request(`/documents/${id}/encryption-demo`))}catch(e){setError(e.message)}finally{setBusy(false)}};
 const verify=async()=>{setBusy(true);setError('');try{setVerified(await request(`/documents/${id}/verify`))}catch(e){setError(e.message)}finally{setBusy(false)}};
 const selected=docs.find(d=>d.id===id);
 return <section className="aes-lab"><div className="aes-lab-title"><LockKeyhole size={25}/><div><h2>Encryption details</h2><p>Inspect encrypted file bytes stored on this server.</p></div></div>
 <label className="aes-label">Choose an uploaded document</label><select className="aes-select" value={id} onChange={e=>setId(e.target.value)}><option value="">Select a document</option>{docs.map(d=><option key={d.id} value={d.id}>{d.filename} ({d.role})</option>)}</select>
 {!docs.length&&<p>Upload a document from My Documents first, then return here.</p>}
 <div className="aes-steps"><div><span>01</span><strong>Plaintext upload</strong><p>{selected?`${selected.filename} · ${formatSize(selected.size)}`:'No document selected'}</p></div><div><span>02</span><strong>Backend encryption</strong><p>Random 256-bit DEK + AES-256-GCM + 96-bit nonce</p></div><div><span>03</span><strong>Encrypted storage</strong><p>Ciphertext + 128-bit authentication tag</p></div><div><span>04</span><strong>Authorized decryption</strong><p>Verify tag and restore original file on download</p></div></div>
 <div className="aes-buttons"><button className="primary" disabled={!id||busy} onClick={inspect}><Eye size={17}/> Inspect real ciphertext</button><button className="outline" disabled={!id||busy} onClick={verify}><ScanLine size={17}/> Verify integrity</button><button className="outline" disabled={!id||busy} onClick={()=>download(selected)}><Download size={17}/> Download decrypted file</button></div>
 {error&&<p className="aes-error">{error}</p>}{verified&&<p className={verified.valid?'aes-good':'aes-error'}>{verified.valid?'PASS':'FAIL'} — {verified.message}</p>}
 {info&&<div className="aes-results"><h3>Real encryption evidence</h3><div className="aes-metrics"><div><small>Algorithm</small><strong>{info.algorithm}</strong></div><div><small>Key size</small><strong>{info.key_bits} bits</strong></div><div><small>Nonce</small><strong>{info.nonce_bytes} bytes</strong></div><div><small>Authentication tag</small><strong>16 bytes</strong></div><div><small>Original size</small><strong>{info.plaintext_bytes} bytes</strong></div><div><small>Ciphertext size</small><strong>{info.ciphertext_bytes} bytes</strong></div></div><h4>Ciphertext preview (HEX, first 48 bytes)</h4><pre>{info.ciphertext_preview_hex||'(empty)'}</pre><h4>File nonce (public, HEX)</h4><pre>{info.file_nonce_hex}</pre><h4>Authentication tag (HEX)</h4><pre>{info.authentication_tag_hex}</pre><p>Data is read from the actual encrypted file. The document encryption key and master key are never sent to the browser. This preview is not the full ciphertext.</p></div>}
 </section>
}

function Stat({icon:Icon,label,value,foot,tone}){return <div className="stat"><div className="stat-head"><div className={'stat-icon '+tone}><Icon size={20}/></div><ArrowUpRight size={17} color="#a3aabc"/></div><div className="stat-value">{value}</div><div className="stat-label">{label}</div><div className="stat-foot">{foot}</div></div>}
function Auth({onSubmit,notice}) {
  const [mode,setMode] = useState('login');
  const [form,setForm] = useState({full_name:'',email:'',password:''});
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [visible,setVisible] = useState(false);
  const [focused,setFocused] = useState('');
  const register = mode === 'register';
  const change = (field,value) => {setForm(p=>({...p,[field]:value}));setError('')};
  const submit = async e => {
    e.preventDefault();setBusy(true);setError('');
    try {
      const ok=await onSubmit(mode,{...form,email:form.email.trim(),full_name:form.full_name.trim()});
      if (!ok) {setMode('login');setForm(p=>({...p,password:''}))}
    } catch(e) {setError(e.message)} finally {setBusy(false)}
  };
  const switchMode = next => {setMode(next);setError('');setVisible(false)};
  return <div className="sd-auth">
    <header className="sd-auth-header">
      <div className="sd-wordmark"><span className="sd-mark"><ShieldCheck size={22} strokeWidth={2}/></span><span>sentinel<span className="sd-wordmark-light">docs</span></span></div>
      <span className="sd-header-note"><span className="sd-live-dot"/> Private document workspace</span>
    </header>
    <div className="sd-auth-grid">
      <section className="sd-story">
        <div className="sd-story-inner">
          <div className="sd-kicker"><span/> BUILT FOR CONFIDENTIAL WORK</div>
          <h1>Important files.<br/><span>In the right hands.</span></h1>
          <p className="sd-story-intro">One place to keep your documents private, share with intention, and know exactly who has access.</p>
          <div className="sd-art" aria-hidden="true">
            <div className="sd-art-ring sd-art-ring-one"/><div className="sd-art-ring sd-art-ring-two"/>
            <div className="sd-art-note sd-art-note-left"><CheckCircle2 size={15}/> Permission verified</div>
            <div className="sd-art-document">
              <div className="sd-art-document-head"><div className="sd-art-file"><FileText size={24}/></div><MoreHorizontal size={19}/></div>
              <div className="sd-art-line"/><div className="sd-art-line short"/><div className="sd-art-line medium"/>
              <div className="sd-art-document-foot"><LockKeyhole size={14}/> AES-256 encrypted <CheckCircle2 size={16}/></div>
            </div>
            <div className="sd-art-note sd-art-note-right"><Share2 size={15}/> Controlled sharing</div>
          </div>
          <div className="sd-story-points"><span><LockKeyhole size={16}/> Encrypted at rest</span><span><Users size={16}/> Permission-based access</span><span><Activity size={16}/> Recorded activity</span></div>
        </div>
      </section>
      <section className="sd-auth-form-side">
        <div className="sd-auth-form-wrap">
          <div className="sd-form-top"><span>YOUR WORKSPACE</span><span>01 / 02</span></div>
          <h2>{register?'A secure start.':'Welcome back.'}</h2>
          <p className="sd-form-intro">{register?'Create an account to get started.':'Sign in to access your documents.'}</p>
          <div className="sd-auth-switch" role="tablist" aria-label="Account access">
            <button type="button" role="tab" aria-selected={!register} className={!register?'selected':''} onClick={()=>switchMode('login')}>Sign in</button>
            <button type="button" role="tab" aria-selected={register} className={register?'selected':''} onClick={()=>switchMode('register')}>Create account</button>
          </div>
          <form className="sd-login-form" onSubmit={submit}>
            {register&&<label className="sd-field">Full name<input value={form.full_name} onChange={e=>change('full_name',e.target.value)} autoComplete="name" required minLength={2} placeholder="Your full name"/></label>}
            <label className="sd-field">Email address<input type="email" value={form.email} onChange={e=>change('email',e.target.value)} autoComplete="email" required placeholder="name@example.com"/></label>
            <label className="sd-field">Password<div className="sd-password"><input type={visible?'text':'password'} value={form.password} onChange={e=>change('password',e.target.value)} autoComplete={register?'new-password':'current-password'} minLength={register?12:1} required placeholder={register?'At least 12 characters':'Enter your password'}/><button type="button" onClick={()=>setVisible(v=>!v)} aria-label={visible?'Hide password':'Show password'}>{visible?'Hide':'Show'}</button></div></label>
            {register&&<p className="sd-password-hint">Use at least 12 characters for your password.</p>}
            {error&&<div className="sd-form-error" role="alert"><AlertCircle size={17}/>{error}</div>}
            {notice&&<div className="sd-form-success" role="status"><CheckCircle2 size={17}/>{notice}</div>}
            <button className="sd-auth-submit" disabled={busy} type="submit"><span>{busy?'Please wait...':register?'Create account':'Continue to workspace'}</span><ArrowUpRight size={19}/></button>
          </form>
          <p className="sd-auth-assurance"><LockKeyhole size={14}/> Secure, private access to your files.</p>
        </div>
        <div className="sd-auth-copyright"><span>© {new Date().getFullYear()} SentinelDocs</span><span>Private by design.</span></div>
      </section>
    </div>
  </div>
}

function ShareModal({doc,close,flash,refresh}){const[email,setEmail]=useState(''),[role,setRole]=useState('viewer'),[shares,setShares]=useState([]),[busy,setBusy]=useState(false);const load=()=>request(`/documents/${doc.id}/shares`).then(setShares).catch(e=>flash(e.message));useEffect(()=>{load()},[doc.id]);const add=async(e)=>{e.preventDefault();setBusy(true);try{await request(`/documents/${doc.id}/shares`,{method:'POST',body:JSON.stringify({email,role})});setEmail('');flash('Access permission updated');await load();await refresh()}catch(e){flash(e.message)}finally{setBusy(false)}};const revoke=async(s)=>{try{await request(`/documents/${doc.id}/shares/${s.user_id}`,{method:'DELETE'});flash('Access revoked');await load();await refresh()}catch(e){flash(e.message)}};return <div className="modal-backdrop" onMouseDown={close}><div className="modal" onMouseDown={e=>e.stopPropagation()}><div className="modal-header"><div><h2>Share document</h2><p>{doc.filename}</p></div><button onClick={close}><X size={20}/></button></div><form onSubmit={add}><label>Recipient email<input type="email" required placeholder="colleague@example.com" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Permission<select value={role} onChange={e=>setRole(e.target.value)}><option value="viewer">Viewer — download and verify</option><option value="editor">Editor — download and replace content</option></select></label><button className="primary" disabled={busy}><Share2 size={16}/> {busy?'Saving...':'Grant access'}</button></form><div className="share-divider"/><h3>People with access</h3>{shares.length?shares.map(s=><div className="share-person" key={s.user_id}><div className="avatar">{s.full_name[0]}</div><div><strong>{s.full_name}</strong><small>{s.email}</small></div><span className="role">{s.role}</span><button title="Revoke access" onClick={()=>revoke(s)}><X size={18}/></button></div>):<p className="no-shares">Not shared with anyone yet.</p>}<div className="modal-tip"><LockKeyhole size={16}/> Only registered users can access shared files. Revocation blocks future downloads.</div></div></div>}
export default App;
 