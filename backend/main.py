from pathlib import Path

from fastapi import FastAPI, Response, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from llm_calls import extract_risky_clauses , summarize_risks
import uvicorn
import requests
from bs4 import BeautifulSoup
from io import BytesIO
from pypdf import PdfReader

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

class TextInput(BaseModel):
    text: str

class UrlInput(BaseModel):
    url: str

@app.options("/analyze/text")
def analyze_text_preflight():
    return Response(
        status_code=204,
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
        },
    )

import hashlib
import json
import os

@app.post("/analyze/text")
def analyze_text(input: TextInput):
    cache_dir = Path(__file__).resolve().parent / "cache"
    cache_dir.mkdir(exist_ok=True)
    
    text_hash = hashlib.sha256(input.text.encode('utf-8')).hexdigest()
    cache_file = cache_dir / f"{text_hash}.json"
    
    if cache_file.exists():
        with open(cache_file, "r", encoding="utf-8") as f:
            return json.load(f)

    extraction = extract_risky_clauses(input.text)
    summary = summarize_risks(extraction["clauses"])
    result = {**extraction, **summary}
    
    with open(cache_file, "w", encoding="utf-8") as f:
        json.dump(result, f)
        
    return result

@app.options("/extract/url")
def extract_url_preflight():
    return Response(
        status_code=204,
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
        },
    )

@app.post("/extract/url")
def extract_url(input: UrlInput):
    try:
        headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'}
        response = requests.get(input.url, timeout=10, headers=headers)
        response.raise_for_status()
        soup = BeautifulSoup(response.text, "html.parser")
        for script in soup(["script", "style"]):
            script.extract()
        text = soup.get_text(separator=' ')
        lines = (line.strip() for line in text.splitlines())
        chunks = (phrase.strip() for line in lines for phrase in line.split("  "))
        text = ' '.join(chunk for chunk in chunks if chunk)
        return {"text": text}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to extract URL: {str(e)}")

@app.options("/extract/pdf")
def extract_pdf_preflight():
    return Response(
        status_code=204,
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
        },
    )

@app.post("/extract/pdf")
def extract_pdf(file: UploadFile = File(...)):
    try:
        contents = file.file.read()
        reader = PdfReader(BytesIO(contents))
        text = ""
        for page in reader.pages:
            extracted = page.extract_text()
            if extracted:
                text += extracted + "\n"
        return {"text": text.strip()}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to extract PDF: {str(e)}")

frontend_root = Path(__file__).resolve().parent.parent / "frontend"
frontend_dir = frontend_root / "dist" if (frontend_root / "dist").exists() else frontend_root
if (frontend_dir / "index.html").exists():
    app.mount("/", StaticFiles(directory=frontend_dir, html=True), name="frontend")

if __name__ == "__main__":
    uvicorn.run(app=app , host="127.0.0.1" , port=5050)

