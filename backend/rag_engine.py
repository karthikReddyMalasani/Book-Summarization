import re
from typing import List, Dict
import collections
from transformers import pipeline
import torch
import threading

class RAGEngine:
    def __init__(self, summarizer):
        self.summarizer = summarizer
        self.qa_pipeline = None
        self.device = 0 if torch.cuda.is_available() else -1
        self._qa_lock = threading.Lock()

    def _get_qa_pipeline(self):
        if self.qa_pipeline is None:
            print("Loading QA model deepset/roberta-base-squad2...")
            import transformers
            transformers.logging.set_verbosity_error()
            self.qa_pipeline = pipeline(
                "question-answering", 
                model="deepset/roberta-base-squad2", 
                tokenizer="deepset/roberta-base-squad2",
                device=self.device
            )
        return self.qa_pipeline
    
    def _get_effective_model_max_len(self, tokenizer) -> int:
        model_max_len = getattr(tokenizer, "model_max_length", 1024) or 1024
        if model_max_len <= 0 or model_max_len > 16384:
            return 1024
        return int(model_max_len)

    def _chunk_for_qa(self, text: str, tokenizer, max_tokens: int, overlap: int = 64) -> List[str]:
        if not text:
            return [""]
        if max_tokens <= 0:
            return [text]

        token_ids = tokenizer.encode(text, add_special_tokens=False)
        if len(token_ids) <= max_tokens:
            return [text]

        overlap = max(0, min(overlap, max_tokens // 2))
        step = max(1, max_tokens - overlap)
        chunks = []
        start = 0

        while start < len(token_ids):
            end = min(start + max_tokens, len(token_ids))
            chunk_ids = token_ids[start:end]
            chunks.append(tokenizer.decode(chunk_ids, skip_special_tokens=True))
            if end == len(token_ids):
                break
            start += step

        return chunks

    def get_answer(self, book_text: str, query: str) -> str:
        """
        Simple keyword-based RAG to answer queries about the book.
        """
        if not book_text:
            return "I don't have enough context to answer that."
            
        # 1. Chunk the text into smaller segments for retrieval
        chunks = self.summarizer.get_chunks(book_text, chunk_size=300, overlap=50)
        
        # 2. Simple keyword matching to find the most relevant chunk
        query_words = set(re.findall(r'\w+', query.lower()))
        best_chunk = chunks[0] if chunks else ""
        max_overlap = -1
        
        for chunk in chunks:
            chunk_words = set(re.findall(r'\w+', chunk.lower()))
            overlap = len(query_words.intersection(chunk_words))
            if overlap > max_overlap:
                max_overlap = overlap
                best_chunk = chunk
        
        if not best_chunk:
            return "I couldn't find relevant information in this book."

        # 3. Use the QA pipeline to extract the answer from the best chunk
        qa_model = self._get_qa_pipeline()
        qa_tokenizer = qa_model.tokenizer
        model_max_len = self._get_effective_model_max_len(qa_tokenizer)
        query_tokens = qa_tokenizer.encode(query, add_special_tokens=False)
        max_context_tokens = max(128, model_max_len - len(query_tokens) - 16)
        context_chunks = self._chunk_for_qa(best_chunk, qa_tokenizer, max_context_tokens, overlap=64)
        try:
            best_result = None
            with self._qa_lock:
                for context in context_chunks:
                    result = qa_model(
                        question=query,
                        context=context,
                        max_seq_len=model_max_len,
                        doc_stride=min(128, max(16, max_context_tokens // 3))
                    )
                    if best_result is None or result["score"] > best_result["score"]:
                        best_result = result
            
            # Filter low confidence answers
            if not best_result or best_result['score'] < 0.0001:
                return "I couldn't find a confident answer in the text provided."
                
            return best_result['answer']
        except Exception as e:
            print(f"QA pipeline error: {e}")
            return "There was an error generating the answer."

    def get_global_answer(self, all_books_content: List[str], query: str) -> str:
        """
        Answers questions based on all books in the user's library.
        """
        combined_text = "\n\n".join(all_books_content)
        if not combined_text:
            return "Your library is empty. Please summarize some books first!"
        return self.get_answer(combined_text, query)

    def generate_quiz(self, book_text: str, num_questions: int = 5) -> List[Dict]:
        """
        Generates contextual multiple choice questions by extracting factual sentences.
        """
        if not book_text:
            return [{"question": "No content available for quiz.", "options": ["N/A"], "answer": 0}]

        clean_text = self.summarizer.preprocess_text(book_text)
        
        # 1. Split into sentences (simple regex split)
        sentences = re.split(r'(?<=[.!?])\s+', clean_text)
        
        # 2. Filter for 'fact-rich' sentences (between 60 and 200 chars, containing capitalized words)
        factual_sentences = [
            s for s in sentences 
            if 60 < len(s) < 250 and re.search(r'[A-Z]', s)
        ]
        
        if len(factual_sentences) < 5:
            # Fallback to themes if text is too short or lacks structure
            fallback_quiz = self._generate_theme_quiz(clean_text, num_questions)
            return fallback_quiz

        import random
        random.shuffle(factual_sentences)
        
        quiz = []
        # Use a portion for questions and the rest for distractors
        target_sentences = factual_sentences[:num_questions]
        potential_distractors = factual_sentences[num_questions:]
        
        for sentence in target_sentences:
            # Extract a 'theme' from the sentence (find capitalized words)
            matches = re.findall(r'\b[A-Z][a-z]+\b', sentence)
            
            # Filter out common sentence starters and short words
            stop_words = {"The", "A", "An", "In", "On", "At", "To", "It", "This", "That", "He", "She", "They", "We", "I", "You", "But", "And", "Or", "If", "When", "As", "For", "With", "By", "From"}
            valid_matches = [m for m in matches if m not in stop_words and len(m) > 3]
            
            # Sort by length to try and pick the most descriptive word
            valid_matches.sort(key=len, reverse=True)
            theme = valid_matches[0] if valid_matches else "the topic discussed"
            
            # The correct answer is the sentence itself (formatted nicely)
            correct_answer = sentence
            
            # Pick unique distractors from other factual sentences
            distractors = random.sample(
                potential_distractors, 
                min(3, len(potential_distractors))
            ) if len(potential_distractors) >= 3 else ["Not mentioned in the text.", "A detail from a different context.", "Informational filler."]

            options = [correct_answer] + distractors
            random.shuffle(options)
            correct_idx = options.index(correct_answer)
            
            quiz.append({
                "question": f"According to the text, what is significant about '{theme}'?",
                "options": options,
                "answer": correct_idx
            })
            
        return quiz

    def _generate_theme_quiz(self, clean_text: str, num_questions: int) -> List[Dict]:
        """Fallback theme-based generator."""
        phrases = re.findall(r'\b[A-Z][a-z]+\b', clean_text)
        concept_counts = collections.Counter(phrases)
        top_themes = [w for w, c in concept_counts.most_common(10) if len(w) > 4]
        
        if not top_themes:
            return [{"question": "What is the main subject?", "options": ["The provided text", "Unknown", "N/A", "Details"], "answer": 0}]
            
        quiz = []
        import random
        for theme in top_themes[:num_questions]:
            # Generate distinct distractors
            distractors = [t for t in top_themes if t != theme]
            random.shuffle(distractors)
            
            options = [
                f"It is a central concept related to {theme}.",
                f"It is a secondary theme related to {distractors[0] if len(distractors) > 0 else 'another topic'}.",
                f"It refers to the framework of {distractors[1] if len(distractors) > 1 else 'the text'}.",
                f"It describes the specific technical aspect of {distractors[2] if len(distractors) > 2 else 'the context'}."
            ]
            
            correct_text = options[0]
            random.shuffle(options)
            correct_idx = options.index(correct_text)

            quiz.append({
                "question": f"What role does '{theme}' play in this summary?",
                "options": options,
                "answer": correct_idx
            })
        return quiz

    def generate_mindmap(self, book_text: str) -> str:
        """
        Extracts key themes and generates a conceptual Mermaid.js diagram string.
        """
        if not book_text:
            return "graph TD\n  Start[Book] --> Content[No content found]"

        # 1. Preprocess
        clean_text = self.summarizer.preprocess_text(book_text)
        
        # 2. Extract concepts (looking for N-grams and prominent non-stop words)
        # We'll use a simple stop-word set to filter junk
        stop_words = {"the", "and", "this", "that", "with", "from", "they", "their", "there", "these", "which"}
        
        # Find capitalized phrases (often concepts or entities)
        # Matches "Artificial Intelligence", "Mark Watney", etc.
        phrases = re.findall(r'\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b', clean_text)
        
        # Also look for frequent long words (potential thematic concepts)
        words = re.findall(r'\b[a-z]{6,}\b', clean_text.lower())
        
        concept_counts = collections.Counter(phrases + words)
        
        # Filter and sort
        top_concepts = [c for c, count in concept_counts.most_common(12) if c.lower() not in stop_words]
        
        if not top_concepts:
            return "graph TD\n  Start[Book] --> Content[Insufficient concepts found]"
            
        # Sanitize concepts to prevent Mermaid syntax errors inside labels
        safe_concepts = [re.sub(r'\s+', ' ', c).replace('"', "'").replace('[', '(').replace(']', ')').strip() for c in top_concepts]

        # 3. Create a Mermaid graph using safe node IDs and labeled nodes
        mermaid_lines = ["graph TD"]
        
        # Root is the most frequent concept
        root_label = safe_concepts[0]
        mermaid_lines.append(f'  Root["{root_label}"]')
        
        # Divide remaining concepts into "Core Pillars" and "Details"
        pillars = safe_concepts[1:5]
        details = safe_concepts[5:]
        
        for idx, pillar_label in enumerate(pillars):
            p_id = f"P{idx}"
            mermaid_lines.append(f'  Root --> {p_id}["{pillar_label}"]')
            
            # Connect some details to pillars
            if idx < len(details):
                d_id = f"D{idx}"
                mermaid_lines.append(f'  {p_id} --- {d_id}["{details[idx]}"]')
            if idx + len(pillars) < len(details):
                d_id_extra = f"D{idx + len(pillars)}"
                mermaid_lines.append(f'  {p_id} --- {d_id_extra}["{details[idx+len(pillars)]}"]')
                
        return "\n".join(mermaid_lines)
