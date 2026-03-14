from fastapi import FastAPI, UploadFile, File, HTTPException, Form
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from summarizer import Summarizer
import uvicorn
import shutil
import os
from pypdf import PdfReader
from fastapi.responses import StreamingResponse
from typing import Optional, List
import asyncio
from supabase import create_client, Client
from dotenv import load_dotenv
import bcrypt
from rag_engine import RAGEngine
from contextlib import asynccontextmanager
import concurrent.futures
import io

# Load environment variables
load_dotenv()

# Global variables for models
summarizer = None
rag_engine = None

# Custom thread pool for heavy ML tasks to prevent blocking FastAPI's default worker pool
ml_executor = concurrent.futures.ThreadPoolExecutor(max_workers=4)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Load the Summarizer ML model on startup
    global summarizer
    print("Initializing Machine Learning Models...")
    summarizer = Summarizer()
    print("Summarizer model loaded successfully!")
    yield
    print("Shutting down models...")
    summarizer = None
    ml_executor.shutdown(wait=True)
    
# Lazy initialization helper for RAGEngine
def get_rag_engine():
    global rag_engine
    if rag_engine is None:
        print("Lazy-loading RAGEngine...")
        rag_engine = RAGEngine(summarizer)
    return rag_engine

app = FastAPI(title="Book Summarizer API", lifespan=lifespan)

# Password hashing setup
def get_password_hash(password: str):
    # Bcrypt has a 72-byte limit for passwords.
    password_bytes = password[:72].encode('utf-8')
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password_bytes, salt).decode('utf-8')

def verify_password(plain_password: str, hashed_password: str):
    password_bytes = plain_password[:72].encode('utf-8')
    hashed_bytes = hashed_password.encode('utf-8')
    return bcrypt.checkpw(password_bytes, hashed_bytes)

# Supabase Setup
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY") # Use service role for backend operations

if not SUPABASE_URL or not SUPABASE_KEY:
    print("Warning: Supabase credentials not found. Database features will be disabled.")
    supabase: Optional[Client] = None
else:
    supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

async def retry_supabase_call(func, max_retries=3, delay=1):
    """
    Retries a Supabase execution call to handle transient network timeouts.
    """
    for attempt in range(max_retries):
        try:
            return await asyncio.to_thread(func.execute)
        except Exception as e:
            if "10060" in str(e) or "Timeout" in str(e):
                if attempt < max_retries - 1:
                    print(f"Supabase connection attempt {attempt+1} failed. Retrying in {delay}s...")
                    await asyncio.sleep(delay)
                    continue
            raise e

# Allow CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["*"],
)



class BookRecord(BaseModel):
    book_id: str
    title: str
    author: Optional[str]
    upload_date: str

class UserRegister(BaseModel):
    name: str
    username: str
    email: str
    password: str

class UserLogin(BaseModel) :
    login_identifier: str # Can be email or username
    password: str

# Mount static files
app.mount("/static", StaticFiles(directory=os.path.join(os.path.dirname(os.path.dirname(__file__)), "frontend")), name="static")

@app.get("/")
async def read_root():
    # Serve index.html from frontend folder
    frontend_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "frontend", "index.html")
    if os.path.exists(frontend_path):
        return FileResponse(frontend_path)
    return {"message": "Welcome to the Book Summarizer API. Interface not found."}

@app.post("/register")
async def register(user: UserRegister):
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured")
    
    hashed_password = get_password_hash(user.password)
    try:
        response = supabase.table("users").insert({
            "name": user.name,
            "username": user.username,
            "email": user.email,
            "password_hash": hashed_password,
            "role": "user"
        }).execute()
        return {"message": "User registered successfully", "user": response.data[0]}
    except Exception as e:
        error_str = str(e).lower()
        if "users_email_key" in error_str:
            raise HTTPException(status_code=400, detail="Email already registered")
        if "users_username_key" in error_str:
            raise HTTPException(status_code=400, detail="Username already taken")
        raise HTTPException(status_code=500, detail=f"Registration failed: {e}")

@app.post("/login")
async def login(user: UserLogin):
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured")
    
    try:
        # Check by email or username
        response = supabase.table("users").select("*").or_(f"email.eq.{user.login_identifier},username.eq.{user.login_identifier}").execute()
        
        if not response.data:
            raise HTTPException(status_code=401, detail="Invalid credentials")
        
        db_user = response.data[0]
        if not verify_password(user.password, db_user["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid credentials")
        
        return {
            "user_id": db_user["user_id"],
            "name": db_user["name"],
            "username": db_user["username"],
            "email": db_user["email"],
            "role": db_user["role"]
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Login failed: {e}")

class UserUpdate(BaseModel):
    username: str

@app.patch("/users/{user_id}")
async def update_user(user_id: str, update: UserUpdate):
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured")
    
    try:
        # Check if the username is already taken by another user
        existing = supabase.table("users").select("user_id").eq("username", update.username).execute()
        if existing.data and existing.data[0]["user_id"] != user_id:
            raise HTTPException(status_code=400, detail="Username already taken")
            
        response = supabase.table("users").update({"username": update.username}).eq("user_id", user_id).execute()
        if not response.data:
            raise HTTPException(status_code=404, detail="User not found")
            
        return {"message": "Username updated successfully", "username": update.username}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Update failed: {e}")

@app.get("/books", response_model=List[BookRecord])
async def get_books(user_id: str):
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured")
    
    # Strictly filter by the user_id provided
    query = supabase.table("books") \
        .select("*") \
        .eq("uploaded_by", user_id) \
        .order("upload_date", desc=True)
        
    response = await retry_supabase_call(query)
    
    return response.data

@app.delete("/books/{book_id}")
async def delete_book(book_id: str, user_id: str):
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured")
    
    # Verify ownership
    query = supabase.table("books").select("uploaded_by").eq("book_id", book_id)
    check = await retry_supabase_call(query)
    if not check.data:
        raise HTTPException(status_code=404, detail="Book not found")
    
    if check.data[0]["uploaded_by"] != user_id:
        raise HTTPException(status_code=403, detail="Not authorized to delete this book")
    
    # Delete the book - triggers cascade for raw_text and summaries
    del_query = supabase.table("books").delete().eq("book_id", book_id)
    await retry_supabase_call(del_query)
    return {"message": "Book deleted successfully"}

@app.get("/summaries/{book_id}")
async def get_summaries(book_id: str, user_id: str):
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured")
    
    try:
        # Verify ownership with retry
        check_response = await retry_supabase_call(
            supabase.table("books").select("uploaded_by").eq("book_id", book_id)
        )
        if not check_response.data:
            raise HTTPException(status_code=404, detail="Book not found")
            
        if check_response.data[0]["uploaded_by"] != user_id:
            # Check for admin
            admin_check = await retry_supabase_call(supabase.table("users").select("role").eq("user_id", user_id))
            is_admin = admin_check.data and admin_check.data[0]["role"] == "admin"
            if not is_admin:
                raise HTTPException(status_code=403, detail="Unauthorized")
        
        # Fetch summaries with retry
        summ_response = await retry_supabase_call(
            supabase.table("summaries").select("*").eq("book_id", book_id)
        )
        
        # Fetch raw text with retry
        raw_response = await retry_supabase_call(
            supabase.table("raw_text").select("full_text").eq("book_id", book_id)
        )
        raw_text = raw_response.data[0]["full_text"] if raw_response.data else ""
        
        # Combine them
        result = []
        for item in summ_response.data:
            flattened = item.copy()
            flattened["raw_text"] = raw_text
            result.append(flattened)
            
        return result
    except Exception as e:
        if isinstance(e, HTTPException):
            raise e
        print(f"Error fetching summaries: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/chat")
async def chat_with_book(book_id: str, query: str, user_id: str):
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured")
    
    try:
        # Verify ownership
        check = await retry_supabase_call(supabase.table("books").select("uploaded_by").eq("book_id", book_id))
        if not check.data or check.data[0]["uploaded_by"] != user_id:
            raise HTTPException(status_code=403, detail="Unauthorized")

        # Fetch book text
        raw_response = await retry_supabase_call(supabase.table("raw_text").select("full_text").eq("book_id", book_id))
        if not raw_response.data:
            raise HTTPException(status_code=404, detail="Book text not found")
        book_text = raw_response.data[0]["full_text"]
        
        
        # Get answer from RAG engine asynchronously using dedicated ML pool
        engine = get_rag_engine()
        loop = asyncio.get_running_loop()
        answer = await loop.run_in_executor(ml_executor, engine.get_answer, book_text, query)
        return {"answer": answer}
    except Exception as e:
        if isinstance(e, HTTPException):
            raise e
        print(f"Chat error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/global-chat")
async def global_chat(user_id: str, query: str):
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured")
    
    try:
        # Get all books for the user with retry
        books = await retry_supabase_call(supabase.table("books").select("book_id").eq("uploaded_by", user_id))
        if not books.data:
            return {"answer": "You haven't summarized any books yet! Once you do, I can answer questions about your entire library."}
        
        # Fetch all book texts with retry
        book_ids = [b['book_id'] for b in books.data]
        raw_texts = await retry_supabase_call(supabase.table("raw_text").select("full_text").in_("book_id", book_ids))
        
        all_content = [b['full_text'] for b in raw_texts.data if b.get('full_text')]
        engine = get_rag_engine()
        loop = asyncio.get_running_loop()
        answer = await loop.run_in_executor(ml_executor, engine.get_global_answer, all_content, query)
        return {"answer": answer}
    except Exception as e:
        if isinstance(e, HTTPException):
            raise e
        print(f"Global chat error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/quiz")
async def get_quiz(user_id: str, book_id: str = None):
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured")
        
    try:
        if book_id:
            # Quiz for specific book - Verify ownership
            check = await retry_supabase_call(supabase.table("books").select("uploaded_by").eq("book_id", book_id))
            if not check.data or check.data[0]["uploaded_by"] != user_id:
                raise HTTPException(status_code=403, detail="Unauthorized")
                
            raw_response = await retry_supabase_call(supabase.table("raw_text").select("full_text").eq("book_id", book_id))
            if not raw_response.data:
                raise HTTPException(status_code=404, detail="Book text not found")
            content = raw_response.data[0]['full_text']
        else:
            # Quiz from all books
            books = await retry_supabase_call(supabase.table("books").select("book_id").eq("uploaded_by", user_id))
            if not books.data:
                raise HTTPException(status_code=400, detail="No books summarized yet")
            
            book_ids = [b['book_id'] for b in books.data]
            raw_texts = await retry_supabase_call(supabase.table("raw_text").select("full_text").in_("book_id", book_ids))
            all_content = [b["full_text"] for b in raw_texts.data if b.get("full_text")]
            if not all_content:
                raise HTTPException(status_code=404, detail="Book text not found")
            content = "\n\n".join(all_content)
        engine = get_rag_engine()
        loop = asyncio.get_running_loop()
        quiz_data = await loop.run_in_executor(ml_executor, engine.generate_quiz, content)
        return {"quiz": quiz_data}
    except Exception as e:
        if isinstance(e, HTTPException):
            raise e
        print(f"Quiz error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/mindmap")
async def get_book_mindmap(book_id: str, user_id: str):
    if not book_id or book_id == "null":
        raise HTTPException(status_code=400, detail="Invalid book_id")
    
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured")
    
    try:
        # Verify ownership
        check = await retry_supabase_call(supabase.table("books").select("uploaded_by").eq("book_id", book_id))
        if not check.data or check.data[0]["uploaded_by"] != user_id:
            raise HTTPException(status_code=403, detail="Unauthorized")

        # Return cached mindmap if it already exists
        try:
            cached_rows = await retry_supabase_call(
                supabase.table("summaries")
                .select("mindmap, created_at")
                .eq("book_id", book_id)
                .order("created_at", desc=True)
            )
            for row in (cached_rows.data or []):
                cached_mindmap = row.get("mindmap")
                if cached_mindmap and cached_mindmap.strip():
                    return {"mindmap": cached_mindmap, "cached": True}
        except Exception as cache_error:
            # Fall back to on-demand generation if cache column/query is unavailable.
            print(f"Mindmap cache lookup skipped: {cache_error}")

        # Fetch book text
        raw_response = await retry_supabase_call(supabase.table("raw_text").select("full_text").eq("book_id", book_id))
        if not raw_response.data:
            raise HTTPException(status_code=404, detail="Book text not found")
        
        book_text = raw_response.data[0]["full_text"]
        
        # Generate mindmap asynchronously
        engine = get_rag_engine()
        loop = asyncio.get_running_loop()
        mindmap_string = await loop.run_in_executor(ml_executor, engine.generate_mindmap, book_text)

        # Save generated mindmap for future requests (best effort).
        try:
            await retry_supabase_call(
                supabase.table("summaries")
                .update({"mindmap": mindmap_string})
                .eq("book_id", book_id)
            )
        except Exception as save_error:
            print(f"Mindmap cache save skipped: {save_error}")

        return {"mindmap": mindmap_string, "cached": False}
    except Exception as e:
        if isinstance(e, HTTPException):
            raise e
        print(f"Mindmap error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/admin/users")
async def admin_get_users(admin_id: str):
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured")
    
    # Simple role check
    admin_check = supabase.table("users").select("role").eq("user_id", admin_id).execute()
    if not admin_check.data or admin_check.data[0]["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    response = supabase.table("users").select("*").order("created_at", desc=True).execute()
    return response.data

@app.get("/admin/books")
async def admin_get_books(admin_id: str):
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured")
    
    # Simple role check
    admin_check = supabase.table("users").select("role").eq("user_id", admin_id).execute()
    if not admin_check.data or admin_check.data[0]["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    # Fetch books with uploader info (joining users table)
    response = supabase.table("books").select("*, users(name, email, username)").order("upload_date", desc=True).execute()
    return response.data

@app.delete("/admin/users/{target_user_id}")
async def admin_delete_user(target_user_id: str, admin_id: str):
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured")
    
    # Simple role check
    admin_check = supabase.table("users").select("role").eq("user_id", admin_id).execute()
    if not admin_check.data or admin_check.data[0]["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
        
    if target_user_id == admin_id:
        raise HTTPException(status_code=400, detail="Cannot delete your own admin account")
    
    # Delete the user - triggers cascade for books, raw_text, summaries if foreign keys are set up correctly
    supabase.table("users").delete().eq("user_id", target_user_id).execute()
    return {"message": "User deleted successfully"}

@app.delete("/admin/books/{book_id}")
async def admin_delete_book(book_id: str, admin_id: str):
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured")
    
    # Simple role check
    admin_check = supabase.table("users").select("role").eq("user_id", admin_id).execute()
    if not admin_check.data or admin_check.data[0]["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    # Delete the book
    supabase.table("books").delete().eq("book_id", book_id).execute()
    return {"message": "Book deleted successfully"}

@app.post("/summarize")
async def summarize_content(
    file: Optional[UploadFile] = File(None),
    text: Optional[str] = Form(None),
    user_id: Optional[str] = Form(None),
    summary_type: str = Form("detailed")
):
    input_text = ""
    title = "Untitled"
    author = "Unknown"

    if file:
        title = file.filename
        if file.filename.endswith(".pdf"):
            temp_filename = f"temp_{file.filename}"
            with open(temp_filename, "wb") as buffer:
                shutil.copyfileobj(file.file, buffer)
            
            try:
                reader = PdfReader(temp_filename)
                # Try to get metadata
                meta = reader.metadata
                if meta and meta.title:
                    title = meta.title
                if meta and meta.author:
                    author = meta.author
                
                for page_num in range(len(reader.pages)):
                    page = reader.pages[page_num]
                    result = page.extract_text()
                    
                    if result and len(result.strip()) > 20: 
                        input_text += result + "\n"
                    else:
                        print(f"Low text detected on page {page_num}. Skipping (OCR Disabled).")
                            
            finally:
                if os.path.exists(temp_filename):
                    os.remove(temp_filename)

        elif file.filename.endswith((".png", ".jpg", ".jpeg")):
            raise HTTPException(status_code=400, detail="Image files are not supported as OCR is disabled.")

        elif file.filename.endswith(".txt"):
            content = await file.read()
            input_text = content.decode("utf-8")
        
        else:
            raise HTTPException(status_code=400, detail="Unsupported file type. Use PDF, TXT, PNG, JPG, or JPEG.")

    elif text:
        input_text = text
        title = "Pasted Text " + text[:20] + "..."

    else:
        raise HTTPException(status_code=400, detail="No file or text provided")

    if not input_text.strip():
        raise HTTPException(status_code=400, detail="Could not extract text from input")

    # Save to Database if configured
    book_id = None
    if supabase:
        try:
            # Insert book
            book_data = {
                "title": title,
                "author": author
            }
            if user_id:
                book_data["uploaded_by"] = user_id

            book_resp = supabase.table("books").insert(book_data).execute()
            if book_resp.data:
                book_id = book_resp.data[0]["book_id"]
                
                # Insert raw text
                supabase.table("raw_text").insert({
                    "book_id": book_id,
                    "full_text": input_text
                }).execute()
        except Exception as e:
            print(f"Database error: {e}")

    # Get chunks for saving
    chunks = summarizer.get_chunks(input_text)
    
    # Summarize using generator wrapper
    summarizer_gen = summarizer.summarize(input_text, summary_type=summary_type)
    
    if book_id:
        return StreamingResponse(
            track_and_save_summary(book_id, summarizer_gen, summary_type, chunks), 
            media_type="text/plain",
            headers={"X-Book-ID": book_id}
        )
    else:
        return StreamingResponse(summarizer_gen, media_type="text/plain")

async def track_and_save_summary(book_id: str, generator, summary_type: str, chunks: List[str]):
    full_summary = ""
    loop = asyncio.get_running_loop()
    try:
        # Prevent generator from blocking the event loop or overwhelming default workers
        while True:
            # Use dedicated ML executor since Summarizer involves PyTorch constraints
            chunk = await loop.run_in_executor(ml_executor, next, generator, None)
            if chunk is None:
                break
            full_summary += chunk
            yield chunk
            
    except Exception as e:
        print(f"Stream error: {e}")
        
    finally:
        # After streaming is complete or cancelled by user navigation, save to DB in background
        if supabase and full_summary:
            async def save_to_db():
                try:
                    await retry_supabase_call(
                        supabase.table("summaries").insert({
                            "book_id": book_id,
                            "summary_text": full_summary.strip(),
                            "summary_type": summary_type,
                            "chunks": chunks
                        })
                    )
                    print(f"Saved DB summary for {book_id}")
                except Exception as e:
                    print(f"Error saving summary: {e}")
                    
            # Fire and forget background DB save so it isn't cancelled by stream drop
            asyncio.create_task(save_to_db())

if __name__ == "__main__":
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
