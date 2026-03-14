import React, { useState, useEffect } from 'react';
import { API_URL } from '../config';
import BookDetail from './BookDetail';

function HistoryView({ user_id, selectedBook, setSelectedBook }) {
    const [books, setBooks] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetch(`${API_URL}/books?user_id=${user_id}`)
            .then(res => res.json())
            .then(data => setBooks(data))
            .finally(() => setLoading(false));
    }, [user_id]);

    const handleDelete = async (e, bookId) => {
        e.stopPropagation(); // Prevent opening the book detail view
        if (!window.confirm("Are you sure you want to delete this book from your library?")) return;

        try {
            const response = await fetch(`${API_URL}/books/${bookId}?user_id=${user_id}`, {
                method: 'DELETE'
            });
            if (response.ok) {
                setBooks(books.filter(b => b.book_id !== bookId));
            } else {
                alert("Failed to delete book.");
            }
        } catch (error) {
            console.error("Error deleting book:", error);
            alert("Error deleting book.");
        }
    };

    if (selectedBook) return <BookDetail book={selectedBook} user_id={user_id} onBack={() => setSelectedBook(null)} />;
    if (loading) return <div style={{ textAlign: 'center', padding: '5rem' }}><div className="loading-spinner" style={{ borderColor: 'var(--accent-blue)', margin: '0 auto' }}></div></div>;

    return (
        <div>
            <h2 className="card-title" style={{ marginBottom: '3rem' }}>Your Intelligent Library</h2>
            <div className="history-grid">
                {books.length === 0 && <div className="glass animate-fade-in" style={{ padding: '4rem', textAlign: 'center', gridColumn: '1/-1' }}>No books yet. Start by summarizing one!</div>}
                {books.map((b, idx) => (
                    <div key={b.book_id} className="history-card glass animate-slide-up starts-hidden" style={{ animationDelay: `${idx * 100}ms` }} onClick={() => setSelectedBook(b)}>
                        <h3 style={{ fontFamily: 'var(--serif-font)', color: 'var(--accent-blue)', marginBottom: '0.5rem' }}>{b.title}</h3>
                        <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>By {b.author || 'Unknown'}</p>
                        <div style={{ marginTop: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: '#9ca3af' }}>{new Date(b.upload_date).toLocaleDateString()}</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <button
                                    onClick={(e) => handleDelete(e, b.book_id)}
                                    style={{
                                        background: 'transparent',
                                        border: '1px solid #ef4444',
                                        color: '#ef4444',
                                        padding: '0.25rem 0.5rem',
                                        borderRadius: '0.5rem',
                                        fontSize: '0.75rem',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s',
                                        zIndex: 10
                                    }}
                                    onMouseOver={(e) => { e.currentTarget.style.background = '#ef4444'; e.currentTarget.style.color = '#fff'; }}
                                    onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#ef4444'; }}
                                >
                                    Delete
                                </button>
                                <span className="pill">View Intel →</span>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

export default HistoryView;
