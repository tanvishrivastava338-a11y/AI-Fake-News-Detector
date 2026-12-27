import json
import logging
from pathlib import Path

import joblib
import numpy as np

from datasets import load_dataset
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
)

# --------------------------------------------------
# CONFIGURATION
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[1]

ARTIFACT_DIR = BASE_DIR / "artifacts"
REPORT_DIR = BASE_DIR / "reports"

ARTIFACT_DIR.mkdir(exist_ok=True)
REPORT_DIR.mkdir(exist_ok=True)

DATASET_NAME = "chengxuphd/liar2"

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s"
)

logger = logging.getLogger(__name__)


# --------------------------------------------------
# LOAD DATASET
# --------------------------------------------------

def load_data():

    logger.info("Loading LIAR2 dataset...")

    dataset = load_dataset(DATASET_NAME)

    train = dataset["train"]
    validation = dataset["validation"]
    test = dataset["test"]

    # LIAR2 stores labels as integer IDs (0-5).
    # Keep IDs unchanged until their complete mapping
    # has been verified against the dataset documentation.

    label_names = [f"class_{i}" for i in range(6)]

    for split_name, split in [
        ("train", train),
        ("validation", validation),
        ("test", test),
    ]:
        labels = set(split["label"])

        if not labels.issubset(set(range(6))):
            raise ValueError(
                f"Unexpected labels in {split_name}: {labels}"
            )

        logger.info(
            "%s: %s records, labels: %s",
            split_name,
            len(split),
            sorted(labels)
        )

    logger.info("Dataset loaded successfully.")

    return train, validation, test, label_names

# --------------------------------------------------
# MODEL
# --------------------------------------------------

def build_model(c):

    features = FeatureUnion([
        (
            "word_features",
            TfidfVectorizer(
                analyzer="word",
                ngram_range=(1, 2),
                max_features=100000,
                min_df=2,
                sublinear_tf=True,
            )
        ),
        (
            "character_features",
            TfidfVectorizer(
                analyzer="char",
                ngram_range=(3, 5),
                max_features=50000,
                min_df=2,
                sublinear_tf=True,
            )
        ),
    ])

    return Pipeline([
        ("features", features),
        (
            "classifier",
            LogisticRegression(
                C=c,
                max_iter=1000,
                class_weight="balanced",
                solver="lbfgs",
                random_state=42,
            )
        )
    ])


# --------------------------------------------------
# TRAIN AND SELECT USING VALIDATION DATA
# --------------------------------------------------

def train():

    train_data, val_data, test_data, label_names = load_data()

    X_train = train_data["statement"]
    y_train = np.array(train_data["label"])

    X_val = val_data["statement"]
    y_val = np.array(val_data["label"])

    X_test = test_data["statement"]
    y_test = np.array(test_data["label"])

    labels = list(range(len(label_names)))

    logger.info("Training samples: %s", len(X_train))
    logger.info("Validation samples: %s", len(X_val))
    logger.info("Test samples: %s", len(X_test))

    best_model = None
    best_score = -1
    best_c = None

    for c in [0.5, 1.0, 2.0]:

        logger.info("Training model with C=%s", c)

        model = build_model(c)

        model.fit(X_train, y_train)

        predictions = model.predict(X_val)

        score = f1_score(
            y_val,
            predictions,
            labels=labels,
            average="macro",
            zero_division=0,
        )

        logger.info(
            "Validation macro F1 for C=%s: %.4f",
            c,
            score
        )

        if score > best_score:
            best_score = score
            best_model = model
            best_c = c

    # --------------------------------------------------
    # FINAL TEST EVALUATION
    # --------------------------------------------------

    logger.info("Selected C=%s", best_c)
    logger.info("Evaluating on untouched test set...")

    predictions = best_model.predict(X_test)

    accuracy = accuracy_score(y_test, predictions)

    macro_f1 = f1_score(
        y_test,
        predictions,
        labels=labels,
        average="macro",
        zero_division=0,
    )

    report = classification_report(
        y_test,
        predictions,
        labels=labels,
        target_names=label_names,
        output_dict=True,
        zero_division=0,
    )

    matrix = confusion_matrix(
        y_test,
        predictions,
        labels=labels,
    )

    metrics = {
        "dataset": DATASET_NAME,
        "model": "TF-IDF + Logistic Regression",
        "selected_C": best_c,
        "validation_macro_f1": best_score,
        "test_accuracy": accuracy,
        "test_macro_f1": macro_f1,
        "label_names": label_names,
        "training_samples": len(X_train),
        "validation_samples": len(X_val),
        "test_samples": len(X_test),
        "classification_report": report,
    }

    # --------------------------------------------------
    # SAVE RESULTS
    # --------------------------------------------------

    joblib.dump(
        {
            "model": best_model,
            "label_names": label_names,
            "dataset": DATASET_NAME,
        },
        ARTIFACT_DIR / "text_baseline.joblib"
    )

    with open(
        REPORT_DIR / "metrics.json",
        "w",
        encoding="utf-8"
    ) as file:
        json.dump(metrics, file, indent=4)

    with open(
        REPORT_DIR / "classification_report.txt",
        "w",
        encoding="utf-8"
    ) as file:
        file.write(
            classification_report(
                y_test,
                predictions,
                labels=labels,
                target_names=label_names,
                zero_division=0,
            )
        )

    np.savetxt(
        REPORT_DIR / "confusion_matrix.csv",
        matrix,
        delimiter=",",
        fmt="%d",
    )

    logger.info("Training completed successfully.")
    logger.info("Test accuracy: %.4f", accuracy)
    logger.info("Test macro F1: %.4f", macro_f1)
    logger.info("Artifacts and reports saved.")


if __name__ == "__main__":
    train()