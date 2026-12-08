"""Single embedding module: ONNX Runtime inference, no PyTorch.

The model's own published ONNX export (``onnx/model.onnx`` in the Hugging Face repo) is run with
onnxruntime and tokenised with the Rust ``tokenizers`` library. Pooling (CLS vs mean) is read from
the repo's sentence-transformers pooling config, so vectors match what sentence-transformers
produces for the same model (verified in tests: cosine > 0.9999), and stored vectors stay valid.

Memory is bounded by small, length-sorted batches and a single inference at a time.
"""
import json
import os
import threading
import time
from pathlib import Path

import numpy as np

from app.config import get_settings

_cache_root = Path(os.environ.get("HF_HOME", Path(__file__).resolve().parents[1] / ".cache" / "huggingface"))
os.environ.setdefault("HF_HOME", str(_cache_root))
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")

BGE_QUERY_INSTRUCTION = "Represent this sentence for searching relevant passages: "
MODEL_FILES = ("tokenizer.json", "config.json", "onnx/model.onnx")
OPTIONAL_FILES = ("1_Pooling/config.json",)


def prefixes_for(model_name: str) -> tuple[str, str]:
    """(query_prefix, passage_prefix) appropriate for the model family."""
    n = model_name.lower()
    if "bge" in n and "m3" not in n:
        return BGE_QUERY_INSTRUCTION, ""
    if "e5" in n:
        return "query: ", "passage: "
    return "", ""


def fetch_model_files(model_name: str) -> dict[str, str]:
    """Download (or reuse from the HF cache) exactly the files inference needs."""
    from huggingface_hub import hf_hub_download
    paths = {f: hf_hub_download(model_name, f) for f in MODEL_FILES}
    for f in OPTIONAL_FILES:
        try:
            paths[f] = hf_hub_download(model_name, f)
        except Exception:  # noqa: BLE001 - optional file
            pass
    return paths


class TokenizersOffsetTokenizer:
    """Adapter for app.chunking: token offsets from the model's own tokenizer, no truncation."""

    def __init__(self, tok):
        self.tok = tok

    def offsets(self, text: str) -> list[tuple[int, int]]:
        return [tuple(o) for o in self.tok.encode(text, add_special_tokens=False).offsets]

    def count(self, text: str) -> int:
        return len(self.tok.encode(text, add_special_tokens=False).ids)


class Embedder:
    def __init__(self, model_name: str | None = None):
        s = get_settings()
        self.model_name = model_name or s.embedding_model
        self.query_prefix, self.passage_prefix = prefixes_for(self.model_name)
        self.batch_size = s.embed_batch_size
        self.threads = s.embed_threads
        self.mem_arena = s.embed_mem_arena
        self._session = None
        self._tok = None          # truncating tokenizer used for inference
        self._offset_tok = None   # non-truncating tokenizer used for chunking
        self._max_len = 512
        self._pooling = "cls"
        self._input_names: list[str] = []
        self._lock = threading.Lock()
        self._run_lock = threading.Lock()
        self.load_seconds: float | None = None
        self.dim: int | None = None

    @property
    def loaded(self) -> bool:
        return self._session is not None

    def load(self):
        with self._lock:
            if self._session is not None:
                return self
            import onnxruntime as ort
            from tokenizers import Tokenizer
            t0 = time.perf_counter()
            paths = fetch_model_files(self.model_name)
            cfg = json.loads(Path(paths["config.json"]).read_text(encoding="utf-8"))
            self._max_len = int(cfg.get("max_position_embeddings", 512))
            pool_path = paths.get("1_Pooling/config.json")
            if pool_path:
                pool = json.loads(Path(pool_path).read_text(encoding="utf-8"))
                self._pooling = "cls" if pool.get("pooling_mode_cls_token") else "mean"
            else:
                self._pooling = "cls" if "bge" in self.model_name.lower() else "mean"

            tok = Tokenizer.from_file(paths["tokenizer.json"])
            tok.no_padding()
            tok.enable_truncation(max_length=self._max_len)
            off = Tokenizer.from_file(paths["tokenizer.json"])
            off.no_padding()
            off.no_truncation()

            so = ort.SessionOptions()
            so.intra_op_num_threads = self.threads
            so.inter_op_num_threads = 1
            # The arena reuses activation buffers between batches (faster); turning it off returns
            # memory to the OS after every batch. Batches are small, so either way peak stays bounded.
            so.enable_cpu_mem_arena = self.mem_arena
            so.enable_mem_pattern = self.mem_arena
            so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
            sess = ort.InferenceSession(paths["onnx/model.onnx"], sess_options=so,
                                        providers=["CPUExecutionProvider"])
            self._input_names = [i.name for i in sess.get_inputs()]
            self._tok, self._offset_tok, self._session = tok, off, sess
            self.dim = int(cfg.get("hidden_size") or self._run(["probe"]).shape[1])
            self.load_seconds = round(time.perf_counter() - t0, 2)
        return self

    @property
    def max_tokens(self) -> int:
        self.load()
        return self._max_len - 2  # room for [CLS]/[SEP]

    def offset_tokenizer(self) -> TokenizersOffsetTokenizer:
        self.load()
        return TokenizersOffsetTokenizer(self._offset_tok)

    def _run(self, texts: list[str]) -> np.ndarray:
        encs = self._tok.encode_batch(texts)
        width = max(len(e.ids) for e in encs)
        ids = np.zeros((len(encs), width), dtype=np.int64)
        mask = np.zeros((len(encs), width), dtype=np.int64)
        for r, e in enumerate(encs):
            ids[r, :len(e.ids)] = e.ids
            mask[r, :len(e.ids)] = 1
        feeds = {"input_ids": ids, "attention_mask": mask}
        if "token_type_ids" in self._input_names:
            feeds["token_type_ids"] = np.zeros_like(ids)
        with self._run_lock:  # one inference at a time: bounds peak activation memory
            hidden = self._session.run(None, {k: v for k, v in feeds.items() if k in self._input_names})[0]
        if self._pooling == "cls":
            v = hidden[:, 0]
        else:
            m = mask[..., None].astype(np.float32)
            v = (hidden * m).sum(1) / np.clip(m.sum(1), 1e-9, None)
        v = v / np.clip(np.linalg.norm(v, axis=1, keepdims=True), 1e-12, None)
        return v.astype(np.float32)

    def _embed(self, texts: list[str]) -> np.ndarray:
        self.load()
        # length-sorted batches keep padding (and the attention matrices) small
        order = sorted(range(len(texts)), key=lambda i: len(texts[i]))
        out = np.zeros((len(texts), self.dim), dtype=np.float32)
        for b in range(0, len(order), self.batch_size):
            idx = order[b:b + self.batch_size]
            out[idx] = self._run([texts[i] for i in idx])
        return out

    def embed_passages(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, 0), dtype=np.float32)
        return self._embed([self.passage_prefix + t for t in texts])

    def embed_query(self, text: str) -> np.ndarray:
        return self._embed([self.query_prefix + text])[0]


_embedder: Embedder | None = None


def get_embedder() -> Embedder:
    global _embedder
    if _embedder is None:
        _embedder = Embedder()
    return _embedder


def set_embedder(e: Embedder | None) -> None:
    """Test hook."""
    global _embedder
    _embedder = e


if __name__ == "__main__":  # `python -m app.embeddings` pre-fetches the model at build time
    e = Embedder().load()
    print(f"prefetched {e.model_name} dim={e.dim} pooling={e._pooling} in {e.load_seconds}s")
