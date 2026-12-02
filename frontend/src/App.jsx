import React, { createContext, useContext, useEffect, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import api from "./api";

const AuthContext = createContext(null);
const useAuth = () => useContext(AuthContext);
const GOAL = 10000;
const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};
const prettyDate = (value) => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { weekday:"short", month:"short", day:"numeric" });

function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    if (!localStorage.getItem("access_token")) { setChecking(false); return; }
    api.get("/me").then(r => setUser(r.data))
      .catch(() => localStorage.removeItem("access_token"))
      .finally(() => setChecking(false));
  }, []);
  const logout = () => { localStorage.removeItem("access_token"); setUser(null); };
  return <AuthContext.Provider value={{ user, setUser, logout, checking }}>{children}</AuthContext.Provider>;
}

function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return <header className="navbar">
    <Link className="brand" to="/"> <span className="brand-mark">↗</span> StepTrack</Link>
    <nav>{user ? <>
      <NavLink to="/">Dashboard</NavLink><NavLink to="/about">About</NavLink>
      <button className="nav-logout" onClick={() => { logout(); navigate("/login"); }}>Log out</button>
    </> : <NavLink to="/login">Login</NavLink>}</nav>
  </header>;
}

function Login() {
  const { setUser } = useAuth(); const navigate = useNavigate();
  const [email,setEmail]=useState(""); const [password,setPassword]=useState("");
  const [error,setError]=useState(""); const [busy,setBusy]=useState(false);
  async function submit(e) {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      const r=await api.post("/login",{email,password});
      localStorage.setItem("access_token",r.data.access_token); setUser(r.data.user); navigate("/");
    } catch(err) { setError(err.response?.data?.detail || "Cannot reach the backend. Is FastAPI running?"); }
    finally { setBusy(false); }
  }
  return <main className="auth-wrap"><form className="auth-card" onSubmit={submit}>
    <div className="eyebrow">WELCOME BACK</div><h1>Log in to StepTrack</h1><p className="muted">Your daily movement, all in one place.</p>
    {error && <div className="error">{error}</div>}
    <label>Email address</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" required/>
    <label>Password</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your password" required/>
    <button className="primary full" disabled={busy}>{busy?"Logging in...":"Login"}</button>
    <p className="switch">New to StepTrack? <Link to="/register">Create an account</Link></p>
  </form></main>;
}

function Register() {
  const navigate=useNavigate(); const [form,setForm]=useState({name:"",email:"",password:""});
  const [error,setError]=useState(""); const [message,setMessage]=useState(""); const [busy,setBusy]=useState(false);
  const update=e=>setForm({...form,[e.target.name]:e.target.value});
  async function submit(e) {
    e.preventDefault(); setError(""); setMessage(""); setBusy(true);
    try { await api.post("/register",form); setMessage("Account created. You can now log in."); setTimeout(()=>navigate("/login"),900); }
    catch(err) { setError(err.response?.data?.detail || "Could not connect to the backend."); }
    finally { setBusy(false); }
  }
  return <main className="auth-wrap"><form className="auth-card" onSubmit={submit}>
    <div className="eyebrow">START MOVING</div><h1>Create your account</h1><p className="muted">Join StepTrack and record your daily steps.</p>
    {error&&<div className="error">{error}</div>}{message&&<div className="success">{message}</div>}
    <label>Full name</label><input name="name" value={form.name} onChange={update} minLength="2" required placeholder="Your name"/>
    <label>Email address</label><input name="email" type="email" value={form.email} onChange={update} required placeholder="you@example.com"/>
    <label>Password (minimum 8 characters)</label><input name="password" type="password" value={form.password} onChange={update} minLength="8" required placeholder="Create a password"/>
    <button className="primary full" disabled={busy}>{busy?"Creating account...":"Register"}</button>
    <p className="switch">Already have an account? <Link to="/login">Log in</Link></p>
  </form></main>;
}

function Dashboard() {
  const {user}=useAuth();
  const [selectedDate,setSelectedDate]=useState(localDate);
  const [steps,setSteps]=useState(0); const [input,setInput]=useState("");
  const [history,setHistory]=useState([]); const [notice,setNotice]=useState("");
  const [error,setError]=useState(""); const [loading,setLoading]=useState(true);
  const progress=Math.min(100,Math.round((steps/GOAL)*100));
  async function load(dateValue=selectedDate) {
    setLoading(true); setError("");
    try {
      const [today,week]=await Promise.all([
        api.get("/steps",{params:{entry_date:dateValue}}),
        api.get("/steps/history",{params:{days:7}})
      ]);
      setSteps(today.data.steps); setInput(String(today.data.steps || "")); setHistory(week.data);
    } catch(e) { setError(e.response?.data?.detail || "Could not load step data."); }
    finally { setLoading(false); }
  }
  useEffect(()=>{load(selectedDate);},[selectedDate]);
  async function save(e) {
    e.preventDefault(); setNotice(""); setError("");
    const value=Number(input);
    if(!Number.isInteger(value)||value<0||value>200000){setError("Enter a whole number between 0 and 200,000.");return;}
    try {
      await api.post("/steps",{entry_date:selectedDate,steps:value});
      setNotice("Your step count has been saved."); await load(selectedDate);
    } catch(e) { setError(e.response?.data?.detail || "Could not save steps."); }
  }
  const weekTotal=history.reduce((sum,item)=>sum+item.steps,0);
  return <main className="page">
    <section className="welcome-row"><div><div className="eyebrow">YOUR ACTIVITY OVERVIEW</div><h1>Hello, {user?.name?.split(" ")[0] || "there"} 👋</h1><p className="muted">Each step counts. Keep moving toward your goal.</p></div>
      <div className="date-box"><label htmlFor="step-date">Tracking date</label><input id="step-date" type="date" value={selectedDate} max={localDate()} onChange={e=>setSelectedDate(e.target.value)}/></div>
    </section>
    {error&&<div className="error">{error}</div>}{notice&&<div className="success">{notice}</div>}
    <section className="dashboard-grid">
      <article className="goal-card">
        <div className="card-top"><span>DAILY STEP GOAL</span><span className="goal-pill">Goal · {GOAL.toLocaleString()}</span></div>
        <div className="step-number">{loading?"—":steps.toLocaleString()} <small>steps</small></div>
        <div className="progress-track"><div className="progress-fill" style={{width:`${progress}%`}}/></div>
        <div className="progress-label"><strong>{progress}%</strong><span>{Math.max(0,GOAL-steps).toLocaleString()} steps to go</span></div>
        <div className="goal-foot">{steps>=GOAL?"🎉 Daily goal achieved. Amazing work!":"A little more movement can make a big difference."}</div>
      </article>
      <article className="entry-card">
        <div className="eyebrow">UPDATE YOUR ACTIVITY</div><h2>Log your steps</h2>
        <p className="muted">Enter the total steps recorded for the selected date.</p>
        <form onSubmit={save}><label htmlFor="steps">Total steps</label><input id="steps" type="number" min="0" max="200000" step="1" value={input} onChange={e=>setInput(e.target.value)} placeholder="e.g. 6500" required/>
          <button className="primary full" disabled={loading}>Save step count</button></form>
      </article>
    </section>
    <section className="history-card">
      <div className="history-heading"><div><div className="eyebrow">YOUR CONSISTENCY</div><h2>Last 7 days</h2></div><div className="weekly-total">{weekTotal.toLocaleString()} <small>steps total</small></div></div>
      <div className="bars">{history.map(item=><div className="bar-column" key={item.entry_date}>
        <div className="bar-value">{item.steps?item.steps.toLocaleString():"—"}</div>
        <div className="bar-track"><div className={`bar ${item.steps>=GOAL?"reached":""}`} style={{height:`${Math.max(3,Math.min(100,item.steps/GOAL*100))}%`}}/></div>
        <div className="bar-day">{prettyDate(item.entry_date).split(",")[0]}<br/>{prettyDate(item.entry_date).split(" ")[2]}</div>
      </div>)}</div>
      <p className="chart-note">Bars show your recorded steps compared with the 10,000-step daily goal.</p>
    </section>
    <p className="privacy-note">StepTrack uses the step counts you enter manually. It does not automatically read steps from your phone or smartwatch.</p>
  </main>;
}

function About() {
  return <main className="page narrow"><div className="eyebrow">ABOUT STEPTRACK</div><h1>Small steps. Big progress.</h1>
    <p className="lead">StepTrack is a simple activity-tracking app that helps you record your daily step count, follow a 10,000-step goal and review your recent activity.</p>
    <section className="profile"><h2>What you can do</h2><ul className="tech-list"><li>Create an account and log in securely.</li><li>Enter and update your daily step count.</li><li>Track progress toward your daily goal.</li><li>Review your recorded steps for the last seven days.</li></ul></section>
    <section className="profile"><h2>Technology used</h2><ul className="tech-list"><li><strong>React.js</strong> — user interface and pages.</li><li><strong>Python FastAPI</strong> — backend APIs and authentication.</li><li><strong>SQLite</strong> — stores user accounts and daily step records.</li><li><strong>Axios</strong> — connects React to the backend.</li></ul></section>
    <div className="notice-box"><strong>How step data is collected</strong><p>This learning project uses manual step entry. Automatic phone or wearable integration is not included.</p></div>
  </main>;
}

function ProtectedRoute({children}) {
  const {user,checking}=useAuth();
  if(checking)return <div className="loading">Loading your activity...</div>;
  return user?children:<Navigate to="/login" replace/>;
}
function App() {
  return <AuthProvider><Navbar/><Routes>
    <Route path="/login" element={<Login/>}/><Route path="/register" element={<Register/>}/>
    <Route path="/" element={<ProtectedRoute><Dashboard/></ProtectedRoute>}/>
    <Route path="/about" element={<ProtectedRoute><About/></ProtectedRoute>}/>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes><footer>StepTrack · React + FastAPI + SQLite</footer></AuthProvider>;
}
export default App;
