import React, { useEffect, useState } from 'react';
import { accountStatus, authenticate, logoutAccount, getBookmarks } from '../../services/account.service';
import './account.css';

export default function AccountGate({ children }) {
  const [state,setState] = useState({loading:true,enabled:false,user:null,articles:[]});
  const [error,setError] = useState('');
  const [mode,setMode] = useState('login');
  const [username,setUsername] = useState('');
  const [password,setPassword] = useState('');
  const [busy,setBusy] = useState(false);
  async function refresh() {
    setState(s=>({...s,loading:true}));setError('');
    try {
      const status=await accountStatus();
      const articles=status.user ? (await getBookmarks()).articles : [];
      setState({...status,articles,loading:false});
    } catch (err) { setState(s=>({...s,loading:false}));setError(err.message); }
  }
  useEffect(()=>{
    document.documentElement.dataset.theme=localStorage.getItem('grapevine-theme') || (window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
    refresh();
  },[]);
  async function submit(event) {
    event.preventDefault();setBusy(true);setError('');
    try {
      const {user}=await authenticate(mode,{username,password});
      setPassword('');
      const {articles}=await getBookmarks();
      setState({loading:false,enabled:true,user,articles});
    } catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  async function signOut(){
    try{await logoutAccount();setState({loading:false,enabled:true,user:null,articles:[]});setPassword('');setUsername('');setMode('login');setError('');}
    catch(err){setError(err.message);}
  }
  if (state.loading) return <div className="account-shell"><p role="status">Loading Grapevine…</p></div>;
  if (!state.enabled && !error) return children(null,[],null);
  if (state.user) return <>{error && <p className="account-global-error" role="alert">{error}</p>}{children(state.user,state.articles,signOut)}</>;
  if (!state.enabled) return <div className="account-shell"><section className="account-card"><h1>Grapevine unavailable</h1><p role="alert">{error}</p><button type="button" onClick={refresh}>Retry</button></section></div>;
  return <main className="account-shell"><section className="account-card">
    <p className="account-brand">grapevine</p>
    <h1>{mode==='login'?'Welcome back':'Create your account'}</h1>
    <p>Save articles to your private reading list, on any device connected to your server.</p>
    <form onSubmit={submit}>
      <label>Username<input required autoComplete="username" type="text" value={username} onChange={e=>setUsername(e.target.value)} minLength={3} maxLength={64}/></label>
      <label>Password<input required type="password" autoComplete={mode==='login'?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)} minLength={10} maxLength={128}/></label>
      {error && <p className="account-error" role="alert">{error}</p>}
      <button className="account-submit" type="submit" disabled={busy}>{busy?'Please wait…':mode==='login'?'Log in':'Sign up'}</button>
    </form>
    <button type="button" className="account-switch" disabled={busy} onClick={()=>{setMode(m=>m==='login'?'signup':'login');setError('');setPassword('');}}>{mode==='login'?'Create an account':'Already have an account? Log in'}</button>
  </section></main>;
}
