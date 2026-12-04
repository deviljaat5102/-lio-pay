import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { ShieldCheck, Users, ClipboardList, LogOut, RefreshCw, UploadCloud, CheckCircle2, XCircle, Search, Eye, WalletCards } from 'lucide-react';
import './style.css';

const supabase = createClient(import.meta.env.VITE_SUPABASE_URL || '', import.meta.env.VITE_SUPABASE_ANON_KEY || '');
const moneyDate = (value) => new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [users, setUsers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [selectedUser, setSelectedUser] = useState('');
  const [utr, setUtr] = useState('');
  const [amount, setAmount] = useState('');
  const [balances, setBalances] = useState({});
  const [screenshot, setScreenshot] = useState(null);
  const [bankDetails,setBankDetails]=useState({account_name:'',account_number:'',bank_name:'',ifsc_code:'',upi_id:''});
  const [userProofFiles,setUserProofFiles]=useState({});
  const [userProofUtrs,setUserProofUtrs]=useState({});
  const [tab, setTab] = useState('overview');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [signedImages, setSignedImages] = useState({});
  const [authUsers, setAuthUsers] = useState({});
  const [newUser, setNewUser] = useState({full_name:'',email:'',password:''});
  const [appealFiles, setAppealFiles] = useState({});
  const [appealNotes, setAppealNotes] = useState({});
  const [payins,setPayins]=useState([]);
  const [payinFiles,setPayinFiles]=useState({});
  const [payinUtrs,setPayinUtrs]=useState({});
  const [payinImages,setPayinImages]=useState({});
  const [payinForm,setPayinForm]=useState({user_id:'',amount:'',account_name:'',account_number:'',bank_name:'',ifsc_code:'',upi_id:''});
  const [confirmRows,setConfirmRows]=useState([]);
  const [confirmForm,setConfirmForm]=useState({user_id:'',amount:'',utr:''});
  const [confirmFile,setConfirmFile]=useState(null);
  const [confirmImages,setConfirmImages]=useState({});


  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user) { setProfile(null); return; }
    loadProfile();
  }, [session?.user?.id]);

  async function loadProfile() {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', session.user.id).single();
    if (error) setMessage(error.message); else setProfile(data);
  }

  useEffect(() => {
    if (profile?.role === 'admin') { refreshAdmin(); refreshPayins(); refreshConfirmations(); }
    if (profile?.role === 'user') { refreshPayments(); refreshPayins(); refreshConfirmations(); }
  }, [profile?.id, profile?.role]);

  async function refreshPayments() {
    const { data, error } = await supabase.from('payment_requests').select('*').order('created_at', { ascending: false });
    if (error) return setMessage(error.message);
    setPayments(data || []);
    const bal = await supabase.from('user_balances').select('*').eq('user_id', session.user.id).maybeSingle();
    if (!bal.error) setBalances(bal.data ? { [session.user.id]: bal.data } : {});
    await loadImages(data || []);
  }

  async function refreshAdmin() {
    const [u, p] = await Promise.all([
      supabase.from('profiles').select('id,user_code,full_name,role,is_active,created_at').order('created_at', { ascending: false }),
      supabase.from('payment_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('user_balances').select('*')
    ]);
    if (u.error) setMessage(u.error.message); else setUsers(u.data || []);
    const {data: authList, error: authListError} = await supabase.functions.invoke('admin-user-management',{body:{action:'list'}});
    if (!authListError && authList?.users) setAuthUsers(Object.fromEntries(authList.users.map(x=>[x.id,x])));
    else if (authListError) setMessage('Could not load user emails: '+authListError.message);
    const bal = await supabase.from('user_balances').select('*');
    if (!bal.error) setBalances(Object.fromEntries((bal.data||[]).map(x=>[x.user_id,x])));
    if (p.error) setMessage(p.error.message); else { setPayments(p.data || []); await loadImages(p.data || []); }
  }

  async function refreshPayins() {
    const {data,error}=await supabase.from('payin_requests').select('*').order('created_at',{ascending:false});
    if(error){setMessage(error.message);return;}
    setPayins(data||[]);
    const entries=await Promise.all((data||[]).filter(x=>x.screenshot_path).map(async x=>{const {data:img}=await supabase.storage.from('payment-screenshots').createSignedUrl(x.screenshot_path,900);return [x.id,img?.signedUrl||''];}));
    setPayinImages(Object.fromEntries(entries));
  }

  async function refreshConfirmations(){
    const {data,error}=await supabase.from('order_confirmation_requests').select('*').order('created_at',{ascending:false});
    if(error){setMessage(error.message);return;}
    setConfirmRows(data||[]);
    const pairs=await Promise.all((data||[]).map(async row=>{const {data:img}=await supabase.storage.from('payment-screenshots').createSignedUrl(row.screenshot_path,900);return [row.id,img?.signedUrl||''];}));
    setConfirmImages(Object.fromEntries(pairs));
  }
  async function createConfirmation(event){
    event.preventDefault();setBusy(true);setMessage('');
    try{
      if(!confirmForm.user_id||!confirmForm.amount||Number(confirmForm.amount)<=0||!confirmForm.utr.trim()||!confirmFile) throw new Error('User, valid amount, UTR and screenshot are required.');
      if(!['image/jpeg','image/png','image/webp'].includes(confirmFile.type)||confirmFile.size>10*1024*1024) throw new Error('Upload JPG, PNG or WebP up to 10 MB.');
      const ext=confirmFile.name.split('.').pop().toLowerCase(),path=session.user.id+'/order-confirmations/'+crypto.randomUUID()+'.'+ext;
      const {error:up}=await supabase.storage.from('payment-screenshots').upload(path,confirmFile,{contentType:confirmFile.type,upsert:false});if(up)throw up;
      const {error}=await supabase.from('order_confirmation_requests').insert({user_id:confirmForm.user_id,created_by:session.user.id,amount:Number(confirmForm.amount),utr_number:confirmForm.utr.trim(),screenshot_path:path});
      if(error){await supabase.storage.from('payment-screenshots').remove([path]);throw error;}
      setConfirmForm({user_id:'',amount:'',utr:''});setConfirmFile(null);setMessage('Confirmation request sent.');await refreshConfirmations();
    }catch(e){setMessage(e.message)}finally{setBusy(false)}
  }
  async function respondConfirmation(row,decision){
    if(!window.confirm('Are you sure you want to '+decision+' this confirmation?'))return;
    setBusy(true);setMessage('');
    const {error}=await supabase.rpc('respond_to_order_confirmation',{p_request_id:row.id,p_decision:decision});
    if(error)setMessage(error.message);else setMessage('Confirmation response submitted.');
    await refreshConfirmations();setBusy(false);
  }

  async function createPayin(event){
    event.preventDefault();setBusy(true);setMessage('');
    try{
      const p=payinForm;
      if(!p.user_id||!p.amount||Number(p.amount)<=0||!p.account_name.trim()||!p.account_number.trim()||!p.bank_name.trim()||!p.ifsc_code.trim()) throw new Error('User, amount and all bank details are required.');
      const {error}=await supabase.from('payin_requests').insert({user_id:p.user_id,created_by:session.user.id,amount:Number(p.amount),bank_account_name:p.account_name.trim(),bank_account_number:p.account_number.trim(),bank_name:p.bank_name.trim(),ifsc_code:p.ifsc_code.trim().toUpperCase(),upi_id:p.upi_id.trim()||null});
      if(error)throw error;
      setPayinForm({user_id:'',amount:'',account_name:'',account_number:'',bank_name:'',ifsc_code:'',upi_id:''});setMessage('Payin details assigned to user.');await refreshPayins();
    }catch(e){setMessage(e.message)}finally{setBusy(false)}
  }

  async function submitPayin(row){
    const file=payinFiles[row.id];if(!file)return setMessage('Choose payment screenshot.');
    if(!payinUtrs[row.id]?.trim())return setMessage('Enter UTR number.');
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)return setMessage('Upload JPG, PNG or WebP up to 10 MB.');
    setBusy(true);setMessage('');
    try{const ext=file.name.split('.').pop().toLowerCase();const path=session.user.id+'/payments/'+crypto.randomUUID()+'.'+ext;const {error:up}=await supabase.storage.from('payment-screenshots').upload(path,file,{contentType:file.type,upsert:false});if(up)throw up;const {error}=await supabase.rpc('submit_payin_proof',{p_payin_id:row.id,p_utr:payinUtrs[row.id],p_screenshot_path:path});if(error){await supabase.storage.from('payment-screenshots').remove([path]);throw error;}setMessage('Payin proof submitted to Admin.');await refreshPayins();}catch(e){setMessage(e.message)}finally{setBusy(false)}
  }

  async function reviewPayin(row,decision){
    const note=window.prompt('Optional note for user:')||'';setBusy(true);setMessage('');const {error}=await supabase.rpc('admin_review_payin',{p_payin_id:row.id,p_decision:decision,p_note:note});if(error)setMessage(error.message);else setMessage('Payin '+decision+'.');await refreshPayins();setBusy(false);
  }

  async function loadImages(rows) {
    const pairs = await Promise.all(rows.map(async (row) => {
      const pairsForRow = [];
      if (row.screenshot_path) { const { data } = await supabase.storage.from('payment-screenshots').createSignedUrl(row.screenshot_path, 900); pairsForRow.push([row.id, data?.signedUrl || '']); }
      if (row.appeal_screenshot_path) { const { data } = await supabase.storage.from('payment-screenshots').createSignedUrl(row.appeal_screenshot_path, 900); pairsForRow.push([row.id + ':appeal', data?.signedUrl || '']); }
      if (row.user_payment_screenshot_path) { const { data } = await supabase.storage.from('payment-screenshots').createSignedUrl(row.user_payment_screenshot_path,900); pairsForRow.push([row.id+':userproof',data?.signedUrl||'']); }
      return pairsForRow;
    }));
    setSignedImages(Object.fromEntries(pairs.flat()));
  }

  async function authenticate(event) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) throw new Error('App configuration missing. Add Supabase environment variables in Vercel.');
      if (mode === 'signup') throw new Error('Account creation is available only through the Admin panel.');
      else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (e) { setMessage(e.message); } finally { setBusy(false); }
  }

  async function createPayment(event) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      if (!selectedUser || !amount || Number(amount)<=0 || !bankDetails.account_name.trim() || !bankDetails.account_number.trim() || !bankDetails.bank_name.trim() || !bankDetails.ifsc_code.trim()) throw new Error('Select a user, enter amount and complete bank account details.');
      const { error } = await supabase.from('payment_requests').insert({ user_id: selectedUser, created_by: session.user.id, amount: Number(amount), bank_account_name:bankDetails.account_name.trim(), bank_account_number:bankDetails.account_number.trim(), bank_name:bankDetails.bank_name.trim(), ifsc_code:bankDetails.ifsc_code.trim().toUpperCase(), upi_id:bankDetails.upi_id.trim()||null });
      if (error) throw error;
      setAmount(''); setSelectedUser(''); setBankDetails({account_name:'',account_number:'',bank_name:'',ifsc_code:'',upi_id:''}); setMessage('Payment details assigned to user successfully.'); await refreshAdmin();
    } catch (e) { setMessage(e.message); } finally { setBusy(false); }
  }

  async function reviewUserProof(row,decision) { setBusy(true); setMessage(''); const {error}=await supabase.rpc('admin_review_user_payment_proof',{p_request_id:row.id,p_decision:decision}); if(error)setMessage(error.message); else setMessage('User payment proof '+decision+'.'); await refreshAdmin(); setBusy(false); }

  async function submitUserProof(row) { const file=userProofFiles[row.id]; if(!file)return setMessage('Choose payment screenshot first.'); if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)return setMessage('Upload JPG, PNG or WebP up to 10 MB.'); setBusy(true);setMessage('');try{const ext=file.name.split('.').pop().toLowerCase();const path=session.user.id+'/payments/'+crypto.randomUUID()+'.'+ext;const {error:upErr}=await supabase.storage.from('payment-screenshots').upload(path,file,{contentType:file.type,upsert:false});if(upErr)throw upErr;const {error}=await supabase.rpc('submit_assigned_payment_proof',{p_request_id:row.id,p_screenshot_path:path,p_utr:userProofUtrs[row.id]||null});if(error){await supabase.storage.from('payment-screenshots').remove([path]);throw error;}setMessage('Payment screenshot submitted to Admin.');await refreshPayments();}catch(e){setMessage(e.message)}finally{setBusy(false)} }

  async function decide(row, decision) {
    if (!window.confirm('Confirm ' + decision.toUpperCase() + ' for UTR ' + row.utr_number + '?')) return;
    setBusy(true); setMessage('');
    const { error } = await supabase.rpc('respond_to_payment', { p_request_id: row.id, p_decision: decision });
    if (error) setMessage(error.message); else setMessage('Your response has been saved.');
    await refreshPayments(); setBusy(false);
  }

  async function submitAppeal(row) {
    const file = appealFiles[row.id];
    if (!file) return setMessage('Please choose your payment-not-received screenshot.');
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) return setMessage('Upload JPG, PNG or WebP image up to 10 MB.');
    setBusy(true); setMessage('');
    try {
      const ext = file.name.split('.').pop().toLowerCase();
      const path = session.user.id + '/appeals/' + crypto.randomUUID() + '.' + ext;
      const { error: uploadError } = await supabase.storage.from('payment-screenshots').upload(path,file,{contentType:file.type,upsert:false});
      if (uploadError) throw uploadError;
      const { error } = await supabase.rpc('submit_payment_appeal',{p_request_id:row.id,p_screenshot_path:path,p_note:appealNotes[row.id]||null});
      if (error) { await supabase.storage.from('payment-screenshots').remove([path]); throw error; }
      setAppealFiles(prev=>({...prev,[row.id]:null}));
      setAppealNotes(prev=>({...prev,[row.id]:''}));
      setMessage('Your payment-not-received screenshot has been sent to Admin.');
      await refreshPayments();
    } catch(e) { setMessage(e.message); } finally { setBusy(false); }
  }

  async function closeAppeal(row) {
    if (!window.confirm('Close this payment dispute? It will disappear from the customer portal.')) return;
    setBusy(true); setMessage('');
    const {error}=await supabase.rpc('close_payment_appeal',{p_request_id:row.id});
    if(error) setMessage(error.message);
    else { setMessage('Dispute closed. It will no longer appear to the customer.'); await refreshAdmin(); }
    setBusy(false);
  }

  async function toggleUser(user) {
    const { error } = await supabase.from('profiles').update({ is_active: !user.is_active }).eq('id', user.id);
    if (error) setMessage(error.message); else { setMessage('User status updated.'); await refreshAdmin(); }
  }

  const filtered = useMemo(() => payments.filter(p => (filter === 'all' || p.status === filter) && ((p.utr_number || '').toLowerCase().includes(search.toLowerCase()) || (users.find(u => u.id === p.user_id)?.user_code || '').toLowerCase().includes(search.toLowerCase()))), [payments, filter, search, users]);
  const totals = useMemo(() => ({ approved: Object.values(balances).reduce((s,b)=>s+Number(b.approved_amount||0),0), rejected: Object.values(balances).reduce((s,b)=>s+Number(b.rejected_amount||0),0) }), [balances]);
  const myBalance = balances[profile?.id] || {};
  const counts = useMemo(() => ({ pending: payments.filter(p => p.status === 'pending').length, accepted: payments.filter(p => p.status === 'accepted').length, rejected: payments.filter(p => p.status === 'rejected').length }), [payments]);

  if (!session) return <div className="auth-wrap"><div className="auth-card"><div className="brand"><span className="mark">N</span><b>NEXA PAY</b></div><span className="eyebrow">SECURE PAYMENT PORTAL</span><h1>Welcome back</h1><p className="muted">Sign in to view your assigned payment details.</p><form onSubmit={authenticate} className="stack"><label>Email address<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com"/></label><label>Password<input required type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your password"/></label><button className="primary" disabled={busy}>{busy ? 'Please wait…' : 'Sign in'}</button></form>{message && <p className="notice">{message}</p>}</div></div>;

  if (!profile) return <div className="loading">Loading your NEXA PAY profile…</div>;
  if (!profile.is_active) return <div className="loading"><h2>Account disabled</h2><button onClick={()=>supabase.auth.signOut()}>Sign out</button></div>;

  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><span className="mark">N</span><b>NEXA PAY</b></div><div className="role-label">{profile.role === 'admin' ? 'ADMIN CONSOLE' : 'CUSTOMER PORTAL'}</div><nav>
      <button className={tab==='overview'?'nav-active':''} onClick={()=>setTab('overview')}><ClipboardList/>Overview</button>
      {profile.role==='admin' && <button className={tab==='users'?'nav-active':''} onClick={()=>setTab('users')}><Users/>Users</button>}
      <button className={tab==='payments'?'nav-active':''} onClick={()=>setTab('payments')}><ClipboardList/>Orders</button>
      <button className={tab==='payin'?'nav-active':''} onClick={()=>setTab('payin')}><WalletCards/>Payin</button>
    </nav><div className="sidebar-bottom"><div className="avatar">{(profile.full_name||'U').slice(0,1).toUpperCase()}</div><div className="who"><b>{profile.full_name || 'NEXA PAY User'}</b><small>{profile.user_code}</small></div><button className="logout" title="Sign out" onClick={()=>supabase.auth.signOut()}><LogOut size={18}/></button></div></aside>
    <main className="main-area"><header className="topbar"><div><span className="eyebrow">{profile.role==='admin'?'ADMINISTRATION':'YOUR ACCOUNT'}</span><h1>{tab==='users'?'User management':tab==='payments'?'Orders':tab==='payin'?'Payin':'Overview'}</h1></div><button className="refresh" onClick={()=>profile.role==='admin'?(refreshAdmin(),refreshConfirmations(),refreshPayins()): (refreshPayments(),refreshConfirmations(),refreshPayins())}><RefreshCw size={16}/> Refresh</button></header>
      {message && <div className="notice">{message}<button onClick={()=>setMessage('')}>×</button></div>}
      {tab==='overview' && <><div className="welcome"><div><span className="eyebrow">NEXA PAY DASHBOARD</span><h2>{profile.role==='admin'?'Manage payment assignments':'Welcome, '+(profile.full_name||'User')}</h2><p>{profile.role==='admin'?'Assign UTR details and review customer responses.':'Your unique account ID and payment request status at a glance.'}</p></div><ShieldCheck size={58}/></div><div className="stats"><article><small>Approved balance</small><b className="green-text">₹{profile.role==='admin'?totals.approved.toFixed(2):Number(myBalance.approved_amount||0).toFixed(2)}</b></article><article><small>Rejected balance</small><b className="red-text">₹{profile.role==='admin'?totals.rejected.toFixed(2):Number(myBalance.rejected_amount||0).toFixed(2)}</b></article><article><small>Total requests</small><b>{payments.length}</b></article><article><small>Pending</small><b className="amber-text">{counts.pending}</b></article><article><small>Accepted</small><b className="green-text">{counts.accepted}</b></article><article><small>Rejected</small><b className="red-text">{counts.rejected}</b></article></div>

      <section className="panel"><div className="panel-heading"><div><h3>{profile.role==='admin'?'Latest payment responses':'Your payment requests'}</h3><p>Latest updates from your payment activity.</p></div><button className="link-button" onClick={()=>setTab('payments')}>View all</button></div><PaymentList rows={payments.slice(0,5)} users={users} images={signedImages} admin={profile.role==='admin'} onReviewUserProof={reviewUserProof} onSubmitUserProof={submitUserProof} userProofFiles={userProofFiles} setUserProofFiles={setUserProofFiles} userProofUtrs={userProofUtrs} setUserProofUtrs={setUserProofUtrs} busy={busy} onDecide={decide} onAppeal={submitAppeal} onCloseAppeal={closeAppeal} appealFiles={appealFiles} setAppealFiles={setAppealFiles} appealNotes={appealNotes} setAppealNotes={setAppealNotes}/></section></>}
      {tab==='users' && profile.role==='admin' && <><section className="panel"><div className="panel-heading"><div><h3>Order confirmation summary</h3><p>Amounts users have confirmed or rejected from the Admin confirmation requests.</p></div><button className="refresh" onClick={refreshConfirmations}><RefreshCw size={15}/> Refresh</button></div><div className="stats"><article><small>Total confirmation requests</small><b>{confirmRows.length}</b></article><article><small>Confirmed count</small><b className="green-text">{confirmRows.filter(x=>x.status==='confirmed').length}</b></article><article><small>Confirmed amount</small><b className="green-text">₹{confirmRows.filter(x=>x.status==='confirmed').reduce((n,x)=>n+Number(x.amount||0),0).toFixed(2)}</b></article><article><small>Rejected count</small><b className="red-text">{confirmRows.filter(x=>x.status==='rejected').length}</b></article><article><small>Rejected amount</small><b className="red-text">₹{confirmRows.filter(x=>x.status==='rejected').reduce((n,x)=>n+Number(x.amount||0),0).toFixed(2)}</b></article><article><small>Pending count</small><b className="amber-text">{confirmRows.filter(x=>x.status==='pending').length}</b></article></div><div className="table-wrap"><table><thead><tr><th>User</th><th>Confirmed</th><th>Confirmed amount</th><th>Rejected</th><th>Rejected amount</th></tr></thead><tbody>{users.filter(u=>u.role==='user').map(u=>{const own=confirmRows.filter(x=>x.user_id===u.id);const confirmed=own.filter(x=>x.status==='confirmed'),rejected=own.filter(x=>x.status==='rejected');return <tr key={u.id}><td><b>{u.full_name||u.user_code}</b><br/><small>{u.user_code}</small></td><td>{confirmed.length}</td><td className="green-text">₹{confirmed.reduce((n,x)=>n+Number(x.amount||0),0).toFixed(2)}</td><td>{rejected.length}</td><td className="red-text">₹{rejected.reduce((n,x)=>n+Number(x.amount||0),0).toFixed(2)}</td></tr>})}</tbody></table></div></section><section className="panel"><div className="panel-heading"><div><h3>User balance overview</h3><p>Per-user Orders totals: pending/available, accepted and rejected amounts.</p></div></div><div className="table-wrap"><table><thead><tr><th>User</th><th>Total assigned</th><th>Available / pending</th><th>Accepted</th><th>Rejected</th></tr></thead><tbody>{users.filter(u=>u.role==='user').map(u=>{const own=payments.filter(p=>p.user_id===u.id);const sum=(status)=>own.filter(p=>p.status===status).reduce((n,p)=>n+Number(p.amount||0),0);const accepted=sum('accepted'),rejected=sum('rejected'),available=sum('pending'),total=accepted+rejected+available;return <tr key={u.id}><td><b>{u.full_name||u.user_code}</b><br/><small>{u.user_code}</small></td><td>₹{total.toFixed(2)}</td><td className="amber-text">₹{available.toFixed(2)}</td><td className="green-text">₹{accepted.toFixed(2)}</td><td className="red-text">₹{rejected.toFixed(2)}</td></tr>})}</tbody></table></div></section><section className="panel"><div className="panel-heading"><div><h3>Create new user</h3><p>Create a customer account directly. Email confirmation is completed automatically.</p></div></div><form className="assign-grid" onSubmit={async e=>{e.preventDefault();setBusy(true);setMessage('');const {data,error}=await supabase.functions.invoke('admin-user-management',{body:{action:'create',...newUser}});if(error||data?.error)setMessage(data?.error||error.message);else{setMessage('User account created: '+data.user.email);setNewUser({full_name:'',email:'',password:''});await refreshAdmin();}setBusy(false);}}><label>Full name<input required value={newUser.full_name} onChange={e=>setNewUser({...newUser,full_name:e.target.value})} placeholder="Customer full name"/></label><label>Email address<input required type="email" value={newUser.email} onChange={e=>setNewUser({...newUser,email:e.target.value})} placeholder="customer@example.com"/></label><label>Temporary password<input required minLength="8" type="text" value={newUser.password} onChange={e=>setNewUser({...newUser,password:e.target.value})} placeholder="At least 8 characters"/></label><button className="primary" disabled={busy}>{busy?'Creating…':'Create user account'}</button></form></section><section className="panel"><div className="panel-heading"><div><h3>Registered users</h3><p>Unique IDs are generated automatically when users register.</p></div><span className="count-pill">{users.length} accounts</span></div><div className="table-wrap"><table><thead><tr><th>Unique ID</th><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Action</th></tr></thead><tbody>{users.map(u=><tr key={u.id}><td><b>{u.user_code}</b></td><td>{u.full_name||'—'}</td><td>{authUsers[u.id]?.email||'—'}</td><td>{u.role}</td><td><span className={'status '+(u.is_active?'accepted':'rejected')}>{u.is_active?'Active':'Disabled'}</span></td><td><button className="small-button" onClick={()=>toggleUser(u)}>{u.is_active?'Disable':'Enable'}</button> <button className="small-button reset-button" onClick={async()=>{if(!window.confirm('Reset approved and rejected totals for '+(u.full_name||u.user_code)+' to ₹0?'))return;const {error}=await supabase.rpc('admin_reset_user_balance',{p_user_id:u.id});if(error)setMessage(error.message);else{setMessage('User balance totals reset to ₹0.');await refreshAdmin();}}}>Reset balance</button></td></tr>)}</tbody></table></div></section></>}
      {tab==='payin' && <>{profile.role==='admin' && <section className="panel"><div className="panel-heading"><div><h3>Assign Payin bank details</h3><p>This is a separate Payin workflow. It does not change Orders.</p></div></div><form className="assign-grid payin-grid" onSubmit={createPayin}><label>Select user<select required value={payinForm.user_id} onChange={e=>setPayinForm({...payinForm,user_id:e.target.value})}><option value="">Choose user…</option>{users.filter(u=>u.role==='user'&&u.is_active).map(u=><option key={u.id} value={u.id}>{u.user_code} — {u.full_name}</option>)}</select></label><label>Amount (₹)<input required type="number" min="0.01" step="0.01" value={payinForm.amount} onChange={e=>setPayinForm({...payinForm,amount:e.target.value})}/></label><label>Account holder<input required value={payinForm.account_name} onChange={e=>setPayinForm({...payinForm,account_name:e.target.value})}/></label><label>Bank name<input required value={payinForm.bank_name} onChange={e=>setPayinForm({...payinForm,bank_name:e.target.value})}/></label><label>Account number<input required value={payinForm.account_number} onChange={e=>setPayinForm({...payinForm,account_number:e.target.value})}/></label><label>IFSC code<input required value={payinForm.ifsc_code} onChange={e=>setPayinForm({...payinForm,ifsc_code:e.target.value})}/></label><label>UPI ID (optional)<input value={payinForm.upi_id} onChange={e=>setPayinForm({...payinForm,upi_id:e.target.value})}/></label><button className="primary" disabled={busy}>Assign Payin</button></form></section>}<section className="panel"><div className="panel-heading"><div><h3>{profile.role==='admin'?'Payin submissions':'My Payin requests'}</h3><p>Bank details, user UTR and screenshot; Admin approves or rejects here.</p></div><button className="refresh" onClick={refreshPayins}><RefreshCw size={15}/> Refresh</button></div><PayinList rows={payins} admin={profile.role==='admin'} images={payinImages} files={payinFiles} setFiles={setPayinFiles} utrs={payinUtrs} setUtrs={setPayinUtrs} busy={busy} onSubmit={submitPayin} onReview={reviewPayin}/></section></>}
      {tab==='payments' && <>
              {profile.role==='admin' && <section className="panel"><div className="panel-heading"><div><h3>Assign payment details</h3><p>Assign bank / UPI details and the amount for the customer to pay.</p></div></div><form className="assign-grid" onSubmit={createPayment}><label>Select user<select required value={selectedUser} onChange={e=>setSelectedUser(e.target.value)}><option value="">Choose a user…</option>{users.filter(u=>u.role==='user'&&u.is_active).map(u=><option key={u.id} value={u.id}>{u.user_code} — {u.full_name}</option>)}</select></label><label>Amount (₹)<input required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Enter amount"/></label><label>Account holder name<input required value={bankDetails.account_name} onChange={e=>setBankDetails({...bankDetails,account_name:e.target.value})}/></label><label>Bank name<input required value={bankDetails.bank_name} onChange={e=>setBankDetails({...bankDetails,bank_name:e.target.value})}/></label><label>Account number<input required value={bankDetails.account_number} onChange={e=>setBankDetails({...bankDetails,account_number:e.target.value})}/></label><label>IFSC code<input required value={bankDetails.ifsc_code} onChange={e=>setBankDetails({...bankDetails,ifsc_code:e.target.value})}/></label><label>UPI ID (optional)<input value={bankDetails.upi_id} onChange={e=>setBankDetails({...bankDetails,upi_id:e.target.value})}/></label><button className="primary" disabled={busy}>Assign to user</button></form></section>}
        {profile.role==='admin' && <section className="panel"><div className="panel-heading"><div><h3>Send Confirmation Request</h3><p>Assign amount, UTR and screenshot for the user to Confirm or Reject.</p></div></div><form className="assign-grid" onSubmit={createConfirmation}><label>Select user<select required value={confirmForm.user_id} onChange={e=>setConfirmForm({...confirmForm,user_id:e.target.value})}><option value="">Choose a user…</option>{users.filter(u=>u.role==='user'&&u.is_active).map(u=><option key={u.id} value={u.id}>{u.user_code} — {u.full_name}</option>)}</select></label><label>Amount (₹)<input required type="number" min="0.01" step="0.01" value={confirmForm.amount} onChange={e=>setConfirmForm({...confirmForm,amount:e.target.value})}/></label><label>UTR number<input required value={confirmForm.utr} onChange={e=>setConfirmForm({...confirmForm,utr:e.target.value})}/></label><label>Screenshot<input required type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setConfirmFile(e.target.files?.[0]||null)}/></label><button className="primary" disabled={busy}>Send Confirmation Request</button></form></section>}
        <section className="panel"><div className="panel-heading"><div><h3>Confirmation Requests</h3><p>Users can Confirm or Reject the amount, UTR and screenshot.</p></div><button className="refresh" onClick={refreshConfirmations}><RefreshCw size={15}/> Refresh</button></div><ConfirmationList rows={confirmRows} users={users} admin={profile.role==='admin'} images={confirmImages} busy={busy} onRespond={respondConfirmation}/></section>
        <section className="panel"><div className="panel-heading"><div><h3>{profile.role==='admin'?'Orders':'My Orders'}</h3><p>Original accept / reject and dispute workflow.</p></div></div><div className="filters"><div className="searchbox"><Search size={16}/><input placeholder="Search UTR or user ID" value={search} onChange={e=>setSearch(e.target.value)}/></div><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All statuses</option><option value="pending">Pending</option><option value="accepted">Accepted</option><option value="rejected">Rejected</option></select></div><PaymentList rows={filtered} users={users} images={signedImages} admin={profile.role==='admin'} onReviewUserProof={reviewUserProof} onSubmitUserProof={submitUserProof} userProofFiles={userProofFiles} setUserProofFiles={setUserProofFiles} userProofUtrs={userProofUtrs} setUserProofUtrs={setUserProofUtrs} busy={busy} onDecide={decide} onAppeal={submitAppeal} onCloseAppeal={closeAppeal} appealFiles={appealFiles} setAppealFiles={setAppealFiles} appealNotes={appealNotes} setAppealNotes={setAppealNotes}/></section>
      </>}
      <footer>© 2026 NEXA PAY · Independent payment request management portal</footer>
    </main>
  </div>;
}


function ConfirmationList({rows,users,admin,images,busy,onRespond}){
 if(!rows.length)return <div className="empty">No confirmation requests yet.</div>;
 return <div className="payment-list">{rows.map(row=><article className="payment-card" key={row.id}>
  <div className="payment-top"><div><small>{admin?(users.find(u=>u.id===row.user_id)?.user_code||'USER'):'ORDER CONFIRMATION'}</small><h4>Amount: ₹{Number(row.amount||0).toFixed(2)}</h4><p>UTR: {row.utr_number}</p><small>{moneyDate(row.created_at)}</small></div><span className={'status '+(row.status==='confirmed'?'accepted':row.status==='rejected'?'rejected':'pending')}>{row.status}</span></div>
  {images[row.id]&&<a href={images[row.id]} target="_blank" rel="noreferrer"><img className="receipt" src={images[row.id]} alt="Confirmation screenshot"/><span className="image-hint">View screenshot</span></a>}
  {!admin&&row.status==='pending'&&<div className="decision"><button className="accept" disabled={busy} onClick={()=>onRespond(row,'confirmed')}>Confirm</button><button className="reject" disabled={busy} onClick={()=>onRespond(row,'rejected')}>Reject</button></div>}
 </article>)}</div>;
}

function PayinList({rows,admin,images,files,setFiles,utrs,setUtrs,busy,onSubmit,onReview}){
 if(!rows.length)return <div className="empty">No Payin requests yet.</div>;
 return <div className="payment-list">{rows.map(row=><article className="payment-card" key={row.id}>
  <div className="payment-top"><div><small>{admin?'CUSTOMER PAYIN':'PAYIN REQUEST'}</small><h4>Amount: ₹{Number(row.amount||0).toFixed(2)}</h4><small>{moneyDate(row.created_at)}</small></div><span className={'status '+row.status}>{row.status}</span></div>
  <div className="bank-details"><b>Bank transfer details</b><p>Account holder: {row.bank_account_name}</p><p>Bank: {row.bank_name}</p><p>Account number: {row.bank_account_number}</p><p>IFSC: {row.ifsc_code}</p>{row.upi_id&&<p>UPI ID: {row.upi_id}</p>}</div>
  {!admin&&row.status==='pending'&&!row.submitted_at&&<form className="appeal-form" onSubmit={e=>{e.preventDefault();onSubmit(row)}}><b>Submit Payin proof</b><label>UTR number<input required value={utrs[row.id]||''} onChange={e=>setUtrs(v=>({...v,[row.id]:e.target.value}))} placeholder="Enter UTR / reference number"/></label><label>Payment screenshot<input required type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setFiles(v=>({...v,[row.id]:e.target.files?.[0]||null}))}/></label><button className="primary" disabled={busy||!files[row.id]}>Submit Payin</button></form>}
  {row.submitted_at&&<div className="appeal-preview"><b>Customer payment proof</b><p>UTR: {row.utr_number}</p>{images[row.id]&&<a href={images[row.id]} target="_blank" rel="noreferrer"><img className="receipt" src={images[row.id]} alt="Payin screenshot"/><span className="image-hint">View Payin screenshot</span></a>}</div>}
  {row.admin_note&&<p className="muted">Admin note: {row.admin_note}</p>}
  {admin&&row.submitted_at&&row.status==='pending'&&<div className="decision"><button className="accept" disabled={busy} onClick={()=>onReview(row,'accepted')}>Approve Payin</button><button className="reject" disabled={busy} onClick={()=>onReview(row,'rejected')}>Reject Payin</button></div>}
 </article>)}</div>;
}

function PaymentList({rows,users,images,admin,onReviewUserProof,onSubmitUserProof,userProofFiles,setUserProofFiles,userProofUtrs,setUserProofUtrs,busy,onDecide,onAppeal,onCloseAppeal,appealFiles,setAppealFiles,appealNotes,setAppealNotes}) {
  if (!rows.length) return <div className="empty">No payment requests yet.</div>;
  return <div className="payment-list">{rows.map(row=><article className="payment-card" key={row.id}><div className="payment-top"><div><small>{admin ? (users.find(u=>u.id===row.user_id)?.user_code||'User') : 'PAYMENT REQUEST'}</small><h4>UTR: {row.utr_number}</h4><strong className="amount-label">Amount: ₹{Number(row.amount||0).toFixed(2)}</strong><small>{moneyDate(row.created_at)}</small></div><span className={'status '+row.status}>{row.status}</span></div>{images[row.id] && <a href={images[row.id]} target="_blank" rel="noreferrer"><img className="receipt" src={images[row.id]} alt="Payment screenshot"/><span className="image-hint"><Eye size={14}/> View screenshot</span></a>}{row.bank_account_number&&<div className="bank-details"><b>Payment details</b><p>Account holder: {row.bank_account_name}</p><p>Bank: {row.bank_name}</p><p>Account number: {row.bank_account_number}</p><p>IFSC: {row.ifsc_code}</p>{row.upi_id&&<p>UPI ID: {row.upi_id}</p>}</div>}{row.user_payment_screenshot_path&&<div className="appeal-preview"><b>Customer payment proof · {row.user_payment_review_status||'submitted'}</b>{images[row.id+':userproof']&&<a href={images[row.id+':userproof']} target="_blank" rel="noreferrer"><img className="receipt" src={images[row.id+':userproof']} alt="Customer payment proof"/><span className="image-hint">View customer payment screenshot</span></a>}{row.user_payment_utr&&<p>Customer UTR: {row.user_payment_utr}</p>}{admin&&row.user_payment_review_status==='submitted'&&<div className="decision"><button className="accept" disabled={busy} onClick={()=>onReviewUserProof(row,'accepted')}>Approve payment</button><button className="reject" disabled={busy} onClick={()=>onReviewUserProof(row,'rejected')}>Reject proof</button></div>}</div>}{!admin&&row.status==='pending'&&!row.user_payment_submitted_at&&<form className="appeal-form" onSubmit={e=>{e.preventDefault();onSubmitUserProof(row)}}><b>Submit your payment proof</b><label>Payment UTR (optional)<input value={userProofUtrs?.[row.id]||''} onChange={e=>setUserProofUtrs(prev=>({...prev,[row.id]:e.target.value}))} placeholder="Enter UTR / reference"/></label><label>Upload payment screenshot<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setUserProofFiles(prev=>({...prev,[row.id]:e.target.files?.[0]||null}))}/></label><button className="primary" disabled={busy||!userProofFiles?.[row.id]}>Submit payment proof</button></form>}{row.admin_note&&<p className="muted">Note: {row.admin_note}</p>}{row.appeal_screenshot_path && (admin || row.appeal_review_status!=='closed') && <div className="appeal-preview"><b>Payment-not-received proof {row.appeal_review_status==='pending'?'· Awaiting admin review':row.appeal_review_status==='closed'?'· Closed':''}</b>{images[row.id+':appeal']&&<a href={images[row.id+':appeal']} target="_blank" rel="noreferrer"><img className="receipt" src={images[row.id+':appeal']} alt="Customer dispute screenshot"/><span className="image-hint"><Eye size={14}/> View customer proof</span></a>}{row.appeal_note&&<p className="muted">Customer note: {row.appeal_note}</p>}{admin&&row.appeal_review_status!=='closed'&&<button type="button" className="close-dispute" disabled={busy} onClick={()=>onCloseAppeal(row)}>Close dispute</button>}</div>}{!admin&&row.status==='rejected'&&row.appeal_review_status!=='closed'&&<form className="appeal-form" onSubmit={e=>{e.preventDefault();onAppeal(row)}}><b>Payment not received?</b><p className="muted">Upload a screenshot showing that the payment has not reached you. Admin will see it with this rejected request.</p><label>Screenshot<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setAppealFiles(prev=>({...prev,[row.id]:e.target.files?.[0]||null}))}/></label><label>Note (optional)<textarea value={appealNotes[row.id]||''} onChange={e=>setAppealNotes(prev=>({...prev,[row.id]:e.target.value}))} placeholder="Tell Admin what happened" rows="2"/></label><button className="primary" disabled={busy||!appealFiles[row.id]}>{busy?'Uploading…':row.appeal_screenshot_path?'Resubmit proof':'Submit proof to Admin'}</button></form>}{!admin&&row.status==='pending'&&<div className="decision"><button className="accept" onClick={()=>onDecide(row,'accepted')}><CheckCircle2 size={20}/> Approve</button><button className="reject" onClick={()=>onDecide(row,'rejected')}><XCircle size={20}/> Reject</button></div>}</article>)}</div>;
}

createRoot(document.getElementById('root')).render(<App/>);
