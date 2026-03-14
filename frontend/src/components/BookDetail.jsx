import React, { useState, useEffect, useRef } from 'react';
import mermaid from 'mermaid';
import { API_URL } from '../config';
import { IconDownload } from './Icons';
import { jsPDF } from 'jspdf';

function BookDetail({ book, user_id, initialDetails, onBack, isStreaming, isInline = false }) {
    const [detailTab, setDetailTab] = useState('summary');
    const [bookDetails, setBookDetails] = useState(initialDetails || null);
    const [chunks, setChunks] = useState([]);
    const [selectedSource, setSelectedSource] = useState(null);
    const [chatQuery, setChatQuery] = useState("");
    const [chatHistory, setChatHistory] = useState([]);
    const [chatLoading, setChatLoading] = useState(false);
    const [mindmapString, setMindmapString] = useState("");
    const [mmLoading, setMMLoading] = useState(false);
    const [fetchLoading, setFetchLoading] = useState(!initialDetails && !book.summary);
    const mmRef = useRef(null);
    const chatEndRef = useRef(null);

    const scrollToBottom = () => {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        if (detailTab === 'chat') {
            scrollToBottom();
        }
    }, [chatHistory, detailTab, chatLoading]);

    useEffect(() => {
        const loadDetails = async () => {
            // Don't fetch if we're currently streaming the summary
            if (isStreaming || (!book.book_id || book.book_id === 'null')) return;
            setFetchLoading(true);
            try {
                const res = await fetch(`${API_URL}/summaries/${book.book_id}?user_id=${user_id}`);
                const data = await res.json();
                if (data && data.length > 0) {
                    setBookDetails({
                        summary: data[0].summary_text,
                        summary_type: data[0].summary_type || 'detailed',
                        raw_text: data[0].raw_text || "",
                        mindmap: data[0].mindmap || ""
                    });
                    setChunks(data[0].chunks || []);
                    if (data[0].mindmap) {
                        setMindmapString(data[0].mindmap);
                    }
                } else {
                    // Fallback if no summaries found but we have the summary from props
                    setBookDetails(prev => ({
                        ...prev,
                        summary: prev?.summary || initialDetails?.summary || "No summary found.",
                        raw_text: prev?.raw_text || initialDetails?.raw_text || "Raw text not loaded."
                    }));
                }
            } catch (err) {
                console.error(err);
            } finally {
                setFetchLoading(false);
            }
        };

        // Only load if we aren't streaming, or if we have no initial details
        if (book && book.book_id && book.book_id !== 'null' && !isStreaming) {
            // If we have initial details but no chunks, we might want to fetch chunks later
            // But for now, let's fetch if we're not streaming
            loadDetails();
        }
    }, [book.book_id, user_id, isStreaming]);

    // Sync streaming summary into bookDetails
    useEffect(() => {
        if (initialDetails && initialDetails.summary) {
            setBookDetails(prev => ({
                ...(prev || {}),
                summary: initialDetails.summary,
                raw_text: initialDetails.raw_text || prev?.raw_text
            }));
        }
    }, [initialDetails?.summary, initialDetails?.raw_text]);

    useEffect(() => {
        if (detailTab === 'mindmap' && mindmapString && mmRef.current) {
            mmRef.current.removeAttribute('data-processed');
            mermaid.contentLoaded();
        }
    }, [detailTab, mindmapString]);

    useEffect(() => {
        setSelectedSource(null);
        setMindmapString("");
        setMMLoading(false);
    }, [book?.book_id]);

    const loadMindmap = async () => {
        if (mindmapString || !book.book_id || book.book_id === 'null') return;
        setMMLoading(true);
        try {
            const res = await fetch(`${API_URL}/mindmap?book_id=${book.book_id}&user_id=${user_id}`);
            const data = await res.json();
            if (res.ok) {
                setMindmapString(data.mindmap);
                setBookDetails(prev => ({
                    ...(prev || {}),
                    mindmap: data.mindmap || prev?.mindmap || ""
                }));
            } else {
                console.error("Mindmap error:", data.detail);
                setMindmapString("Error loading concepts.");
            }
        } catch (err) {
            console.error(err);
            setMindmapString("Connection error.");
        } finally {
            setMMLoading(false);
        }
    };

    const handleChatSubmit = async (e) => {
        e.preventDefault();
        if (!chatQuery.trim() || chatLoading) return;
        const userMsg = chatQuery; setChatQuery("");
        setChatHistory(prev => [...prev, { role: 'user', text: userMsg }]);
        setChatLoading(true);
        try {
            const res = await fetch(`${API_URL}/chat?book_id=${book.book_id}&user_id=${user_id}&query=${encodeURIComponent(userMsg)}`);
            const data = await res.json();
            setChatHistory(prev => [...prev, { role: 'bot', text: data.answer }]);
        } catch (err) { setChatHistory(prev => [...prev, { role: 'bot', text: "Error connecting to AI Buddy." }]); }
        finally { setChatLoading(false); }
    };

    const downloadFile = (content, filename, contentType) => {
        const blob = new Blob([content], { type: contentType });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const downloadSummaryPDF = () => {
        const doc = new jsPDF();
        const pageWidth = doc.internal.pageSize.getWidth();
        const margin = 20;
        const maxWidth = pageWidth - (margin * 2);

        doc.setFontSize(22);
        doc.text(book.title, margin, 20);

        doc.setFontSize(14);
        doc.setTextColor(100);
        doc.text(`By ${book.author || 'Unknown'}`, margin, 30);

        doc.setDrawColor(200);
        doc.line(margin, 35, pageWidth - margin, 35);

        doc.setFontSize(12);
        doc.setTextColor(0);
        const splitText = doc.splitTextToSize(bookDetails.summary, maxWidth);
        doc.text(splitText, margin, 45);

        doc.save(`${book.title}_Summary.pdf`);
    };

    const downloadMindmapPNG = () => {
        const svgElement = mmRef.current?.querySelector('svg');
        if (!svgElement) return;

        const svgData = new XMLSerializer().serializeToString(svgElement);
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        const img = new Image();

        const svgSize = svgElement.getBoundingClientRect();
        canvas.width = svgSize.width * 2; // Scale for better quality
        canvas.height = svgSize.height * 2;

        img.onload = () => {
            ctx.fillStyle = "white";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const pngUrl = canvas.toDataURL("image/png");

            const downloadLink = document.createElement("a");
            downloadLink.href = pngUrl;
            downloadLink.download = `${book.title}_Mindmap.png`;
            document.body.appendChild(downloadLink);
            downloadLink.click();
            document.body.removeChild(downloadLink);
        };

        img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
    };

    const renderChatMessages = (messages, isLoading) => (
        <div style={{ display: 'flex', flexDirection: 'column', padding: '1rem', gap: '1rem' }}>
            {messages.length === 0 && <p style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '2rem' }}>Ask me anything about "{book?.title || 'your library'}"</p>}
            {messages.map((msg, i) => (
                <div key={i} className={`chat-message ${msg.role}`} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span style={{ fontSize: '0.95rem', lineHeight: '1.5' }}>{msg.text}</span>
                    <span style={{ fontSize: '0.7rem', opacity: 0.7, alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
                        {msg.role === 'user' ? 'You' : 'BookBuddy AI'}
                    </span>
                </div>
            ))}
            {isLoading && (
                <div className="chat-message bot">
                    <div className="typing-indicator">
                        <span></span><span></span><span></span>
                    </div>
                </div>
            )}
            <div ref={chatEndRef} />
        </div>
    );

    if (fetchLoading) return <div className="container" style={{ textAlign: 'center' }}><div className="loading-spinner" style={{ borderColor: 'var(--accent-blue)', margin: '10rem auto' }}></div></div>;

    return (
        <div className="input-card glass">
            {onBack && !isInline && <button className="pill" onClick={onBack} style={{ marginBottom: '2rem' }}>← Back to Library</button>}
            {!isInline && <h2 className="card-title" style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>{book.title}</h2>}
            {!isInline && <p style={{ color: 'var(--text-secondary)', marginBottom: '3rem', fontWeight: 600 }}>By {book.author || 'Unknown'}</p>}

            {!isInline && (
                <div className="sub-nav">
                    <div className={`sub-nav-item ${detailTab === 'summary' ? 'active' : ''}`} onClick={() => setDetailTab('summary')}>📖 Summary</div>
                    <div className={`sub-nav-item ${detailTab === 'source' ? 'active' : ''}`} onClick={() => setDetailTab('source')}>📄 Source Content</div>
                    <div className={`sub-nav-item ${detailTab === 'mindmap' ? 'active' : ''}`} onClick={() => { setDetailTab('mindmap'); loadMindmap(); }}>🗺️ Concept Map</div>
                    <div className={`sub-nav-item ${detailTab === 'chat' ? 'active' : ''}`} onClick={() => setDetailTab('chat')}>💬 Book Buddy</div>
                </div>
            )}

            {detailTab === 'summary' && bookDetails && (
                <div style={{ position: 'relative' }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem', gap: '1rem' }}>
                        <button
                            className="pill"
                            onClick={downloadSummaryPDF}
                            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--accent-blue)', color: 'white', border: 'none' }}
                        >
                            <IconDownload /> Download PDF
                        </button>
                        <button
                            className="pill"
                            onClick={() => downloadFile(bookDetails.summary, `${book.title}_Summary.txt`, 'text/plain')}
                            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'rgba(255,255,255,0.2)', color: 'var(--text-primary)', border: '1px solid var(--border-glass)' }}
                        >
                            <IconDownload /> Text File
                        </button>
                    </div>
                    <div style={{ fontFamily: 'var(--serif-font)', fontSize: '1.25rem', lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>
                        {bookDetails.summary}
                    </div>
                </div>
            )}

            {detailTab === 'source' && bookDetails && (
                <div className="source-view">
                    <h3 style={{ fontFamily: 'var(--serif-font)', marginBottom: '1rem' }}>Source Sections</h3>
                    <div className="chunks-grid" style={{ display: 'grid', gap: '0.75rem', marginBottom: '1.5rem' }}>
                        <button
                            type="button"
                            className="glass"
                            onClick={() => setSelectedSource(selectedSource === 'raw' ? null : 'raw')}
                            style={{
                                padding: '0.85rem 1rem',
                                textAlign: 'left',
                                border: selectedSource === 'raw' ? '2px solid var(--accent-blue)' : '1px solid var(--border-glass)',
                                background: selectedSource === 'raw' ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.5)',
                                fontWeight: 700,
                                color: 'var(--text-primary)',
                                cursor: 'pointer'
                            }}
                        >
                            Raw Text
                        </button>
                        {chunks.map((_, i) => {
                            const segmentKey = `segment-${i}`;
                            const isActive = selectedSource === segmentKey;
                            return (
                                <button
                                    key={segmentKey}
                                    type="button"
                                    className="glass"
                                    onClick={() => setSelectedSource(isActive ? null : segmentKey)}
                                    style={{
                                        padding: '0.85rem 1rem',
                                        textAlign: 'left',
                                        border: isActive ? '2px solid var(--accent-blue)' : '1px solid var(--border-glass)',
                                        background: isActive ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.5)',
                                        fontWeight: 700,
                                        color: 'var(--text-primary)',
                                        cursor: 'pointer'
                                    }}
                                >
                                    Segment {i + 1}
                                </button>
                            );
                        })}
                    </div>
                    {selectedSource === 'raw' && (
                        <div className="glass" style={{ padding: '1.5rem', maxHeight: '420px', overflowY: 'auto', fontSize: '0.9rem', whiteSpace: 'pre-wrap', background: 'white' }}>
                            {bookDetails.raw_text || "Raw text not available."}
                        </div>
                    )}
                    {selectedSource?.startsWith('segment-') && (
                        <div className="glass" style={{ padding: '1.5rem', maxHeight: '420px', overflowY: 'auto', fontSize: '0.9rem', whiteSpace: 'pre-wrap', background: 'white' }}>
                            {chunks[Number(selectedSource.replace('segment-', ''))] || "Segment not available."}
                        </div>
                    )}
                </div>
            )}

            {detailTab === 'mindmap' && (
                <div>
                    {!mmLoading && mindmapString && (
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem', gap: '1rem' }}>
                            <button
                                className="pill"
                                onClick={downloadMindmapPNG}
                                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--accent-blue)', color: 'white', border: 'none' }}
                            >
                                <IconDownload /> Download Image (PNG)
                            </button>
                            <button
                                className="pill"
                                onClick={() => downloadFile(mindmapString, `${book.title}_Mindmap.mmd`, 'text/plain')}
                                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'rgba(255,255,255,0.2)', color: 'var(--text-primary)', border: '1px solid var(--border-glass)' }}
                            >
                                <IconDownload /> Mermaid Code
                            </button>
                        </div>
                    )}
                    <div className="diagram-container glass">
                        {mmLoading ? <div className="loading-spinner" style={{ borderColor: 'var(--accent-blue)' }}></div> :
                            <pre className="mermaid" ref={mmRef}>{mindmapString}</pre>}
                    </div>
                </div>
            )}

            {detailTab === 'chat' && (
                <div className="chat-interface">
                    <div className="chat-container glass" style={{ height: '400px', overflowY: 'auto', background: 'rgba(255, 255, 255, 0.4)', border: '1px solid var(--border-glass)' }}>
                        {renderChatMessages(chatHistory, chatLoading)}
                    </div>
                    <form onSubmit={handleChatSubmit} className="chat-input-row" style={{ marginTop: '1.5rem' }}>
                        <input className="chat-input glass" placeholder="What happens in chapter 3?" value={chatQuery} onChange={(e) => setChatQuery(e.target.value)} disabled={chatLoading} />
                        <button className="btn-chat-send" type="submit" disabled={chatLoading}>Ask</button>
                    </form>
                </div>
            )}
        </div>
    );
}

export default BookDetail;
