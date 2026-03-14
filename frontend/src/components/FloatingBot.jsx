import React, { useState, useEffect, useRef } from 'react';
import { API_URL } from '../config';

function FloatingBot({ user_id, activeBookId }) {
    const [isOpen, setIsOpen] = useState(false);
    const [mode, setMode] = useState('chat'); // 'chat' or 'quiz'
    const [query, setQuery] = useState("");
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(false);
    const [quiz, setQuiz] = useState(null);
    const [currentQuestion, setCurrentQuestion] = useState(0);
    const [score, setScore] = useState(0);
    const [quizFinished, setQuizFinished] = useState(false);
    const [selectedAnswer, setSelectedAnswer] = useState(null);
    const [libraryBooks, setLibraryBooks] = useState([]);
    const chatContextRef = useRef(null);

    useEffect(() => {
        if (isOpen && mode === 'chat') {
            chatContextRef.current?.scrollIntoView({ behavior: "smooth" });
        }
    }, [history, isOpen, mode, loading]);

    // Reset quiz/chat when mode or window state changes to ensure we get fresh data
    useEffect(() => {
        if (isOpen && mode === 'quiz') {
            setQuiz(null);
            setQuizFinished(false);
        }
        // Also clear history when activeBookId changes so it matches the current context
        setHistory([]);
    }, [isOpen, mode, activeBookId]);

    const handleChat = async (e) => {
        e.preventDefault();
        if (!query.trim() || loading) return;
        const userMsg = query; setQuery("");
        setHistory(prev => [...prev, { role: 'user', text: userMsg }]);
        setLoading(true);
        try {
            const endpoint = activeBookId
                ? `${API_URL}/chat?book_id=${activeBookId}&user_id=${user_id}&query=${encodeURIComponent(userMsg)}`
                : `${API_URL}/global-chat?user_id=${user_id}&query=${encodeURIComponent(userMsg)}`;
            const res = await fetch(endpoint);
            const data = await res.json();
            setHistory(prev => [...prev, { role: 'bot', text: data.answer }]);
        } catch (err) { setHistory(prev => [...prev, { role: 'bot', text: "Error connecting to AI." }]); }
        finally { setLoading(false); }
    };

    const loadBooksForQuiz = async () => {
        setMode('select_book');
        setLoading(true);
        try {
            const res = await fetch(`${API_URL}/books?user_id=${user_id}`);
            const data = await res.json();
            setLibraryBooks(data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const startQuiz = async (bookIdToQuiz = null) => {
        // Prevent event objects from being used as IDs if passed directly via onClick={startQuiz}
        const targetBookId = (bookIdToQuiz && typeof bookIdToQuiz === 'object') ? activeBookId : (bookIdToQuiz || activeBookId);
        if (!targetBookId) {
            loadBooksForQuiz();
            return;
        }

        setMode('quiz'); setLoading(true); setQuizFinished(false); setScore(0); setCurrentQuestion(0); setSelectedAnswer(null);
        try {
            const endpoint = `${API_URL}/quiz?user_id=${user_id}&book_id=${targetBookId}`;
            const res = await fetch(endpoint);
            const data = await res.json();
            if (res.ok) {
                setQuiz(data.quiz);
            } else {
                setQuiz([]); // Handle error gracefully
            }
        } catch (err) { console.error(err); } finally { setLoading(false); }
    };

    const handleAnswer = (idx) => {
        setSelectedAnswer(idx);
        if (idx === quiz[currentQuestion].answer) setScore(s => s + 1);
    };

    const handleNext = () => {
        if (currentQuestion + 1 < quiz.length) {
            setCurrentQuestion(c => c + 1);
            setSelectedAnswer(null);
        } else {
            setQuizFinished(true);
        }
    };

    const handlePrevious = () => {
        if (currentQuestion > 0) {
            setCurrentQuestion(c => c - 1);
            // We lose selected answer state for previous questions in this simple setup
            // which prevents cheating the score, but we reset it for UI consistency
            setSelectedAnswer(null);
        }
    };

    return (
        <div>
            <div className="bot-bubble" onClick={() => setIsOpen(!isOpen)}>🤖</div>
            {isOpen && (
                <div className="floating-bot-window glass">
                    <div className="bot-header">
                        <span style={{ fontWeight: 800 }}>BookBuddy AI</span>
                        <div style={{ display: 'flex', gap: '0.75rem' }}>
                            <button className="pill active" style={{ padding: '4px 12px', fontSize: '0.75rem' }} onClick={() => mode === 'chat' ? startQuiz() : setMode('chat')}>
                                {mode === 'chat' ? '🎯 Start Quiz' : '💬 Chat Mode'}
                            </button>
                            <button onClick={() => setIsOpen(false)} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', fontSize: '1.25rem' }}>✕</button>
                        </div>
                    </div>

                    <div style={{ flex: 1, overflowY: 'auto', padding: '1.5rem' }}>
                        {mode === 'chat' ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                {history.length === 0 && <p style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '2rem' }}>Hi! {activeBookId ? 'Ask me anything about this book!' : 'I can answer questions across all your summarized books. Ask me anything!'}</p>}
                                {history.map((msg, i) => (
                                    <div key={i} className={`chat-message ${msg.role}`} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                        <span style={{ fontSize: '0.95rem', lineHeight: '1.5' }}>{msg.text}</span>
                                        <span style={{ fontSize: '0.7rem', opacity: 0.7, alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
                                            {msg.role === 'user' ? 'You' : 'BookBuddy AI'}
                                        </span>
                                    </div>
                                ))}
                                {loading && (
                                    <div className="chat-message bot" style={{ fontSize: '0.9rem' }}>
                                        <div className="typing-indicator">
                                            <span></span><span></span><span></span>
                                        </div>
                                    </div>
                                )}
                                <div ref={chatContextRef} />
                            </div>
                        ) : mode === 'select_book' ? (
                            <div style={{ padding: '0.5rem' }}>
                                {loading ? <div className="loading-spinner" style={{ borderColor: 'var(--accent-blue)', margin: '2rem auto' }}></div> : (
                                    <div>
                                        <h4 style={{ marginBottom: '1.5rem', textAlign: 'center' }}>Select a book for the quiz:</h4>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                            {libraryBooks.length === 0 && <p style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>No books available.</p>}
                                            {libraryBooks.map(b => (
                                                <div
                                                    key={b.book_id}
                                                    className="quiz-option glass"
                                                    onClick={() => startQuiz(b.book_id)}
                                                    style={{ cursor: 'pointer', textAlign: 'center', fontWeight: '600' }}
                                                >
                                                    {b.title}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div style={{ padding: '0.5rem' }}>
                                {loading ? <div className="loading-spinner" style={{ borderColor: 'var(--accent-blue)', margin: '2rem auto' }}></div> : (
                                    quizFinished ? (
                                        <div style={{ textAlign: 'center' }}>
                                            <h3 style={{ fontFamily: 'var(--serif-font)' }}>Quiz Completed!</h3>
                                            <p style={{ fontSize: '3rem', margin: '2rem 0' }}>{score} / {quiz.length}</p>
                                            <button className="btn-generate" style={{ padding: '0.75rem 2rem', marginTop: 0 }} onClick={() => startQuiz()}>Try Again</button>
                                        </div>
                                    ) : (
                                        quiz && quiz[currentQuestion] ? (
                                            <div>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                                                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Question {currentQuestion + 1} of {quiz.length}</span>
                                                </div>
                                                <h4 style={{ marginBottom: '1.5rem', lineHeight: '1.4' }}>Q: {quiz[currentQuestion].question}</h4>
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
                                                    {quiz[currentQuestion].options.map((opt, i) => (
                                                        <div key={i} className={`quiz-option glass ${selectedAnswer !== null ? (i === quiz[currentQuestion].answer ? 'correct' : (i === selectedAnswer ? 'wrong' : '')) : ''}`} onClick={() => selectedAnswer === null && handleAnswer(i)}>
                                                            {opt}
                                                        </div>
                                                    ))}
                                                </div>

                                                {/* Navigation Buttons (Only visible after answering) */}
                                                {selectedAnswer !== null && (
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1rem' }}>
                                                        <button
                                                            onClick={handlePrevious}
                                                            disabled={currentQuestion === 0}
                                                            style={{
                                                                padding: '0.5rem 1rem',
                                                                borderRadius: '8px',
                                                                border: '1px solid var(--border-glass)',
                                                                background: currentQuestion === 0 ? 'transparent' : 'white',
                                                                opacity: currentQuestion === 0 ? 0.5 : 1,
                                                                cursor: currentQuestion === 0 ? 'not-allowed' : 'pointer',
                                                                fontWeight: 600
                                                            }}
                                                        >
                                                            ← Previous
                                                        </button>
                                                        <button
                                                            className="btn-primary"
                                                            onClick={handleNext}
                                                            style={{ padding: '0.5rem 1.5rem', margin: 0 }}
                                                        >
                                                            {currentQuestion + 1 === quiz.length ? 'Finish Quiz' : 'Next →'}
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <div style={{ textAlign: 'center', padding: '2rem' }}>
                                                <p style={{ color: 'var(--text-secondary)' }}>Could not load quiz questions.</p>
                                            </div>
                                        )
                                    )
                                )}
                            </div>
                        )}
                    </div>

                    {mode === 'chat' && (
                        <form onSubmit={handleChat} style={{ padding: '1.5rem', background: 'white', borderTop: '1px solid var(--border-glass)', display: 'flex', gap: '0.75rem' }}>
                            <input className="chat-input glass" style={{ fontSize: '0.9rem' }} placeholder="Ask AI Assistant..." value={query} onChange={e => setQuery(e.target.value)} />
                            <button className="btn-chat-send" style={{ borderRadius: '10px' }}>→</button>
                        </form>
                    )}
                </div>
            )}
        </div>
    );
}

export default FloatingBot;
