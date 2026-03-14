import React, { useState, useEffect } from 'react';
import { API_URL } from '../config';

function AdminDashboard({ user_id }) {
    const [users, setUsers] = useState([]);
    const [books, setBooks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [view, setView] = useState('users');

    useEffect(() => {
        const fetchData = async () => {
            try {
                const uR = await fetch(`${API_URL}/admin/users?admin_id=${user_id}`);
                setUsers(await uR.json());
                const bR = await fetch(`${API_URL}/admin/books?admin_id=${user_id}`);
                setBooks(await bR.json());
            } catch (err) { console.error(err); } finally { setLoading(false); }
        };
        fetchData();
    }, [user_id]);

    const deleteUser = async (targetUserId) => {
        if (targetUserId === user_id) {
            alert("You cannot delete your own admin account.");
            return;
        }
        if (!confirm("Are you sure you want to delete this user? All their books and summaries will be lost.")) return;
        try {
            const res = await fetch(`${API_URL}/admin/users/${targetUserId}?admin_id=${user_id}`, { method: 'DELETE' });
            if (res.ok) {
                setUsers(users.filter(u => u.user_id !== targetUserId));
            } else {
                const data = await res.json();
                alert(data.detail || "Error deleting user");
            }
        } catch (e) {
            console.error(e);
            alert("Connection error.");
        }
    };

    const deleteBook = async (bookId) => {
        if (!confirm("Are you sure you want to delete this book?")) return;
        try {
            const res = await fetch(`${API_URL}/admin/books/${bookId}?admin_id=${user_id}`, { method: 'DELETE' });
            if (res.ok) {
                setBooks(books.filter(b => b.book_id !== bookId));
            } else {
                const data = await res.json();
                alert(data.detail || "Error deleting book");
            }
        } catch (e) {
            console.error(e);
            alert("Connection error.");
        }
    };

    if (loading) return <div style={{ textAlign: 'center', padding: '5rem' }}><div className="loading-spinner" style={{ borderColor: 'var(--accent-blue)', margin: '0 auto' }}></div></div>;

    return (
        <div className="input-card glass">
            <h2 className="card-title">System Administration</h2>
            <div className="nav-pills" style={{ justifyContent: 'flex-start', marginBottom: '3rem' }}>
                <button className={`nav-pill ${view === 'users' ? 'active' : ''}`} onClick={() => setView('users')}>Users ({users.length})</button>
                <button className={`nav-pill ${view === 'books' ? 'active' : ''}`} onClick={() => setView('books')}>Books ({books.length})</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', marginBottom: '3rem' }}>
                <div className="admin-stat glass">
                    <p style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>Total Knowledge Seekers</p>
                    <h3>{users.length}</h3>
                </div>
                <div className="admin-stat glass">
                    <p style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>Intellectual Assets</p>
                    <h3>{books.length}</h3>
                </div>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--border-glass)' }}>
                        <th style={{ padding: '1rem' }}>{view === 'users' ? 'User Identity' : 'Intel Asset'}</th>
                        <th style={{ padding: '1rem' }}>{view === 'users' ? 'Access Level' : 'Custodian'}</th>
                        <th style={{ padding: '1rem', textAlign: 'right' }}>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {view === 'users' ?
                        users.map(u => <tr key={u.user_id} style={{ borderBottom: '1px solid var(--border-glass)' }}>
                            <td style={{ padding: '1.25rem' }}><strong>{u.name}</strong> (@{u.username})<br /><small>{u.email}</small></td>
                            <td style={{ padding: '1rem' }}><span className="pill" style={{ background: u.role === 'admin' ? '#fee2e2' : 'var(--accent-blue-light)', color: u.role === 'admin' ? '#ef4444' : 'var(--accent-blue)' }}>{u.role}</span></td>
                            <td style={{ padding: '1rem', textAlign: 'right' }}><button className="pill" style={{ background: '#fee2e2', color: '#ef4444', padding: '0.4rem 0.8rem', fontSize: '0.85rem' }} onClick={() => deleteUser(u.user_id)}>Delete</button></td>
                        </tr>) :
                        books.map(b => <tr key={b.book_id} style={{ borderBottom: '1px solid var(--border-glass)' }}>
                            <td style={{ padding: '1.25rem' }}><strong>{b.title}</strong><br /><small>{b.author}</small></td>
                            <td style={{ padding: '1rem' }}>{b.users?.name || 'Unknown'}</td>
                            <td style={{ padding: '1rem', textAlign: 'right' }}><button className="pill" style={{ background: '#fee2e2', color: '#ef4444', padding: '0.4rem 0.8rem', fontSize: '0.85rem' }} onClick={() => deleteBook(b.book_id)}>Delete</button></td>
                        </tr>)
                    }
                </tbody>
            </table>
        </div>
    );
}

export default AdminDashboard;
