from pathlib import Path
from threading import Lock
from typing import Any

import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer

BASE_DIR = Path(__file__).resolve().parent
MODEL_DIR = BASE_DIR / "artifacts" / "transformer_text"
MAX_LENGTH = 128

_tokenizer = None
_model = None
_device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
_load_lock = Lock()

def load_model() -> None:
    """Load the trained local DistilBERT model once; never fetch a remote model."""
    global _tokenizer, _model

    if _model is not None and _tokenizer is not None:
        return

    with _load_lock:
        if _model is not None and _tokenizer is not None:
            return

        required = ["config.json", "model.safetensors", "tokenizer.json"]
        missing = [name for name in required if not (MODEL_DIR / name).is_file()]
        if missing:
            raise RuntimeError(
                f"Trained model files are missing from {MODEL_DIR}: {', '.join(missing)}"
            )

        try:
            tokenizer = AutoTokenizer.from_pretrained(
                str(MODEL_DIR), local_files_only=True
            )
            model = AutoModelForSequenceClassification.from_pretrained(
                str(MODEL_DIR), local_files_only=True
            )
        except Exception as exc:
            raise RuntimeError(
                f"Could not load the local DistilBERT model at {MODEL_DIR}: {exc}"
            ) from exc

        model.to(_device)
        model.eval()
        _tokenizer = tokenizer
        _model = model

def get_model_status() -> dict[str, Any]:
    return {
        "loaded": _model is not None,
        "model_type": "locally trained DistilBERT",
        "device": str(_device),
        "model_path": str(MODEL_DIR),
    }

def predict_text(text: str) -> dict[str, Any]:
    if not isinstance(text, str) or not text.strip():
        raise ValueError("Text must contain at least one non-whitespace character.")
    if len(text) > 10_000:
        raise ValueError("Text must be 10,000 characters or fewer.")

    load_model()
    assert _tokenizer is not None and _model is not None

    encoded = _tokenizer(
        text.strip(),
        return_tensors="pt",
        truncation=True,
        max_length=MAX_LENGTH,
    )
    encoded = {key: value.to(_device) for key, value in encoded.items()}

    with torch.inference_mode():
        logits = _model(**encoded).logits[0]
        probabilities = torch.softmax(logits, dim=-1).cpu()

    config = _model.config
    id2label = {int(key): value for key, value in config.id2label.items()}
    ordered_ids = list(range(len(probabilities)))
    scores = [
        {
            "id": label_id,
            "label": id2label.get(label_id, f"class_{label_id}"),
            "score": round(float(probabilities[label_id]), 6),
        }
        for label_id in ordered_ids
    ]
    scores.sort(key=lambda item: item["score"], reverse=True)

    top_score = scores[0]["score"]
    second_score = scores[1]["score"] if len(scores) > 1 else 0.0
    entropy = -sum(
        float(p) * torch.log(p.clamp_min(1e-12)).item()
        for p in probabilities
    )
    max_entropy = torch.log(torch.tensor(float(len(probabilities)))).item()
    normalized_entropy = entropy / max_entropy if max_entropy else 0.0

    return {
        "prediction": scores[0]["label"],
        "predicted_class_id": scores[0]["id"],
        "model_score": top_score,
        "score_margin": round(top_score - second_score, 6),
        "normalized_entropy": round(float(normalized_entropy), 6),
        "class_scores": scores,
        "model": "distilbert-base-uncased-finetuned-on-liar2",
        "dataset": "chengxuphd/liar2",
        "evaluation": {
            "test_accuracy": 0.31794425087108014,
            "test_macro_f1": 0.311871423102178,
            "test_samples": 2296,
        },
        "limitations": [
            "This is an experimental classifier trained on LIAR2 political claims.",
            "The model score is not a calibrated probability that the claim is true.",
            "A prediction is not fact verification and does not retrieve supporting evidence.",
            "Performance on general news, other languages, and current events is unknown.",
        ],
    }
