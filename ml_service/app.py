from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from text_model import predict_text, get_model_status
from deepfake_model import analyze_image_quality

MAX_TEXT_LENGTH = 10_000
MAX_IMAGE_BYTES = 10 * 1024 * 1024

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Load the locally trained model once when the API starts.
    from text_model import load_model
    load_model()
    yield

app = FastAPI(
    title="Misinformation & Media Authenticity API",
    description=(
        "Experimental six-class claim-label classifier and basic image-quality "
        "analysis. Model predictions are not independent fact verification."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

# Restrict this list to your deployed frontend origin before production.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

class TextRequest(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_TEXT_LENGTH)

@app.get("/")
def root() -> dict[str, str]:
    return {
        "service": "Misinformation & Media Authenticity API",
        "status": "running",
        "docs": "/docs",
    }

@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "healthy",
        "text_model": get_model_status(),
        "image_analysis": "basic image-quality analysis only; no deepfake classifier",
    }

@app.post("/predict_text")
def predict_text_route(payload: TextRequest) -> dict[str, Any]:
    try:
        return predict_text(payload.text)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

@app.post("/predict_deepfake")
async def predict_deepfake_route(file: UploadFile = File(...)) -> dict[str, Any]:
    """
    Compatibility endpoint: this does NOT detect deepfakes.
    It reports image properties only and clearly states the limitation.
    """
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=415, detail="Upload an image file.")

    contents = await file.read(MAX_IMAGE_BYTES + 1)
    if not contents:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")
    if len(contents) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image must be 10 MB or smaller.")

    try:
        return analyze_image_quality(contents)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
