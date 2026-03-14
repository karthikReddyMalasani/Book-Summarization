import React, { useState } from 'react';
import { API_URL } from '../config';
import { IconEmail, IconLock, IconUser, IconAdmin } from './Icons';

function AuthView({ onLogin }) {
    const [isBookOpen, setIsBookOpen] = useState(false);
    const [isLogin, setIsLogin] = useState(true);
    const [isAdminLogin, setIsAdminLogin] = useState(false);
    const [formData, setFormData] = useState({ name: '', username: '', email: '', password: '' });
    const [loading, setLoading] = useState(false);
    const [showSuccess, setShowSuccess] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        const endpoint = isLogin ? "/login" : "/register";
        const body = isLogin ? { login_identifier: formData.email, password: formData.password } : formData;

        try {
            const res = await fetch(`${API_URL}${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            const data = await res.json();
            if (res.ok) {
                setShowSuccess(true);
                setTimeout(() => onLogin(data), 1500);
            } else {
                alert(data.detail);
                setLoading(false);
            }
        } catch (err) {
            alert("Server error");
            setLoading(false);
        }
    };

    return (
        <div className="auth-wrapper animate-fade-in">
            <div className={`magic-book ${isBookOpen ? 'opening' : ''}`} onClick={() => setIsBookOpen(true)}>
                <div className="pages"></div>
                <div className="cover-front">
                    <div>
                        <h3 style={{ fontSize: '2.5rem', marginBottom: '0.5rem', borderBottom: '2px dotted rgba(255,255,255,0.3)', paddingBottom: '0.5rem' }}>BookBrief</h3>
                        <p style={{ fontSize: '1.1rem', opacity: 0.9, marginTop: '1rem', fontWeight: 400, fontFamily: 'var(--sans-font)' }}>Click to Open</p>
                    </div>
                </div>
            </div>

            <div className={`welcome-info ${isBookOpen ? 'fade-out' : ''}`}>
                <div className="badge" style={{ display: 'inline-block', padding: '0.4rem 1rem', background: 'rgba(124, 58, 237, 0.1)', color: '#7c3aed', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 700, marginBottom: '1rem' }}>✨ Version 2.0</div>
                <h1 style={{ fontSize: '3.5rem', color: '#111827', fontFamily: 'var(--serif-font)', lineHeight: 1.1, marginBottom: '1.5rem' }}>Unlock the Library</h1>
                <p style={{ fontSize: '1.15rem', color: '#4b5563', lineHeight: 1.6 }}>Your AI-powered knowledge companion. Click the magic book to sign in and begin your journey.</p>

                <div style={{ marginTop: '2.5rem' }}>
                    <div className="welcome-feature">
                        <div className="welcome-feature-icon">🧠</div>
                        <div>
                            <strong style={{ display: 'block', color: '#111827' }}>Advanced RAG Engine</strong>
                            <span style={{ fontSize: '0.9rem' }}>Chat precisely with your entire library.</span>
                        </div>
                    </div>
                    <div className="welcome-feature">
                        <div className="welcome-feature-icon">🗺️</div>
                        <div>
                            <strong style={{ display: 'block', color: '#111827' }}>Mermaid Concept Maps</strong>
                            <span style={{ fontSize: '0.9rem' }}>Instantly visualize book architecture.</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className={`book-spread ${isBookOpen ? 'visible' : ''} ${!isLogin ? 'show-register' : ''}`}>
                <button type="button" className="close-card-btn" onClick={() => setIsBookOpen(false)} aria-label="Close">✕</button>

                {/* LEFT STATIC PAGE - Login Form */}
                <div className="book-half book-left">
                    <h2 style={{ fontSize: '2rem', marginBottom: '0.5rem', fontFamily: 'var(--serif-font)' }}>Sign In</h2>
                    <p style={{ color: '#6b7280', marginBottom: '1.5rem' }}>Welcome back to your library.</p>

                    <div className="form-scroll-area">
                        <div className="role-toggle" style={{ marginBottom: '1.5rem' }}>
                            <div className={`role-btn ${!isAdminLogin ? 'active' : ''}`} onClick={() => setIsAdminLogin(false)}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                                    <IconUser /> User
                                </div>
                            </div>
                            <div className={`role-btn ${isAdminLogin ? 'active' : ''}`} onClick={() => setIsAdminLogin(true)}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                                    <IconAdmin /> Admin
                                </div>
                            </div>
                        </div>

                        <form onSubmit={handleSubmit}>
                            <div className="input-group">
                                <label className="input-label">Email Address or Username</label>
                                <div className="input-wrapper">
                                    <i><IconEmail /></i>
                                    <input className="input-field" placeholder="kala@gmail.com" value={formData.email || ''} onChange={e => setFormData({ ...formData, email: e.target.value })} required />
                                </div>
                            </div>

                            <div className="input-group">
                                <label className="input-label">Password</label>
                                <div className="input-wrapper">
                                    <i><IconLock /></i>
                                    <input className="input-field" type="password" placeholder="••••••••" value={formData.password || ''} onChange={e => setFormData({ ...formData, password: e.target.value })} required />
                                </div>
                            </div>

                            {showSuccess && isLogin && (
                                <div className="success-banner animate-fade-in" style={{ marginTop: '1rem' }}>
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                                    Welcome! Redirecting...
                                </div>
                            )}

                            <button className="submit-btn" disabled={loading} style={{ marginTop: '1.5rem' }}>
                                {loading ? <div className="loading-spinner" style={{ width: '20px', height: '20px' }}></div> : 'Enter Library'}
                            </button>
                        </form>
                    </div>
                </div>

                {/* RIGHT STATIC PAGE - Register Form */}
                <div className="book-half book-right">
                    <h2 style={{ fontSize: '2rem', marginBottom: '0.5rem', fontFamily: 'var(--serif-font)' }}>Join BookBrief</h2>
                    <p style={{ color: '#6b7280', marginBottom: '1.5rem' }}>Start synthesizing knowledge instantly.</p>

                    <div className="form-scroll-area">
                        <form onSubmit={handleSubmit}>
                            <div className="input-group">
                                <label className="input-label">Full Name</label>
                                <div className="input-wrapper">
                                    <i><IconUser /></i>
                                    <input className="input-field" placeholder="John Doe" value={formData.name || ''} onChange={e => setFormData({ ...formData, name: e.target.value })} required={!isLogin} />
                                </div>
                            </div>
                            <div className="input-group">
                                <label className="input-label">Username</label>
                                <div className="input-wrapper">
                                    <i style={{ fontFamily: 'var(--sans-font)', fontWeight: 700, fontStyle: 'normal' }}>@</i>
                                    <input className="input-field" placeholder="johndoe" value={formData.username || ''} onChange={e => setFormData({ ...formData, username: e.target.value })} required={!isLogin} />
                                </div>
                            </div>
                            <div className="input-group">
                                <label className="input-label">Email Address</label>
                                <div className="input-wrapper">
                                    <i><IconEmail /></i>
                                    <input className="input-field" placeholder="kala@gmail.com" value={formData.email || ''} onChange={e => setFormData({ ...formData, email: e.target.value })} required={!isLogin} />
                                </div>
                            </div>

                            <div className="input-group">
                                <label className="input-label">Password</label>
                                <div className="input-wrapper">
                                    <i><IconLock /></i>
                                    <input className="input-field" type="password" placeholder="••••••••" value={formData.password || ''} onChange={e => setFormData({ ...formData, password: e.target.value })} required={!isLogin} />
                                </div>
                            </div>

                            {showSuccess && !isLogin && (
                                <div className="success-banner animate-fade-in" style={{ marginTop: '1rem' }}>
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                                    Registration successful!
                                </div>
                            )}

                            <button className="submit-btn" disabled={loading} style={{ marginTop: '1.5rem', background: 'linear-gradient(135deg, #10b981, #059669)' }}>
                                {loading ? <div className="loading-spinner" style={{ width: '20px', height: '20px' }}></div> : 'Create Account'}
                            </button>
                        </form>
                    </div>
                </div>

                {/* FLIPPING PAGE */}
                <div className="flip-page">
                    {/* Front of flap: Content shown when on Login (covers right page) */}
                    <div className="flip-page-front" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
                        <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>🚀</div>
                        <h3 style={{ fontSize: '1.8rem', fontFamily: 'var(--serif-font)', marginBottom: '1rem' }}>New Here?</h3>
                        <p style={{ color: '#4b5563', marginBottom: '2rem', maxWidth: '80%' }}>Create an account to save your book summaries, generate concept maps, and chat with your personalized library assistant.</p>
                        <button type="button" onClick={() => { setIsLogin(false); setIsAdminLogin(false); }} className="btn-generate" style={{ background: 'white', color: '#10b981', border: '2px solid #10b981', fontSize: '1rem', padding: '0.8rem 1.5rem' }}>Turn Page to Register</button>
                    </div>

                    {/* Back of flap: Content shown when on Register (covers left page) */}
                    <div className="flip-page-back" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
                        <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>📚</div>
                        <h3 style={{ fontSize: '1.8rem', fontFamily: 'var(--serif-font)', marginBottom: '1rem' }}>Already a Reader?</h3>
                        <p style={{ color: '#4b5563', marginBottom: '2rem', maxWidth: '80%' }}>Flip back into your library to continue reading your summarized insights.</p>
                        <button type="button" onClick={() => setIsLogin(true)} className="btn-generate" style={{ background: 'white', color: '#7c3aed', border: '2px solid #7c3aed', fontSize: '1rem', padding: '0.8rem 1.5rem' }}>Turn Page to Login</button>
                    </div>
                </div>

            </div>
        </div>
    );
}

export default AuthView;
