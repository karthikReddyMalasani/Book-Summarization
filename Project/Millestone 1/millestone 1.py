import re

# -------------------------------------------------
# SIMPLE STOPWORD LIST (MANUAL)
# -------------------------------------------------
basic_stopwords = {
    "the", "is", "in", "and", "to", "of", "a", "it", "on",
    "for", "with", "as", "this", "that", "an", "be", "are",
    "was", "were", "by", "or", "from", "at", "which"
}


# -------------------------------------------------
# 1️⃣ TEXT CLEANING
# -------------------------------------------------
def clean_text(text):

    text = text.strip()
    text = re.sub(r'\n+', ' ', text)
    text = re.sub(r'\t+', ' ', text)
    text = re.sub(r'\s+', ' ', text)

    return text


# -------------------------------------------------
# 2️⃣ SIMPLE TOKENIZATION + STOPWORD REMOVAL
# -------------------------------------------------
def filter_words(text):

    words = text.split()
    filtered = []

    for word in words:
        clean_word = word.lower().strip(".,!?;:\"()")
        if clean_word not in basic_stopwords:
            filtered.append(clean_word)

    return filtered


# -------------------------------------------------
# 3️⃣ WORD-BASED CHUNKING WITH OVERLAP
# -------------------------------------------------
def split_into_chunks(word_list, chunk_size=20, overlap=5):

    chunks = []
    step = chunk_size - overlap
    index = 0

    while index < len(word_list):
        part = word_list[index:index + chunk_size]
        chunks.append(" ".join(part))
        index += step

    return chunks


# -------------------------------------------------
# 4️⃣ MAIN PROGRAM
# -------------------------------------------------
if __name__ == "__main__":

    raw_text = """
    An Intelligent Book Summarization Platform using Natural Language
    Processing (NLP) is an advanced system designed to automatically analyze lengthy books and generate
    concise summaries that provide quick insights and extract key ideas without requiring readers to go
    through the entire text.
    In today’s information-driven world, where individuals face time constraints and content overload,
    such a platform plays a vital role in improving reading efficiency and knowledge acquisition. The

    system works by first preprocessing the text, which includes cleaning unnecessary spaces, normalizing
    formatting, segmenting sentences, and tokenizing words to prepare the data for analysis. It then applies


    NLP techniques such as keyword extraction, sentence scoring, topic modeling, and semantic analysis to

    identify the most important concepts, themes, and arguments within the book. The platform may use extractive
    summarization methods, which select the most relevant sentences directly from the original content, or abstractive
    summarization methods, which generate new sentences that paraphrase the core ideas in a human-like manner using advanced
    machine learning and transformer-based models. By evaluating sentence importance through algorithms like TF-IDF
    , TextRank, or deep learning models, the system ensures that the final summary maintains logical flow, contextual meaning,
    and coherence. Additionally, it can highlight major themes, generate bullet-point insights, extract keywords,
    and provide customizable summary lengths based on user preference, making it adaptable for students, researchers
    , professionals, and avid readers. The platform supports various input formats such as PDF, TXT, or DOCX files and can handle
    large documents efficiently by dividing them into manageable chunks for processing. Beyond saving time, it enhances comprehension
    by focusing attention on the most critical information, enabling users to quickly understand the purpose, arguments, and conclusions
    of a book. Such a system has wide-ranging applications in education, research, corporate environments, and digital publishing, where rapid
    content understanding is essential. By combining artificial intelligence, linguistic analysis, and machine learning, the Intelligent Book
    Summarization Platform transforms how readers interact with extensive textua
    l material, promoting smarter learning, better productivity, and faster decision-making in an increasingly knowledge-centric world."""

    print("----- ORIGINAL TEXT -----")
    print(raw_text)

    # Step 1: Clean text
    cleaned = clean_text(raw_text)

    print("\n----- CLEANED TEXT -----")
    print(cleaned)

    # Step 2: Remove stopwords
    filtered_words = filter_words(cleaned)

    print("\nTotal Words After Filtering:", len(filtered_words))

    # Step 3: Chunking
    segments = split_into_chunks(filtered_words, chunk_size=15, overlap=3)

    print("\n----- CHUNKS -----")
    for i, seg in enumerate(segments, 1):
        print("\nChunk", i)
        print(seg)
