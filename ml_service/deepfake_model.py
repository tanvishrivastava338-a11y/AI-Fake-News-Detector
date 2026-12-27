from io import BytesIO

import cv2
import numpy as np
from PIL import Image, UnidentifiedImageError

MAX_PIXELS = 20_000_000

def analyze_image_quality(file_bytes: bytes) -> dict:
    """
    Calculate basic image-quality properties only.
    Blur/compression/resolution are NOT reliable indicators of AI generation
    or manipulation, so this function deliberately makes no authenticity claim.
    """
    try:
        with Image.open(BytesIO(file_bytes)) as source:
            if source.width * source.height > MAX_PIXELS:
                raise ValueError("Image dimensions are too large.")
            image = source.convert("RGB")
            width, height = image.size
            array = np.asarray(image)
    except (UnidentifiedImageError, OSError) as exc:
        raise ValueError("The uploaded file is not a valid supported image.") from exc

    gray = cv2.cvtColor(array, cv2.COLOR_RGB2GRAY)
    laplacian_variance = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    return {
        "analysis_type": "image_quality_only",
        "authenticity_prediction": None,
        "label": "not_assessed",
        "dimensions": {"width": width, "height": height},
        "file_size_bytes": len(file_bytes),
        "laplacian_variance": round(laplacian_variance, 3),
        "notice": (
            "No AI-generated-image or deepfake detector is currently connected. "
            "Image sharpness and resolution cannot establish authenticity."
        ),
    }
