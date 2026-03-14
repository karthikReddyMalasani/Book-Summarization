import React, { useState } from 'react';
import { API_URL } from './config';
import AuthView from './components/AuthView';
import BookDetail from './components/BookDetail';
import FloatingBot from './components/FloatingBot';
import HistoryView from './components/HistoryView';
import AdminDashboard from './components/AdminDashboard';

function App() {
    const [user, setUser] = useState(() => {
        try {
            const saved = localStorage.getItem('user');
            return (saved && saved !== 'undefined') ? JSON.parse(saved) : null;
        } catch (e) { return null; }
    });
    const [activeTab, setActiveTab] = useState('summarize'); // 'summarize', 'history', 'admin'
    const [inputMode, setInputMode] = useState('paste'); // 'paste', 'upload'
    const [loading, setLoading] = useState(false);
    const [summaryType, setSummaryType] = useState('detailed');
    const [pasteText, setPasteText] = useState("");
    const [selectedFile, setSelectedFile] = useState(null);
    const [currentSummaryBook, setCurrentSummaryBook] = useState(null);
    const [historySelectedBook, setHistorySelectedBook] = useState(null);
    const [streamingSummary, setStreamingSummary] = useState("");

    const handleLogout = () => { localStorage.removeItem('user'); setUser(null); };

    const handleGenerate = async (e) => {
        if (e) e.preventDefault();
        if (inputMode === 'paste' && !pasteText.trim()) return;
        if (inputMode === 'upload' && !selectedFile) return;
        if (loading) return;

        setLoading(true);
        setStreamingSummary("");
        setCurrentSummaryBook({ title: "Synthesizing...", summary: "", raw_text: "" });

        setTimeout(() => {
            window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        }, 100);

        const formData = new FormData();
        formData.append('user_id', user.user_id);
        formData.append('summary_type', summaryType);
        if (inputMode === 'paste') {
            formData.append('text', pasteText);
        } else {
            formData.append('file', selectedFile);
        }

        try {
            const res = await fetch(`${API_URL}/summarize`, {
                method: 'POST',
                body: formData
            });

            if (!res.ok) {
                const errData = await res.json();
                throw new Error(errData.detail || "Generation failed");
            }

            const bookId = res.headers.get('X-Book-ID');
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let fullText = "";

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                const chunk = decoder.decode(value, { stream: true });
                fullText += chunk;
                setStreamingSummary(fullText);
                setCurrentSummaryBook(prev => ({ ...prev, book_id: bookId, summary: fullText }));
            }

            if (bookId) {
                setCurrentSummaryBook(prev => ({
                    ...prev,
                    book_id: bookId,
                    title: inputMode === 'upload' ? selectedFile.name : "Pasted Content",
                    raw_text: fullText ? inputMode === 'paste' ? pasteText : "Processing..." : "" // Ensure raw_text is available for MindMap
                }));
            }

        } catch (err) {
            alert(err.message);
            setCurrentSummaryBook(null);
        } finally {
            setLoading(false);
        }
    };

    if (!user) return <AuthView onLogin={(u) => { setUser(u); localStorage.setItem('user', JSON.stringify(u)); }} />;

    return (
        <div>
            <div className="ambient-glow"></div>
            <div className="ambient-glow right"></div>

            <header style={{ padding: '1.5rem 5%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255, 255, 255, 0.7)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', borderBottom: '1px solid rgba(226, 232, 240, 0.5)', position: 'sticky', top: 0, zIndex: 100 }}>
                <a href="#" className="logo" style={{ fontFamily: 'var(--font-serif)', fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem', textDecoration: 'none' }}>
                    <span className="logo-icon" style={{ background: 'var(--accent-gradient)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', fontSize: '1.75rem' }}>✧</span>
                    BookBrief
                </a>

                <nav className="nav-links" style={{ display: 'flex', gap: '2rem', alignItems: 'center' }}>
                    <a href="#" className={activeTab === 'summarize' ? 'active' : ''} onClick={(e) => { e.preventDefault(); setActiveTab('summarize'); setCurrentSummaryBook(null); }} style={{ textDecoration: 'none', color: activeTab === 'summarize' ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: activeTab === 'summarize' ? 600 : 500, transition: 'color 0.3s', fontSize: '0.95rem', cursor: 'pointer' }}>Summarize</a>
                    <a href="#" className={activeTab === 'history' ? 'active' : ''} onClick={(e) => { e.preventDefault(); setActiveTab('history'); setHistorySelectedBook(null); }} style={{ textDecoration: 'none', color: activeTab === 'history' ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: activeTab === 'history' ? 600 : 500, transition: 'color 0.3s', fontSize: '0.95rem', cursor: 'pointer' }}>Library</a>
                    {user.role === 'admin' && <a href="#" className={activeTab === 'admin' ? 'active' : ''} onClick={(e) => { e.preventDefault(); setActiveTab('admin'); }} style={{ textDecoration: 'none', color: activeTab === 'admin' ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: activeTab === 'admin' ? 600 : 500, transition: 'color 0.3s', fontSize: '0.95rem', cursor: 'pointer' }}>Admin</a>}
                </nav>

                <div className="user-menu" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div className="avatar" style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'var(--accent-gradient)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, boxShadow: 'var(--shadow-sm)', cursor: 'pointer', transition: 'transform 0.2s', fontSize: '1.2rem' }}>
                        {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                    </div>
                    <button onClick={handleLogout} style={{ background: 'none', border: 'none', color: '#ef4444', fontWeight: 600, cursor: 'pointer', fontSize: '0.9rem' }}>Logout</button>
                </div>
            </header>

            <div className="container animate-fade-in" style={{ paddingTop: '0' }}>
                {activeTab === 'summarize' && (
                    <div className="animate-slide-up">
                        <section className="hero">
                            <div className="hero-content">
                                <div className="badge">✦ AI-Powered Precision</div>
                                <h1>Unlock the essence of <span>every book</span></h1>
                                <p>Transform lengthy texts into beautifully crafted, comprehensive summaries tailored to your reading style in seconds.</p>
                                <button className="btn-primary" onClick={() => window.scrollTo({ top: document.body.scrollHeight / 2, behavior: 'smooth' })}>Start Summarizing &rarr;</button>
                            </div>

                            <div className="hero-visual">
                                <div className="animated-book book2">
                                    <div className="book-content">
                                        <h3>Atomic Habits</h3>
                                        <p>James Clear</p>
                                    </div>
                                </div>
                                <div className="animated-book book3">
                                    <div className="book-content">
                                        <h3>Deep Work</h3>
                                        <p>Cal Newport</p>
                                    </div>
                                </div>
                                <div className="animated-book book1">
                                    <div className="book-content">
                                        <h3>The Great Gatsby</h3>
                                        <p>F. Scott Fitzgerald</p>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <main className="app-interface">
                            <div className="controls-header">
                                <div className="control-group">
                                    <label>Synthesis Depth</label>
                                    <div className="pill-group">
                                        <button type="button" className={`pill ${summaryType === 'concise' ? 'active' : ''}`} onClick={() => setSummaryType('concise')}>Key Points</button>
                                        <button type="button" className={`pill ${summaryType === 'detailed' ? 'active' : ''}`} onClick={() => setSummaryType('detailed')}>Comprehensive</button>
                                    </div>
                                </div>
                                <div className="control-group">
                                    <label>Input Method</label>
                                    <div className="pill-group">
                                        <button type="button" className={`pill ${inputMode === 'paste' ? 'active' : ''}`} onClick={() => setInputMode('paste')}>📝 Paste</button>
                                        <button type="button" className={`pill ${inputMode === 'upload' ? 'active' : ''}`} onClick={() => setInputMode('upload')}>📂 Upload</button>
                                    </div>
                                </div>
                            </div>

                            <div className="input-area">
                                {inputMode === 'paste' ? (
                                    <textarea placeholder="Paste your text, chapter, or drop a document here..." value={pasteText} onChange={e => setPasteText(e.target.value)} />
                                ) : (
                                    <div style={{ textAlign: 'center', padding: '4rem', border: '2px dashed var(--border-light)', borderRadius: '24px', background: 'rgba(255,255,255,0.3)', width: '100%' }}>
                                        <p style={{ marginBottom: '1.5rem', fontWeight: 600 }}>Drop your PDF or TXT file here</p>
                                        <input type="file" accept=".pdf,.txt" onChange={e => setSelectedFile(e.target.files[0])} style={{ display: 'none' }} id="file-upload" />
                                        <label htmlFor="file-upload" className="pill active" style={{ cursor: 'pointer', padding: '1rem 2rem' }}>
                                            {selectedFile ? selectedFile.name : "Select File"}
                                        </label>
                                    </div>
                                )}
                                {inputMode === 'paste' && <button className="upload-trigger" onClick={() => setInputMode('upload')}>
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                                        <polyline points="17 8 12 3 7 8"></polyline>
                                        <line x1="12" y1="3" x2="12" y2="15"></line>
                                    </svg>
                                    Upload File
                                </button>}
                            </div>

                            <div className="generate-row">
                                <button type="button" className="btn-primary" style={{ padding: '1.25rem 3rem', fontSize: '1.1rem', boxShadow: 'var(--shadow-glow)' }} onClick={handleGenerate} disabled={loading || (inputMode === 'paste' ? !pasteText : !selectedFile)}>
                                    {loading ? <div className="loading-spinner"></div> : "✨ Generate Summary"}
                                </button>
                            </div>
                        </main>
                        {currentSummaryBook && (
                            <div style={{ marginTop: '3rem' }}>
                                <BookDetail
                                    book={currentSummaryBook}
                                    user_id={user.user_id}
                                    initialDetails={{ summary: currentSummaryBook.summary, raw_text: currentSummaryBook.raw_text }}
                                    onBack={() => setCurrentSummaryBook(null)}
                                    isStreaming={loading}
                                    isInline={true}
                                />
                            </div>
                        )}
                    </div>
                )}

                {activeTab === 'history' && <div className="animate-slide-up"><HistoryView user_id={user.user_id} selectedBook={historySelectedBook} setSelectedBook={setHistorySelectedBook} /></div>}
                {activeTab === 'admin' && <div className="animate-slide-up"><AdminDashboard user_id={user.user_id} /></div>}
            </div>

            <FloatingBot
                user_id={user.user_id}
                activeBookId={
                    activeTab === 'summarize' && currentSummaryBook ? currentSummaryBook.book_id :
                        activeTab === 'history' && historySelectedBook ? historySelectedBook.book_id :
                            null
                }
            />
        </div>
    );
}

export default App;
