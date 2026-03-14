from transformers import BartTokenizer, BartForConditionalGeneration
import torch
import re
import threading

class Summarizer:
    def __init__(self):
        self.model_name = "sshleifer/distilbart-cnn-12-6"
        print(f"Loading model {self.model_name}...")
        self.tokenizer = BartTokenizer.from_pretrained(self.model_name)
        self.model = BartForConditionalGeneration.from_pretrained(self.model_name)
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model = self.model.to(self.device)
        self._lock = threading.Lock()
        print(f"Model loaded on {self.device}")
        self.model_name = "sshleifer/distilbart-cnn-12-6"
        print(f"Loading model {self.model_name}...")
        self.tokenizer = BartTokenizer.from_pretrained(self.model_name)
        self.model = BartForConditionalGeneration.from_pretrained(self.model_name)
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model = self.model.to(self.device)
        print(f"Model loaded on {self.device}")

    def preprocess_text(self, text):
        """
        Cleans the input text by removing extra spaces, newlines, and normalizing whitespace.
        Preserves punctuation.
        """
        if not text:
            return ""
        
        # Replace multiple newlines with a single space
        text = re.sub(r'\n+', ' ', text)
        
        # Replace multiple spaces with a single space
        text = re.sub(r'\s+', ' ', text)
        
        # Strip leading/trailing whitespace
        text = text.strip()
        
        return text

    def chunk_text(self, text, chunk_size=1024, overlap=100):
        """
        Splits text into chunks of tokens with overlap.
        """
        tokens = self.tokenizer.encode(text, add_special_tokens=False)
        total_length = len(tokens)
        
        if total_length <= chunk_size:
            return [text]
            
        chunks = []
        start = 0
        
        while start < total_length:
            end = min(start + chunk_size, total_length)
            chunk_tokens = tokens[start:end]
            chunk_text = self.tokenizer.decode(chunk_tokens, skip_special_tokens=True)
            chunks.append(chunk_text)
            
            if end == total_length:
                break
                
            start += (chunk_size - overlap)
            
        return chunks

    def get_chunks(self, text, chunk_size=1024, overlap=100):
        """
        Returns the text chunks for storage.
        """
        clean_text = self.preprocess_text(text)
        return self.chunk_text(clean_text, chunk_size, overlap)

    def summarize(self, text, summary_type="detailed", chunk_size=1024, overlap=100):
        """
        Summarizes the text using BART. Handles long text by chunking.
        Yields summaries for each chunk according to the summary_type.
        """
        # Define parameters based on summary_type
        if summary_type == "concise":
            max_length = 80
            min_length = 20
        elif summary_type == "detailed":
            max_length = 250
            min_length = 100
        else: # Default/bullets
            max_length = 150
            min_length = 40

        print(f"Preprocessing text for {summary_type} summary...")
        clean_text = self.preprocess_text(text)
        
        print("Chunking text...")
        chunks = self.chunk_text(clean_text, chunk_size=chunk_size, overlap=overlap)
        print(f"Text split into {len(chunks)} chunks.")
        
        import time
        start_time = time.time()
        output_tokens = []
        original_words_count = len(text.split())

        yield "### Summary is done by chunks\n\n"

        for i, chunk in enumerate(chunks):
            print(f"Summarizing chunk {i+1}/{len(chunks)}...")
            inputs = self.tokenizer(
                chunk, 
                return_tensors="pt", 
                max_length=1024, 
                truncation=True
            ).to(self.device)
            
            input_length = inputs.input_ids.shape[1]
            # Avoid forcing the model to hallucinate if the chunk is shorter than min_length
            current_min_length = min(min_length, max(5, input_length // 2))
            
            chunk_start = time.time()
            with self._lock:
                summary_ids = self.model.generate(
                    inputs.input_ids, 
                    attention_mask=inputs.attention_mask,
                    num_beams=4, 
                    max_length=max_length, 
                    min_length=current_min_length, 
                    early_stopping=True
                )
            chunk_time = time.time() - chunk_start
            
            summary = self.tokenizer.decode(summary_ids[0], skip_special_tokens=True)
            output_tokens.append(summary)
            
            print(f"    - Chunk {i+1} completed in {chunk_time:.2f}s (Generated {len(summary.split())} words)")
            
            if summary_type == "bullets":
                sentences = re.split(r'(?<=[.!?]) +', summary)
                summary = "\n".join([f"• {s.strip()}" for s in sentences if s.strip()])
            
            yield summary + "\n\n"

        total_time = time.time() - start_time
        full_summary_words = len(" ".join(output_tokens).split())
        
        reduction = 100 - (full_summary_words / original_words_count) * 100 if original_words_count > 0 else 0
        
        print(f"\n" + "="*40)
        print(f"SUMMARY COMPLETE ({summary_type.upper()})")
        print(f"Total processing time : {total_time:.2f} seconds")
        print(f"Original word/chunknt: {original_words_count} words / {len(chunks)} chunks")
        print(f"Output word count     : {full_summary_words} words")
        if reduction > 0:
            print(f"Compression achieved  : {reduction:.1f}% reduced")
        else:
            print(f"Compression achieved  : No reduction (Input too short/Invalid)")
        print(f"="*40 + "\n")
