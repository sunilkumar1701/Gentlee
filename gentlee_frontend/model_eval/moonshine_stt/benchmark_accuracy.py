"""Paired host-only Moonshine 0.1.6 benchmark. No phone or microphone access."""
import argparse
import ctypes
import json
import platform
import re
import statistics
import sys
import time
import wave
from pathlib import Path

import numpy as np
from moonshine_voice import ModelArch, Transcriber
from moonshine_voice.transcriber import LineCompleted, LineTextChanged


KEYTERMS = ["Gentlee", "WhatsApp", "Arun", "Victus", "ASUS", "React Native",
            "FastAPI", "Qwen", "Moonshine", "GitHub", "Accessibility Service"]


def peak_working_set():
    class Counters(ctypes.Structure):
        _fields_ = [("cb", ctypes.c_ulong), ("PageFaultCount", ctypes.c_ulong),
                    ("PeakWorkingSetSize", ctypes.c_size_t), ("WorkingSetSize", ctypes.c_size_t),
                    ("QuotaPeakPagedPoolUsage", ctypes.c_size_t), ("QuotaPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t), ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                    ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t)]
    counters = Counters()
    counters.cb = ctypes.sizeof(counters)
    ctypes.windll.kernel32.GetCurrentProcess.restype = ctypes.c_void_p
    ctypes.windll.psapi.GetProcessMemoryInfo.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_ulong]
    if not ctypes.windll.psapi.GetProcessMemoryInfo(ctypes.windll.kernel32.GetCurrentProcess(),
                                                   ctypes.byref(counters), counters.cb):
        raise OSError("Cannot read process peak working set")
    return counters.PeakWorkingSetSize


def read_wav(path):
    with wave.open(str(path), "rb") as wav:
        if (wav.getnchannels(), wav.getsampwidth(), wav.getframerate()) != (1, 2, 16000):
            raise ValueError(f"Unexpected fixture format: {path}")
        return np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2").astype(np.float32) / 32768.0


def normalize(text):
    return " ".join(re.findall(r"[a-z0-9]+", text.lower()))


def edit_counts(reference, hypothesis):
    """Return Levenshtein substitutions, deletions, insertions with stable tie order."""
    ref, hyp = list(reference), list(hypothesis)
    table = [[(0, 0, 0, 0) for _ in range(len(hyp) + 1)] for _ in range(len(ref) + 1)]
    for i in range(1, len(ref) + 1):
        table[i][0] = (i, 0, i, 0)
    for j in range(1, len(hyp) + 1):
        table[0][j] = (j, 0, 0, j)
    for i in range(1, len(ref) + 1):
        for j in range(1, len(hyp) + 1):
            if ref[i - 1] == hyp[j - 1]:
                table[i][j] = table[i - 1][j - 1]
            else:
                candidates = [
                    (lambda x: (x[0] + 1, x[1] + 1, x[2], x[3]))(table[i - 1][j - 1]),
                    (lambda x: (x[0] + 1, x[1], x[2] + 1, x[3]))(table[i - 1][j]),
                    (lambda x: (x[0] + 1, x[1], x[2], x[3] + 1))(table[i][j - 1]),
                ]
                table[i][j] = min(candidates)
    _, substitutions, deletions, insertions = table[-1][-1]
    return substitutions, deletions, insertions


def fixtures(cases, root):
    result = {}
    for case in cases:
        if "silence_s" in case:
            result[case["id"]] = np.zeros(int(case["silence_s"] * 16000), dtype=np.float32)
        elif "source" in case:
            source = result[case["source"]]
            rng = np.random.default_rng(1407)
            result[case["id"]] = np.clip(source + rng.normal(0, case["noise_sigma"], len(source)),
                                         -1, 1).astype(np.float32)
        else:
            result[case["id"]] = read_wav(root / (case["id"] + ".wav"))
    return result


def trial(model, audio):
    lines = {}
    first_partial = None
    max_add_audio = 0.0
    started = time.perf_counter()

    def listener(event):
        nonlocal first_partial
        if isinstance(event, (LineTextChanged, LineCompleted)):
            lines[event.line.line_id] = event.line.text or ""
            if first_partial is None and isinstance(event, LineTextChanged) and event.line.text.strip():
                first_partial = time.perf_counter() - started

    model.add_listener(listener)
    try:
        model.start()
        for offset in range(0, len(audio), 1600):
            begin = time.perf_counter()
            model.add_audio(audio[offset:offset + 1600], 16000)
            max_add_audio = max(max_add_audio, time.perf_counter() - begin)
        before_stop = time.perf_counter()
        model.stop()
        stopped = time.perf_counter()
        text = " ".join(value for _, value in sorted(lines.items()) if value.strip()).strip()
        return {"transcript": text, "recognition_s": stopped - started,
                "finalization_s": stopped - before_stop,
                "first_partial_s": first_partial, "max_add_audio_s": max_add_audio}
    finally:
        model.remove_listener(listener)


def score(case, result):
    reference = normalize(case["text"])
    actual = normalize(result["transcript"])
    ref_words, actual_words = reference.split(), actual.split()
    substitutions, deletions, insertions = edit_counts(ref_words, actual_words)
    char_errors = sum(edit_counts(reference.replace(" ", ""), actual.replace(" ", "")))
    return {"reference": case["text"], "normalized_reference": reference,
            "normalized_transcript": actual, "reference_words": len(ref_words),
            "reference_characters": len(reference.replace(" ", "")),
            "substitutions": substitutions, "deletions": deletions, "insertions": insertions,
            "word_errors": substitutions + deletions + insertions, "character_errors": char_errors,
            "exact": reference == actual}


def summarize(rows, split):
    subset = [row for row in rows if row["split"] == split and not row.get("error")]
    words = sum(row["reference_words"] for row in subset)
    chars = sum(row["reference_characters"] for row in subset)
    return {"trials": len(subset), "wer": sum(row["word_errors"] for row in subset) / words,
            "cer": sum(row["character_errors"] for row in subset) / chars,
            "substitutions": sum(row["substitutions"] for row in subset),
            "deletions": sum(row["deletions"] for row in subset),
            "insertions": sum(row["insertions"] for row in subset),
            "exact_rate": statistics.mean(row["exact"] for row in subset),
            "mean_rtf": statistics.mean(row["rtf"] for row in subset),
            "mean_recognition_s": statistics.mean(row["recognition_s"] for row in subset),
            "mean_finalization_s": statistics.mean(row["finalization_s"] for row in subset),
            "first_partial_s": statistics.mean(row["first_partial_s"] for row in subset
                                               if row["first_partial_s"] is not None),
            "max_add_audio_s": max(row["max_add_audio_s"] for row in subset)}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--fixtures", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--repeats", type=int, default=2)
    parser.add_argument("--condition", choices=("baseline", "keyterms", "both"), default="both")
    args = parser.parse_args()
    cases = json.loads((Path(__file__).with_name("accuracy_cases.json")).read_text(encoding="utf-8"))
    audio = fixtures(cases, args.fixtures)
    rows = []
    conditions = {}
    for condition in (("baseline", "keyterms") if args.condition == "both" else (args.condition,)):
        before_load = time.perf_counter()
        model = Transcriber(str(args.model), ModelArch.SMALL_STREAMING)
        load_s = time.perf_counter() - before_load
        if condition == "keyterms":
            model.set_keyterms(KEYTERMS)
        try:
            for case in cases:
                for repeat in range(args.repeats):
                    try:
                        result = trial(model, audio[case["id"]])
                        duration = len(audio[case["id"]]) / 16000
                        result.update(score(case, result))
                        result.update(condition=condition, case=case["id"], split=case["split"],
                                      category=case["category"], repeat=repeat + 1,
                                      duration_s=duration, rtf=result["recognition_s"] / duration,
                                      peak_working_set_bytes=peak_working_set())
                    except Exception as error:
                        result = {"condition": condition, "case": case["id"], "split": case["split"],
                                  "repeat": repeat + 1, "error": str(error)}
                    rows.append(result)
                    print(json.dumps(result), flush=True)
        finally:
            model.close()
        matched = [row for row in rows if row["condition"] == condition]
        conditions[condition] = {"load_s": load_s, "development": summarize(matched, "development"),
                                 "held_out": summarize(matched, "held_out")}
    output = {"runtime": "moonshine-voice 0.1.6", "model_arch": "SMALL_STREAMING",
              "machine": platform.processor(), "python": sys.version,
              "keyterms": KEYTERMS, "repeats": args.repeats,
              "conditions": conditions, "peak_process_working_set_bytes": peak_working_set(),
              "cases": cases, "rows": rows}
    args.output.write_text(json.dumps(output, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
