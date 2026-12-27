import json
import logging
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

from datasets import load_dataset
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
)
from sklearn.utils.class_weight import compute_class_weight

from transformers import (
    AutoTokenizer,
    AutoModelForSequenceClassification,
    DataCollatorWithPadding,
    Trainer,
    TrainingArguments,
    EarlyStoppingCallback,
)


# --------------------------------------------------
# CONFIGURATION
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[1]

DATASET_NAME = "chengxuphd/liar2"
MODEL_NAME = "distilbert-base-uncased"

MODEL_DIR = BASE_DIR / "artifacts" / "transformer_text"
REPORT_DIR = BASE_DIR / "reports"

LABEL_NAMES = [
    "pants_on_fire",
    "false",
    "barely_true",
    "half_true",
    "mostly_true",
    "true",
]

NUM_LABELS = len(LABEL_NAMES)
MAX_LENGTH = 128

MODEL_DIR.mkdir(parents=True, exist_ok=True)
REPORT_DIR.mkdir(parents=True, exist_ok=True)


# --------------------------------------------------
# LOGGING
# --------------------------------------------------

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s",
)

logger = logging.getLogger(__name__)


# --------------------------------------------------
# LOAD DATA
# --------------------------------------------------

def load_data():

    logger.info("Loading LIAR2 dataset...")

    dataset = load_dataset(DATASET_NAME)

    for split_name in ["train", "validation", "test"]:

        labels = set(dataset[split_name]["label"])

        if not labels.issubset(set(range(NUM_LABELS))):
            raise ValueError(
                f"Unexpected labels in {split_name}: {labels}"
            )

        logger.info(
            "%s: %s records",
            split_name,
            len(dataset[split_name]),
        )

    return dataset


# --------------------------------------------------
# TOKENIZATION
# --------------------------------------------------

def tokenize_data(dataset, tokenizer):

    def tokenize(batch):

        return tokenizer(
            batch["statement"],
            truncation=True,
            max_length=MAX_LENGTH,
        )

    tokenized = dataset.map(
        tokenize,
        batched=True,
        desc="Tokenizing statements",
    )

    tokenized = tokenized.rename_column("label", "labels")

    tokenized.set_format(
        type="torch",
        columns=["input_ids", "attention_mask", "labels"],
    )

    return tokenized


# --------------------------------------------------
# CLASS-WEIGHTED TRAINER
# --------------------------------------------------

class WeightedTrainer(Trainer):

    def __init__(self, *args, class_weights=None, **kwargs):

        super().__init__(*args, **kwargs)

        self.class_weights = class_weights

    def compute_loss(
        self,
        model,
        inputs,
        return_outputs=False,
        num_items_in_batch=None,
    ):

        labels = inputs.pop("labels")

        outputs = model(**inputs)

        loss = F.cross_entropy(
            outputs.logits,
            labels,
            weight=self.class_weights.to(outputs.logits.device),
        )

        return (loss, outputs) if return_outputs else loss


# --------------------------------------------------
# METRICS
# --------------------------------------------------

def compute_metrics(eval_prediction):

    logits, labels = eval_prediction

    predictions = np.argmax(logits, axis=-1)

    return {
        "accuracy": accuracy_score(labels, predictions),
        "macro_f1": f1_score(
            labels,
            predictions,
            average="macro",
        ),
    }


# --------------------------------------------------
# MAIN TRAINING PIPELINE
# --------------------------------------------------

def main():

    logger.info("Starting transformer training...")

    # Load dataset
    dataset = load_data()

    # Load tokenizer
    logger.info("Loading tokenizer...")

    tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)

    # Tokenize
    tokenized = tokenize_data(dataset, tokenizer)

    train_dataset = tokenized["train"]
    validation_dataset = tokenized["validation"]
    test_dataset = tokenized["test"]

    # Calculate class weights
    train_labels = np.array(dataset["train"]["label"])

    weights = compute_class_weight(
        class_weight="balanced",
        classes=np.arange(NUM_LABELS),
        y=train_labels,
    )

    class_weights = torch.tensor(
        weights,
        dtype=torch.float32,
    )

    # Load pretrained transformer
    logger.info("Loading pretrained transformer...")

    model = AutoModelForSequenceClassification.from_pretrained(
        MODEL_NAME,
        num_labels=NUM_LABELS,
        id2label={
            i: LABEL_NAMES[i]
            for i in range(NUM_LABELS)
        },
        label2id={
            LABEL_NAMES[i]: i
            for i in range(NUM_LABELS)
        },
    )

    # Dynamic padding
    data_collator = DataCollatorWithPadding(
        tokenizer=tokenizer
    )

    # Training configuration
    training_args = TrainingArguments(

        output_dir=str(MODEL_DIR / "checkpoints"),

        num_train_epochs=3,

        per_device_train_batch_size=8,
        per_device_eval_batch_size=16,

        gradient_accumulation_steps=2,

        learning_rate=2e-5,

        weight_decay=0.01,

        eval_strategy="epoch",
        save_strategy="epoch",

        load_best_model_at_end=True,

        metric_for_best_model="eval_macro_f1",
        greater_is_better=True,

        save_total_limit=2,

        logging_steps=100,

        report_to="none",

        fp16=False,

        dataloader_num_workers=0,

        seed=42,
    )

    # Trainer
    trainer = WeightedTrainer(

        model=model,

        args=training_args,

        train_dataset=train_dataset,

        eval_dataset=validation_dataset,

        processing_class=tokenizer,

        data_collator=data_collator,

        compute_metrics=compute_metrics,

        class_weights=class_weights,

        callbacks=[
            EarlyStoppingCallback(
                early_stopping_patience=2
            )
        ],
    )

    # Train
    logger.info("Beginning transformer fine-tuning...")

    trainer.train()

    # Evaluate untouched test set
    logger.info("Evaluating on untouched test set...")

    predictions = trainer.predict(test_dataset)

    predicted_labels = np.argmax(
        predictions.predictions,
        axis=-1,
    )

    actual_labels = predictions.label_ids

    accuracy = accuracy_score(
        actual_labels,
        predicted_labels,
    )

    macro_f1 = f1_score(
        actual_labels,
        predicted_labels,
        average="macro",
    )

    report = classification_report(
        actual_labels,
        predicted_labels,
        labels=list(range(NUM_LABELS)),
        target_names=LABEL_NAMES,
        zero_division=0,
    )

    matrix = confusion_matrix(
        actual_labels,
        predicted_labels,
        labels=list(range(NUM_LABELS)),
    )

    # Save final model and tokenizer
    logger.info("Saving best transformer model...")

    trainer.save_model(str(MODEL_DIR))
    tokenizer.save_pretrained(str(MODEL_DIR))

    # Save metrics
    metrics = {
        "model": MODEL_NAME,
        "dataset": DATASET_NAME,
        "accuracy": float(accuracy),
        "macro_f1": float(macro_f1),
        "labels": {
            str(i): LABEL_NAMES[i]
            for i in range(NUM_LABELS)
        },
        "test_samples": len(test_dataset),
    }

    with open(
        REPORT_DIR / "transformer_metrics.json",
        "w",
    ) as file:

        json.dump(
            metrics,
            file,
            indent=4,
        )

    with open(
        REPORT_DIR / "transformer_classification_report.txt",
        "w",
    ) as file:

        file.write(report)

    np.savetxt(
        REPORT_DIR / "transformer_confusion_matrix.csv",
        matrix,
        delimiter=",",
        fmt="%d",
    )

    logger.info("-----------------------------------")
    logger.info("TRANSFORMER TRAINING COMPLETED")
    logger.info("Test accuracy: %.4f", accuracy)
    logger.info("Test macro F1: %.4f", macro_f1)
    logger.info("-----------------------------------")


if __name__ == "__main__":
    main()